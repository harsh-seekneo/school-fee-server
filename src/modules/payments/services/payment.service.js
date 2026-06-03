import mongoose from 'mongoose';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort } from '../../../common/utils/query.js';
import {
  paymentStatuses,
  allocationTypes,
  paymentAllocationHeads,
  assignmentStatuses,
  assignmentComponentStatuses,
  installmentStatuses
} from '../../../common/constants/enum.constants.js';

import { getStudentById } from '../../students/repositories/student.repository.js';
import {
  getStudentFeeAssignments,
  getStudentFeeAssignmentById,
  getAssignmentComponents,
  updateStudentFeeAssignmentById
} from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';

import {
  createPaymentTransaction,
  createPaymentAllocations,
  getPaymentTransactionById,
  getPayments,
  updatePaymentTransactionById,
  getPaymentAllocations,
  deletePaymentAllocations,
  getLatestReceiptLike
} from '../repositories/payment.repository.js';
import PaymentAllocation from '../models/paymentAllocation.model.js';
import PaymentTransaction from '../models/paymentTransaction.model.js';

function getAssignmentStatus({ amountDue, amountPaid, dueDate }) {
  if (Number(amountDue) <= 0) {
    return assignmentStatuses.PAID;
  }

  if (Number(amountPaid) > 0) {
    if (dueDate && new Date(dueDate) < new Date()) {
      return assignmentStatuses.OVERDUE;
    }

    return assignmentStatuses.PARTIAL;
  }

  if (dueDate && new Date(dueDate) < new Date()) {
    return assignmentStatuses.OVERDUE;
  }

  return assignmentStatuses.PENDING;
}

function getComponentStatus({ amountDue, amountPaid }) {
  if (Number(amountDue) <= 0) {
    return assignmentComponentStatuses.PAID;
  }

  if (Number(amountPaid) > 0) {
    return assignmentComponentStatuses.PARTIAL;
  }

  return assignmentComponentStatuses.PENDING;
}

function getInstallmentStatus({ amountDue, amountPaid, dueDate }) {
  if (Number(amountDue) <= 0) {
    return installmentStatuses.PAID;
  }

  if (Number(amountPaid) > 0) {
    if (dueDate && new Date(dueDate) < new Date()) {
      return installmentStatuses.OVERDUE;
    }

    return installmentStatuses.PARTIAL;
  }

  if (dueDate && new Date(dueDate) < new Date()) {
    return installmentStatuses.OVERDUE;
  }

  return installmentStatuses.PENDING;
}

async function generateReceiptNumber() {
  const prefix = `RCPT-${new Date().getFullYear()}-`;
  const latest = await getLatestReceiptLike(prefix);

  if (!latest) {
    return `${prefix}000001`;
  }

  const currentSerial = Number(latest.receiptNumber.replace(prefix, '')) || 0;
  const nextSerial = String(currentSerial + 1).padStart(6, '0');

  return `${prefix}${nextSerial}`;
}

function normalizeMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

async function getLastYearBalancePaid(assignmentId, session = null) {
  const rows = await PaymentAllocation.find({
    assignmentId,
    allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE
  }).session(session);

  return normalizeMoney(
    rows.reduce((sum, item) => sum + Number(item.allocatedAmount || 0), 0)
  );
}

async function getLastYearBalanceDue(assignment, session = null) {
  const lastYearBalance = normalizeMoney(assignment.lastYearBalance || 0);
  const lastYearBalancePaid = await getLastYearBalancePaid(assignment._id, session);

  return normalizeMoney(Math.max(0, lastYearBalance - lastYearBalancePaid));
}

async function recalculateAssignmentSummary(assignmentId, session) {

  const assignment = await getStudentFeeAssignmentById(assignmentId);
  const components = await StudentFeeAssignmentComponent.find({ assignmentId }).session(session);

  if (!assignment) {
    throw new AppError('Assignment not found', StatusCodes.NOT_FOUND);
  }

  const grossAmount = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.baseAmount || 0), 0)
  );
  const discountAmount = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.discountAmount || 0), 0)
  );
  const fineAmount = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.fineAmount || 0), 0)
  );
  const componentNetTotal = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.netAmount || 0), 0)
  );
  const componentPaidTotal = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0)
  );

  const lastYearBalance = normalizeMoney(assignment.lastYearBalance || 0);
  const lastYearBalancePaid = await getLastYearBalancePaid(assignmentId, session);
  const netAmount = normalizeMoney(componentNetTotal + lastYearBalance);
  const amountPaid = normalizeMoney(componentPaidTotal + lastYearBalancePaid);
  const amountDue = normalizeMoney(Math.max(0, netAmount - amountPaid));
  const paymentProgressPercent = netAmount > 0
    ? normalizeMoney(Math.min(100, (amountPaid / netAmount) * 100))
    : 100;

  const status = getAssignmentStatus({
    amountDue,
    amountPaid,
    dueDate: assignment.dueDate
  });

  const updated = await updateStudentFeeAssignmentById(
    assignmentId,
    {
      grossAmount,
      discountAmount,
      fineAmount,
      netAmount,
      amountPaid,
      amountDue,
      paymentProgressPercent,
      status,
      lastPaymentDate: amountPaid > 0 ? new Date() : null
    },
    { session }
  );

  return updated;
}

async function buildReceiptSummary(payment, allocations = [], session = null) {
  const assignmentIds = [
    ...new Set(
      allocations
        .map((allocation) => {
          const assignment = allocation.assignmentId;
          return assignment?._id?.toString?.() || assignment?.toString?.();
        })
        .filter(Boolean)
    )
  ];

  const assignments = [];

  for (const assignmentId of assignmentIds) {
    const assignment = await getStudentFeeAssignmentById(assignmentId, { session });
    if (assignment) {
      assignments.push(assignment);
    }
  }

  const totalFee = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.grossAmount || 0), 0)
  );
  const lastYearBalance = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.lastYearBalance || 0), 0)
  );
  const totalDiscount = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.discountAmount || 0), 0)
  );
  const netFee = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.netAmount || 0), 0)
  );
  const remainingAfterPayment = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.amountDue || 0), 0)
  );
  const discountApplied = normalizeMoney(payment.discountAmount || 0);
  const amountReceived = normalizeMoney(payment.amountReceived || 0);
  const amountSettled = normalizeMoney(amountReceived + discountApplied);
  const remainingBeforePayment = normalizeMoney(
    remainingAfterPayment + amountSettled
  );

  return {
    totalFee,
    lastYearBalance,
    totalDiscount,
    netFee,
    remainingBeforePayment,
    amountReceived,
    discountApplied,
    amountSettled,
    remainingAfterPayment
  };
}



async function validateStudentAndAssignments(studentId, manualAllocations = []) {
  const student = await getStudentById(studentId);

  if (!student || !student.isActive) {
    throw new AppError('Student not found or inactive', StatusCodes.BAD_REQUEST);
  }

  if (manualAllocations.length) {
    for (const item of manualAllocations) {
      const assignment = await getStudentFeeAssignmentById(item.assignmentId);

      if (!assignment) {
        throw new AppError(`Assignment not found: ${item.assignmentId}`, StatusCodes.BAD_REQUEST);
      }

      const assignmentStudentId =
        assignment.studentId?._id?.toString?.() ||
        assignment.studentId?.toString?.();

      if (assignmentStudentId !== studentId) {
        throw new AppError('Allocation contains assignment from another student', StatusCodes.BAD_REQUEST);
      }
    }
  }

  return student;
}

async function buildAutoAllocations(
  studentId,
  amountReceived,
  assignmentId = null,
  session = null
) {
 

  // ─────────────────────────────────────────────────────────────
  // STEP 1: Prepare Assignment Filter
  // ─────────────────────────────────────────────────────────────]

  const filter = assignmentId
    ? {
        _id: new mongoose.Types.ObjectId(assignmentId),
        studentId: new mongoose.Types.ObjectId(studentId),
        status: {
          $in: [
            assignmentStatuses.PENDING,
            assignmentStatuses.PARTIAL,
            assignmentStatuses.OVERDUE
          ]
        }
      }
    : {
        studentId: new mongoose.Types.ObjectId(studentId),
        status: {
          $in: [
            assignmentStatuses.PENDING,
            assignmentStatuses.PARTIAL,
            assignmentStatuses.OVERDUE
          ]
        }
      };


  // ─────────────────────────────────────────────────────────────
  // STEP 2: Fetch Assignments
  // ─────────────────────────────────────────────────────────────

  const { items: assignments } = await getStudentFeeAssignments({
    filter,
    sort: { dueDate: 1, createdAt: 1 },
    skip: 0,
    limit: 5000
  });

  

  // ─────────────────────────────────────────────────────────────
  // STEP 3: Initialize Variables
  // ─────────────────────────────────────────────────────────────
  

  let remainingAmount = normalizeMoney(amountReceived);


  const allocations = [];

  // ─────────────────────────────────────────────────────────────
  // STEP 4: Start Assignment Loop
  // ─────────────────────────────────────────────────────────────

  for (const assignment of assignments) {
    

    // ─────────────────────────────────────────────────────────────
    // STOP if amount exhausted
    // ─────────────────────────────────────────────────────────────
    if (remainingAmount <= 0) {
      

      break;
    }

    // ─────────────────────────────────────────────────────────────
    // STEP 5: Fetch Components
    // ─────────────────────────────────────────────────────────────

    const components = await getAssignmentComponents(assignment._id, { session });

    

    // ─────────────────────────────────────────────────────────────
    // STEP 6: Process Components
    // ─────────────────────────────────────────────────────────────

    for (const component of components) {
    

      // ─────────────────────────────────────────────────────────────
      // STOP if amount exhausted
      // ─────────────────────────────────────────────────────────────
      if (remainingAmount <= 0) {
       

        break;
      }

      // ─────────────────────────────────────────────────────────────
      // STEP 7: Calculate Due Amount
      // ─────────────────────────────────────────────────────────────

      const amountDue = normalizeMoney(component.amountDue || 0);


      // ─────────────────────────────────────────────────────────────
      // Skip if no due
      // ─────────────────────────────────────────────────────────────
      if (amountDue <= 0) {
       

        continue;
      }

      // ─────────────────────────────────────────────────────────────
      // STEP 8: Calculate Allocation
      // ─────────────────────────────────────────────────────────────

      const allocatedAmount = normalizeMoney(
        Math.min(remainingAmount, amountDue)
      );


      // ─────────────────────────────────────────────────────────────
      // STEP 9: Push Allocation
      // ─────────────────────────────────────────────────────────────

      const allocationEntry = {
        assignmentId: assignment._id.toString(),
        assignmentComponentId: component._id.toString(),
        allocatedAmount
      };

      allocations.push(allocationEntry);

     

      // ─────────────────────────────────────────────────────────────
      // STEP 10: Reduce Remaining Amount
      // ─────────────────────────────────────────────────────────────

      remainingAmount = normalizeMoney(
        remainingAmount - allocatedAmount
      );

    }

    if (remainingAmount <= 0) {
      break;
    }

    const lastYearBalanceDue = await getLastYearBalanceDue(assignment, session);

    if (lastYearBalanceDue > 0) {
      const allocatedAmount = normalizeMoney(
        Math.min(remainingAmount, lastYearBalanceDue)
      );

      allocations.push({
        assignmentId: assignment._id.toString(),
        allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
        allocatedAmount
      });

      remainingAmount = normalizeMoney(remainingAmount - allocatedAmount);
    }

  }

  // ─────────────────────────────────────────────────────────────
  // FINAL RESULT
  // ─────────────────────────────────────────────────────────────

  return allocations;
}

async function applyPaymentDiscount(studentId, assignmentId, discountAmount, session) {
  let remainingDiscount = normalizeMoney(discountAmount);

  if (remainingDiscount <= 0) {
    return { touchedAssignmentIds: [], discountAllocations: [] };
  }

  const filter = assignmentId
    ? {
        _id: new mongoose.Types.ObjectId(assignmentId),
        studentId: new mongoose.Types.ObjectId(studentId),
        status: { $in: [assignmentStatuses.PENDING, assignmentStatuses.PARTIAL, assignmentStatuses.OVERDUE] }
      }
    : {
        studentId: new mongoose.Types.ObjectId(studentId),
        status: { $in: [assignmentStatuses.PENDING, assignmentStatuses.PARTIAL, assignmentStatuses.OVERDUE] }
      };

  const { items: assignments } = await getStudentFeeAssignments({
    filter,
    sort: { dueDate: 1, createdAt: 1 },
    skip: 0,
    limit: 5000
  });

  const touchedAssignmentIds = new Set();
  const discountAllocations = [];

  for (const assignment of assignments) {
    if (remainingDiscount <= 0) break;

    const components = await StudentFeeAssignmentComponent.find({ assignmentId: assignment._id })
      .sort({ createdAt: 1 })
      .session(session);

    for (const component of components) {
      if (remainingDiscount <= 0) break;

      const currentDue = normalizeMoney(component.amountDue || 0);
      if (currentDue <= 0) continue;

      const appliedDiscount = normalizeMoney(Math.min(remainingDiscount, currentDue));
      const nextDiscountAmount = normalizeMoney(Number(component.discountAmount || 0) + appliedDiscount);
      const nextNetAmount = normalizeMoney(
        Math.max(0, Number(component.baseAmount || 0) - nextDiscountAmount + Number(component.fineAmount || 0))
      );
      const nextAmountDue = normalizeMoney(Math.max(0, nextNetAmount - Number(component.amountPaid || 0)));

      await StudentFeeAssignmentComponent.findByIdAndUpdate(
        component._id,
        {
          discountAmount: nextDiscountAmount,
          netAmount: nextNetAmount,
          amountDue: nextAmountDue,
          status: getComponentStatus({
            amountDue: nextAmountDue,
            amountPaid: component.amountPaid || 0
          })
        },
        {
          new: true,
          runValidators: true,
          session
        }
      );

      remainingDiscount = normalizeMoney(remainingDiscount - appliedDiscount);
      touchedAssignmentIds.add(assignment._id.toString());
      discountAllocations.push({
        assignmentId: assignment._id.toString(),
        assignmentComponentId: component._id.toString(),
        allocationHead: paymentAllocationHeads.COMPONENT,
        discountAmount: appliedDiscount
      });
    }
  }

  if (remainingDiscount > 0) {
    throw new AppError('discountAmount cannot exceed pending amount', StatusCodes.BAD_REQUEST);
  }

  return {
    touchedAssignmentIds: [...touchedAssignmentIds],
    discountAllocations
  };
}

async function buildManualAllocations(studentId, manualAllocations, amountReceived, session = null) {
  const totalRequested = normalizeMoney(
    manualAllocations.reduce((sum, item) => sum + Number(item.allocatedAmount || 0), 0)
  );

  if (totalRequested > normalizeMoney(amountReceived)) {
    throw new AppError('Allocated amount cannot exceed amountReceived', StatusCodes.BAD_REQUEST);
  }

  const normalized = [];

  for (const item of manualAllocations) {
    const assignment = await getStudentFeeAssignmentById(item.assignmentId);

    if (!assignment) {
      throw new AppError(`Assignment not found: ${item.assignmentId}`, StatusCodes.BAD_REQUEST);
    }

    const assignmentStudentId =
      assignment.studentId?._id?.toString?.() ||
      assignment.studentId?.toString?.();

    if (assignmentStudentId !== studentId) {
      throw new AppError('Manual allocation contains assignment from another student', StatusCodes.BAD_REQUEST);
    }

    const allocationHead = item.allocationHead || paymentAllocationHeads.COMPONENT;

    if (allocationHead === paymentAllocationHeads.LAST_YEAR_BALANCE) {
      const lastYearBalanceDue = await getLastYearBalanceDue(assignment, session);

      if (Number(item.allocatedAmount) > lastYearBalanceDue) {
        throw new AppError('allocatedAmount cannot exceed lastYearBalance due', StatusCodes.BAD_REQUEST);
      }

      normalized.push({
        assignmentId: item.assignmentId,
        allocationHead,
        allocatedAmount: normalizeMoney(item.allocatedAmount)
      });

      continue;
    }

    const components = await getAssignmentComponents(item.assignmentId, { session });
    const targetComponent = components.find(
      (component) => component._id.toString() === item.assignmentComponentId
    );

    if (!targetComponent) {
      throw new AppError('assignmentComponentId not found in assignment', StatusCodes.BAD_REQUEST);
    }

    if (Number(item.allocatedAmount) > Number(targetComponent.amountDue || 0)) {
      throw new AppError('allocatedAmount cannot exceed component amountDue', StatusCodes.BAD_REQUEST);
    }

    normalized.push({
      assignmentId: item.assignmentId,
      assignmentComponentId: item.assignmentComponentId,
      allocationHead,
      allocatedAmount: normalizeMoney(item.allocatedAmount)
    });
  }

  return normalized;
}

async function applyAllocationsToComponents(paymentTransactionId, allocations, authUser, session) {
  const allocationDocs = [];
  const touchedAssignmentIds = new Set();

  for (const item of allocations) {
    const allocationHead = item.allocationHead || paymentAllocationHeads.COMPONENT;

    if (allocationHead === paymentAllocationHeads.LAST_YEAR_BALANCE) {
      const assignment = await getStudentFeeAssignmentById(item.assignmentId, { session });

      if (!assignment) {
        throw new AppError('Assignment not found', StatusCodes.BAD_REQUEST);
      }

      const lastYearBalanceDue = await getLastYearBalanceDue(assignment, session);
      const allocatedAmount = normalizeMoney(item.allocatedAmount);

      if (allocatedAmount > lastYearBalanceDue) {
        throw new AppError('allocatedAmount cannot exceed lastYearBalance due', StatusCodes.BAD_REQUEST);
      }

      allocationDocs.push({
        paymentTransactionId,
        assignmentId: item.assignmentId,
        allocationHead,
        allocatedAmount,
        allocationType:
          allocatedAmount >= lastYearBalanceDue
            ? allocationTypes.FULL
            : allocationTypes.PARTIAL,
        allocatedOn: new Date(),
        createdBy: authUser.userId
      });

      touchedAssignmentIds.add(item.assignmentId.toString());
      continue;
    }

    const component = await StudentFeeAssignmentComponent.findById(item.assignmentComponentId).session(session);

    if (!component) {
      throw new AppError('Assignment component not found', StatusCodes.BAD_REQUEST);
    }

    const nextAmountPaid = normalizeMoney(Number(component.amountPaid || 0) + Number(item.allocatedAmount));
    const nextAmountDue = normalizeMoney(Math.max(0, Number(component.netAmount || 0) - nextAmountPaid));

    await StudentFeeAssignmentComponent.findByIdAndUpdate(
      component._id,
      {
        amountPaid: nextAmountPaid,
        amountDue: nextAmountDue,
        status: getComponentStatus({
          amountDue: nextAmountDue,
          amountPaid: nextAmountPaid
        })
      },
      {
        new: true,
        runValidators: true,
        session
      }
    );

    allocationDocs.push({
      paymentTransactionId,
      assignmentId: item.assignmentId,
      assignmentComponentId: item.assignmentComponentId,
      allocationHead,
      allocatedAmount: normalizeMoney(item.allocatedAmount),
      allocationType:
        normalizeMoney(item.allocatedAmount) >= normalizeMoney(component.amountDue)
          ? allocationTypes.FULL
          : allocationTypes.PARTIAL,
      allocatedOn: new Date(),
      createdBy: authUser.userId
    });

    touchedAssignmentIds.add(item.assignmentId.toString());
  }

  await createPaymentAllocations(allocationDocs, { session });

  return [...touchedAssignmentIds];
}

export async function createPayment(payload, authUser) {

  // ─────────────────────────────────────────────────────────────
  // STEP 1: Normalize amounts
  // ─────────────────────────────────────────────────────────────
  const amountReceived = normalizeMoney(payload.amountReceived);
  const discountAmount = normalizeMoney(payload.discountAmount || 0);
  const manualAllocations = payload.allocations || [];



  // ─────────────────────────────────────────────────────────────
  // STEP 2: Validate student & assignments
  // ─────────────────────────────────────────────────────────────

  const student = await validateStudentAndAssignments(
    payload.studentId,
    manualAllocations
  );


  // ─────────────────────────────────────────────────────────────
  // STEP 3: Check payment validity
  // ─────────────────────────────────────────────────────────────

  if (amountReceived <= 0 && discountAmount <= 0) {
    console.error(
      '❌ Invalid payment. Both payment and discount are 0 or negative'
    );

    throw new AppError(
      'Payment or discount amount is required',
      StatusCodes.BAD_REQUEST
    );
  }


  // ─────────────────────────────────────────────────────────────
  // STEP 4: Generate receipt number
  // ─────────────────────────────────────────────────────────────

  const receiptNumber = await generateReceiptNumber();

  // ─────────────────────────────────────────────────────────────
  // STEP 5: Create Mongo Session
  // ─────────────────────────────────────────────────────────────

  const session = await mongoose.startSession();


  try {
    // ─────────────────────────────────────────────────────────────
    // STEP 6: Start Transaction
    // ─────────────────────────────────────────────────────────────\

    session.startTransaction();


    // ─────────────────────────────────────────────────────────────
    // STEP 7: Apply Discount
    // ─────────────────────────────────────────────────────────────

    const {
      touchedAssignmentIds: discountTouchedAssignmentIds,
      discountAllocations
    } = await applyPaymentDiscount(
      payload.studentId,
      payload.assignmentId || null,
      discountAmount,
      session
    );


    // ─────────────────────────────────────────────────────────────
    // STEP 8: Build Allocations
    // ─────────────────────────────────────────────────────────────

    let allocations = [];

    if (manualAllocations?.length) {

      allocations = await buildManualAllocations(
        payload.studentId,
        manualAllocations,
        amountReceived,
        session
      );
    } else {

      allocations = await buildAutoAllocations(
        payload.studentId,
        amountReceived,
        payload.assignmentId || null,
        session
      );
    }

    

    // ─────────────────────────────────────────────────────────────
    // STEP 9: Calculate allocation summary
    // ─────────────────────────────────────────────────────────────

    const amountAllocated = normalizeMoney(
      allocations.reduce(
        (sum, item) => sum + Number(item.allocatedAmount || 0),
        0
      )
    );

    const amountUnallocated = normalizeMoney(
      amountReceived - amountAllocated
    );



    // ─────────────────────────────────────────────────────────────
    // STEP 10: Determine payment status
    // ─────────────────────────────────────────────────────────────

    let paymentStatus = paymentStatuses.SUCCESS;

    if (amountAllocated === 0 && amountReceived > 0) {
      paymentStatus = paymentStatuses.UNALLOCATED;

    } else if (amountUnallocated > 0) {
      paymentStatus = paymentStatuses.PARTIAL_ALLOCATED;

    } else {
    }


    // ─────────────────────────────────────────────────────────────
    // STEP 11: Create Payment Transaction
    // ─────────────────────────────────────────────────────────────

    const paymentPayload = {
      receiptNumber,
      academicSessionId:
        student.academicSessionId?._id || student.academicSessionId,
      studentId: student._id,
      classId: student.classId?._id || student.classId,
      paymentDate: payload.paymentDate,
      paymentMode: payload.paymentMode,
      transactionId: payload.transactionId?.trim() || '',
      referenceNumber: payload.referenceNumber?.trim() || '',
      amountReceived,
      discountAmount,
      discountType:
        payload.discountType || (discountAmount > 0 ? 'FLAT' : 'NONE'),
      discountValue: normalizeMoney(
        payload.discountValue || discountAmount
      ),
      amountAllocated,
      amountUnallocated,
      paymentStatus,
      collectedBy: authUser.userId,
      notes: payload.notes?.trim() || ''
    };

    

    const paymentTransaction = await createPaymentTransaction(
      paymentPayload,
      { session }
    );

    
   

    // ─────────────────────────────────────────────────────────────
    // STEP 12: Apply Payment Allocations
    // ─────────────────────────────────────────────────────────────

    let affectedAssignmentIds = [];

    if (allocations.length) {

      affectedAssignmentIds = await applyAllocationsToComponents(
        paymentTransaction._id,
        allocations,
        authUser,
        session
      );

     
    } 

    // ─────────────────────────────────────────────────────────────
    // STEP 13: Create Discount Allocation Records
    // ─────────────────────────────────────────────────────────────

    if (discountAllocations.length) {
      const discountAllocationPayload = discountAllocations.map((item) => ({
        paymentTransactionId: paymentTransaction._id,
        assignmentId: item.assignmentId,
        assignmentComponentId: item.assignmentComponentId,
        allocationHead: item.allocationHead || paymentAllocationHeads.COMPONENT,
        allocatedAmount: 0,
        discountAmount: item.discountAmount,
        allocationType: allocationTypes.PARTIAL,
        allocatedOn: new Date(),
        createdBy: authUser.userId
      }));

     

      await createPaymentAllocations(discountAllocationPayload, {
        session
      });
    } else {
    }

    // ─────────────────────────────────────────────────────────────
    // STEP 14: Merge affected assignment IDs
    // ─────────────────────────────────────────────────────────────

    affectedAssignmentIds = [
      ...new Set([
        ...affectedAssignmentIds,
        ...discountTouchedAssignmentIds
      ])
    ];

    // ─────────────────────────────────────────────────────────────
    // STEP 15: Recalculate Assignment Summary
    // ─────────────────────────────────────────────────────────────

    for (const assignmentId of affectedAssignmentIds) {
     

      await recalculateAssignmentSummary(assignmentId, session);

    
    }

    const receiptSummary = await buildReceiptSummary(
      paymentTransaction,
      [...allocations, ...discountAllocations],
      session
    );

    await updatePaymentTransactionById(
      paymentTransaction._id,
      { receiptSummary },
      { session }
    );

    // ─────────────────────────────────────────────────────────────
    // STEP 16: Commit Transaction
    // ─────────────────────────────────────────────────────────────

    await session.commitTransaction();

    // ─────────────────────────────────────────────────────────────
    // STEP 17: Fetch Final Payment Detail
    // ─────────────────────────────────────────────────────────────

    const finalPayment = await getPaymentTransactionDetail(
      paymentTransaction._id
    );

   

    return {
      payment: finalPayment,
      affectedAssignmentIds
    };
  } catch (error) {
    // ─────────────────────────────────────────────────────────────
    // ERROR HANDLING
    // ─────────────────────────────────────────────────────────────
    console.error('\n================= CREATE PAYMENT FAILED =================');

    console.error('❌ Error Name:', error.name);
    console.error('❌ Error Message:', error.message);
    console.error('❌ Error Stack:', error.stack);


    await session.abortTransaction();


    throw error;
  } finally {
    // ─────────────────────────────────────────────────────────────
    // SESSION CLEANUP
    // ─────────────────────────────────────────────────────────────

    await session.endSession();

  }
}

export async function getPaymentTransactionDetail(paymentTransactionId) {
  const payment = await getPaymentTransactionById(paymentTransactionId);

  if (!payment) {
    throw new AppError('Payment transaction not found', StatusCodes.NOT_FOUND);
  }

  const allocations = await getPaymentAllocations({ paymentTransactionId });
  const storedReceiptSummary = payment.receiptSummary?.totalFee
    ? payment.receiptSummary
    : null;
  const receiptSummary =
    storedReceiptSummary || await buildReceiptSummary(payment, allocations);

  return {
    ...payment.toObject(),
    allocations,
    receiptSummary
  };
}

export async function getPaymentList(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {
    paymentStatus: { $ne: paymentStatuses.REVERSED }
  };

  if (query.studentId) {
    filter.studentId = query.studentId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }

  // ✅ Added — date range filter for a single day (midnight to midnight)
  if (query.paymentDate) {
    const start = new Date(query.paymentDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(query.paymentDate);
    end.setHours(23, 59, 59, 999);
    filter.paymentDate = { $gte: start, $lte: end };
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'paymentDate',
    'amountReceived',
    'amountAllocated',
    'amountUnallocated',
    'createdAt',
    'updatedAt',
  ]);

  const { items, total } = await getPayments({ filter, sort, skip, limit });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function reversePayment(paymentTransactionId, payload = {}, authUser = {}) {
  const reversalReason = payload.reason?.trim();

  if (!reversalReason) {
    throw new AppError('Reversal reason is required', StatusCodes.BAD_REQUEST);
  }

  const payment = await getPaymentTransactionById(paymentTransactionId);

  if (!payment) {
    throw new AppError('Payment transaction not found', StatusCodes.NOT_FOUND);
  }

  if (payment.paymentStatus === paymentStatuses.REVERSED) {
    throw new AppError('Payment already reversed', StatusCodes.CONFLICT);
  }

  const allocations = await getPaymentAllocations({ paymentTransactionId });

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const touchedAssignmentIds = new Set();

    for (const allocation of allocations) {
      touchedAssignmentIds.add(allocation.assignmentId);

      if (allocation.allocationHead === paymentAllocationHeads.LAST_YEAR_BALANCE) {
        continue;
      }

      const component = await StudentFeeAssignmentComponent.findById(allocation.assignmentComponentId).session(session);

      if (!component) {
        continue;
      }

      const nextDiscountAmount = normalizeMoney(
        Math.max(0, Number(component.discountAmount || 0) - Number(allocation.discountAmount || 0))
      );
      const nextNetAmount = normalizeMoney(
        Math.max(0, Number(component.baseAmount || 0) - nextDiscountAmount + Number(component.fineAmount || 0))
      );
      const nextAmountPaid = normalizeMoney(
        Math.max(0, Number(component.amountPaid || 0) - Number(allocation.allocatedAmount || 0))
      );

      const nextAmountDue = normalizeMoney(
        Math.max(0, nextNetAmount - nextAmountPaid)
      );

      await StudentFeeAssignmentComponent.findByIdAndUpdate(
        component._id,
        {
          discountAmount: nextDiscountAmount,
          netAmount: nextNetAmount,
          amountPaid: nextAmountPaid,
          amountDue: nextAmountDue,
          status: getComponentStatus({
            amountDue: nextAmountDue,
            amountPaid: nextAmountPaid
          })
        },
        {
          new: true,
          runValidators: true,
          session
        }
      );

    }

    await deletePaymentAllocations({ paymentTransactionId }, { session });

    for (const assignment of touchedAssignmentIds) {
      const assignmentId =
        assignment._id?.toString() ||
        String(assignment._id);

      await recalculateAssignmentSummary(assignmentId, session);
    }

    await updatePaymentTransactionById(
      paymentTransactionId,
      {
        paymentStatus: paymentStatuses.REVERSED,
        amountAllocated: 0,
        amountUnallocated: payment.amountReceived,
        reversedAt: new Date(),
        reversedBy: authUser?.userId || null,
        reversalReason
      },
      { session }
    );

    await session.commitTransaction();

    return getPaymentTransactionDetail(paymentTransactionId);
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}


export async function deletePaymentDataByStudentId(studentId, session) {
  const transactions = await PaymentTransaction.find(
    { studentId },
    { _id: 1 }
  ).lean().session(session);

  const transactionIds = transactions.map((t) => t._id);

  if (transactionIds.length > 0) {
    await PaymentAllocation.deleteMany(
      { paymentTransactionId: { $in: transactionIds } },
      { session }
    );

    await PaymentTransaction.deleteMany(
      { _id: { $in: transactionIds } },
      { session }
    );
  }
}
