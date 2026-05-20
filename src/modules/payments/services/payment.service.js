import mongoose from 'mongoose';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort } from '../../../common/utils/query.js';
import {
  paymentStatuses,
  allocationTypes,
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
  const netAmount = normalizeMoney(componentNetTotal + lastYearBalance);
  const amountPaid = normalizeMoney(componentPaidTotal);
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
  assignmentId = null
) {
  console.log('\n================= BUILD AUTO ALLOCATIONS START =================');

  console.log('Incoming Params:', {
    studentId: new mongoose.Types.ObjectId(studentId),
    amountReceived,
    assignmentId
  });

  // ─────────────────────────────────────────────────────────────
  // STEP 1: Prepare Assignment Filter
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 1] Preparing Assignment Filter');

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

  console.log('Generated Filter:', JSON.stringify(filter, null, 2));

  // ─────────────────────────────────────────────────────────────
  // STEP 2: Fetch Assignments
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 2] Fetching Student Fee Assignments');

  const { items: assignments } = await getStudentFeeAssignments({
    filter,
    sort: { dueDate: 1, createdAt: 1 },
    skip: 0,
    limit: 5000
  });

  console.log('Assignments Count:', assignments.length);

  console.log(
    'Assignments:',
    JSON.stringify(assignments, null, 2)
  );

  // ─────────────────────────────────────────────────────────────
  // STEP 3: Initialize Variables
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 3] Initializing Allocation Variables');

  let remainingAmount = normalizeMoney(amountReceived);

  console.log('Initial Remaining Amount:', remainingAmount);

  const allocations = [];

  // ─────────────────────────────────────────────────────────────
  // STEP 4: Start Assignment Loop
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 4] Starting Assignment Allocation Loop');

  for (const assignment of assignments) {
    console.log('\n--------------------------------------------------');
    console.log('Processing Assignment:', assignment._id);

    console.log('Assignment Status:', assignment.status);
    console.log('Assignment Due Date:', assignment.dueDate);

    console.log('Remaining Amount Before Assignment:', remainingAmount);

    // ─────────────────────────────────────────────────────────────
    // STOP if amount exhausted
    // ─────────────────────────────────────────────────────────────
    if (remainingAmount <= 0) {
      console.log(
        '⚠ Remaining amount is 0. Stopping assignment processing.'
      );

      break;
    }

    // ─────────────────────────────────────────────────────────────
    // STEP 5: Fetch Components
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 5] Fetching Assignment Components');

    const components = await getAssignmentComponents(assignment._id);

    console.log(
      'Fetched Components:',
      JSON.stringify(components, null, 2)
    );

    console.log('Components Count:', components.length);

    // ─────────────────────────────────────────────────────────────
    // STEP 6: Process Components
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 6] Processing Components');

    for (const component of components) {
      console.log('\n..................................................');

      console.log('Processing Component:', component._id);

      console.log(
        'Remaining Amount Before Component:',
        remainingAmount
      );

      // ─────────────────────────────────────────────────────────────
      // STOP if amount exhausted
      // ─────────────────────────────────────────────────────────────
      if (remainingAmount <= 0) {
        console.log(
          '⚠ Remaining amount exhausted while processing components'
        );

        break;
      }

      // ─────────────────────────────────────────────────────────────
      // STEP 7: Calculate Due Amount
      // ─────────────────────────────────────────────────────────────
      console.log('\n[STEP 7] Calculating Due Amount');

      const amountDue = normalizeMoney(component.amountDue || 0);

      console.log('Component Amount Due:', amountDue);

      // ─────────────────────────────────────────────────────────────
      // Skip if no due
      // ─────────────────────────────────────────────────────────────
      if (amountDue <= 0) {
        console.log(
          '⚠ Component skipped because amountDue <= 0'
        );

        continue;
      }

      // ─────────────────────────────────────────────────────────────
      // STEP 8: Calculate Allocation
      // ─────────────────────────────────────────────────────────────
      console.log('\n[STEP 8] Calculating Allocation');

      const allocatedAmount = normalizeMoney(
        Math.min(remainingAmount, amountDue)
      );

      console.log('Allocated Amount:', allocatedAmount);

      // ─────────────────────────────────────────────────────────────
      // STEP 9: Push Allocation
      // ─────────────────────────────────────────────────────────────
      console.log('\n[STEP 9] Adding Allocation Entry');

      const allocationEntry = {
        assignmentId: assignment._id.toString(),
        assignmentComponentId: component._id.toString(),
        allocatedAmount
      };

      allocations.push(allocationEntry);

      console.log(
        'Allocation Added:',
        JSON.stringify(allocationEntry, null, 2)
      );

      // ─────────────────────────────────────────────────────────────
      // STEP 10: Reduce Remaining Amount
      // ─────────────────────────────────────────────────────────────
      console.log('\n[STEP 10] Updating Remaining Amount');

      console.log('Remaining Before Deduction:', remainingAmount);

      remainingAmount = normalizeMoney(
        remainingAmount - allocatedAmount
      );

      console.log('Remaining After Deduction:', remainingAmount);
    }

    console.log(
      '\n✅ Finished Processing Assignment:',
      assignment._id
    );
  }

  // ─────────────────────────────────────────────────────────────
  // FINAL RESULT
  // ─────────────────────────────────────────────────────────────
  console.log('\n================= AUTO ALLOCATION RESULT =================');

  console.log(
    'Final Allocations:',
    JSON.stringify(allocations, null, 2)
  );

  console.log('Total Allocations Count:', allocations.length);

  console.log('Final Remaining Amount:', remainingAmount);

  console.log(
    '\n================= BUILD AUTO ALLOCATIONS END =================\n'
  );

  return allocations;
}

async function applyPaymentDiscount(studentId, assignmentId, discountAmount, session) {
  let remainingDiscount = normalizeMoney(discountAmount);

  if (remainingDiscount <= 0) {
    return { touchedAssignmentIds: [], discountAllocations: [] };
  }

  const filter = assignmentId
    ? {
        _id: assignmentId,
        studentId,
        status: { $in: [assignmentStatuses.PENDING, assignmentStatuses.PARTIAL, assignmentStatuses.OVERDUE] }
      }
    : {
        studentId,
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

async function buildManualAllocations(studentId, manualAllocations, amountReceived) {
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

    const components = await getAssignmentComponents(item.assignmentId);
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
      allocatedAmount: normalizeMoney(item.allocatedAmount)
    });
  }

  return normalized;
}

async function applyAllocationsToComponents(paymentTransactionId, allocations, authUser, session) {
  const allocationDocs = [];
  const touchedAssignmentIds = new Set();

  for (const item of allocations) {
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
  console.log('\n================= CREATE PAYMENT START =================');
  console.log('Incoming Payload:', JSON.stringify(payload, null, 2));
  console.log('Auth User:', JSON.stringify(authUser, null, 2));

  // ─────────────────────────────────────────────────────────────
  // STEP 1: Normalize amounts
  // ─────────────────────────────────────────────────────────────
  const amountReceived = normalizeMoney(payload.amountReceived);
  const discountAmount = normalizeMoney(payload.discountAmount || 0);
  const manualAllocations = payload.allocations || [];

  console.log('\n[STEP 1] Amount Normalization');
  console.log('Raw amountReceived:', payload.amountReceived);
  console.log('Normalized amountReceived:', amountReceived);

  console.log('Raw discountAmount:', payload.discountAmount);
  console.log('Normalized discountAmount:', discountAmount);

  console.log('Manual Allocations Count:', manualAllocations.length);
  console.log('Manual Allocations:', JSON.stringify(manualAllocations, null, 2));

  // ─────────────────────────────────────────────────────────────
  // STEP 2: Validate student & assignments
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 2] Validating Student & Assignment');

  const student = await validateStudentAndAssignments(
    payload.studentId,
    manualAllocations
  );

  console.log('Validated Student:', JSON.stringify(student, null, 2));

  // ─────────────────────────────────────────────────────────────
  // STEP 3: Check payment validity
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 3] Validating Amount Conditions');

  if (amountReceived <= 0 && discountAmount <= 0) {
    console.error(
      '❌ Invalid payment. Both payment and discount are 0 or negative'
    );

    throw new AppError(
      'Payment or discount amount is required',
      StatusCodes.BAD_REQUEST
    );
  }

  console.log('✅ Payment validation passed');

  // ─────────────────────────────────────────────────────────────
  // STEP 4: Generate receipt number
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 4] Generating Receipt Number');

  const receiptNumber = await generateReceiptNumber();

  console.log('Generated Receipt Number:', receiptNumber);

  // ─────────────────────────────────────────────────────────────
  // STEP 5: Create Mongo Session
  // ─────────────────────────────────────────────────────────────
  console.log('\n[STEP 5] Creating MongoDB Session');

  const session = await mongoose.startSession();

  console.log('Mongo Session Created');

  try {
    // ─────────────────────────────────────────────────────────────
    // STEP 6: Start Transaction
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 6] Starting Transaction');

    session.startTransaction();

    console.log('✅ Transaction Started');

    // ─────────────────────────────────────────────────────────────
    // STEP 7: Apply Discount
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 7] Applying Discount');

    console.log('Discount Input:', {
      studentId: payload.studentId,
      assignmentId: payload.assignmentId || null,
      discountAmount
    });

    const {
      touchedAssignmentIds: discountTouchedAssignmentIds,
      discountAllocations
    } = await applyPaymentDiscount(
      payload.studentId,
      payload.assignmentId || null,
      discountAmount,
      session
    );

    console.log('Discount Applied Successfully');

    console.log(
      'Discount Touched Assignment IDs:',
      discountTouchedAssignmentIds
    );

    console.log(
      'Discount Allocations:',
      JSON.stringify(discountAllocations, null, 2)
    );

    // ─────────────────────────────────────────────────────────────
    // STEP 8: Build Allocations
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 8] Building Allocations');

    let allocations = [];

    if (manualAllocations?.length) {
      console.log('➡ Using Manual Allocation Flow');

      allocations = await buildManualAllocations(
        payload.studentId,
        manualAllocations,
        amountReceived
      );
    } else {
      console.log('➡ Using Auto Allocation Flow');

      allocations = await buildAutoAllocations(
        payload.studentId,
        amountReceived,
        payload.assignmentId || null
      );
    }

    console.log(
      'Final Allocations:',
      JSON.stringify(allocations, null, 2)
    );

    // ─────────────────────────────────────────────────────────────
    // STEP 9: Calculate allocation summary
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 9] Calculating Allocation Summary');

    const amountAllocated = normalizeMoney(
      allocations.reduce(
        (sum, item) => sum + Number(item.allocatedAmount || 0),
        0
      )
    );

    const amountUnallocated = normalizeMoney(
      amountReceived - amountAllocated
    );

    console.log('Amount Allocated:', amountAllocated);
    console.log('Amount Unallocated:', amountUnallocated);

    // ─────────────────────────────────────────────────────────────
    // STEP 10: Determine payment status
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 10] Determining Payment Status');

    let paymentStatus = paymentStatuses.SUCCESS;

    if (amountAllocated === 0 && amountReceived > 0) {
      paymentStatus = paymentStatuses.UNALLOCATED;

      console.log('⚠ Payment marked as UNALLOCATED');
    } else if (amountUnallocated > 0) {
      paymentStatus = paymentStatuses.PARTIAL_ALLOCATED;

      console.log('⚠ Payment marked as PARTIAL_ALLOCATED');
    } else {
      console.log('✅ Payment marked as SUCCESS');
    }

    console.log('Final Payment Status:', paymentStatus);

    // ─────────────────────────────────────────────────────────────
    // STEP 11: Create Payment Transaction
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 11] Creating Payment Transaction');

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

    console.log(
      'Payment Transaction Payload:',
      JSON.stringify(paymentPayload, null, 2)
    );

    const paymentTransaction = await createPaymentTransaction(
      paymentPayload,
      { session }
    );

    console.log(
      '✅ Payment Transaction Created:',
      JSON.stringify(paymentTransaction, null, 2)
    );

    // ─────────────────────────────────────────────────────────────
    // STEP 12: Apply Payment Allocations
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 12] Applying Payment Allocations');

    let affectedAssignmentIds = [];

    if (allocations.length) {
      console.log('Allocations Found:', allocations.length);

      affectedAssignmentIds = await applyAllocationsToComponents(
        paymentTransaction._id,
        allocations,
        authUser,
        session
      );

      console.log(
        'Affected Assignment IDs after payment allocation:',
        affectedAssignmentIds
      );
    } else {
      console.log('⚠ No allocations found');
    }

    // ─────────────────────────────────────────────────────────────
    // STEP 13: Create Discount Allocation Records
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 13] Creating Discount Allocation Records');

    if (discountAllocations.length) {
      const discountAllocationPayload = discountAllocations.map((item) => ({
        paymentTransactionId: paymentTransaction._id,
        assignmentId: item.assignmentId,
        assignmentComponentId: item.assignmentComponentId,
        allocatedAmount: 0,
        discountAmount: item.discountAmount,
        allocationType: allocationTypes.PARTIAL,
        allocatedOn: new Date(),
        createdBy: authUser.userId
      }));

      console.log(
        'Discount Allocation Payload:',
        JSON.stringify(discountAllocationPayload, null, 2)
      );

      await createPaymentAllocations(discountAllocationPayload, {
        session
      });

      console.log('✅ Discount Allocation Records Created');
    } else {
      console.log('⚠ No Discount Allocations Found');
    }

    // ─────────────────────────────────────────────────────────────
    // STEP 14: Merge affected assignment IDs
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 14] Merging Assignment IDs');

    affectedAssignmentIds = [
      ...new Set([
        ...affectedAssignmentIds,
        ...discountTouchedAssignmentIds
      ])
    ];

    console.log(
      'Final Unique Affected Assignment IDs:',
      affectedAssignmentIds
    );

    // ─────────────────────────────────────────────────────────────
    // STEP 15: Recalculate Assignment Summary
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 15] Recalculating Assignment Summary');

    for (const assignmentId of affectedAssignmentIds) {
      console.log(
        `➡ Recalculating summary for Assignment ID: ${assignmentId}`
      );

      await recalculateAssignmentSummary(assignmentId, session);

      console.log(
        `✅ Summary recalculated for Assignment ID: ${assignmentId}`
      );
    }

    // ─────────────────────────────────────────────────────────────
    // STEP 16: Commit Transaction
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 16] Committing Transaction');

    await session.commitTransaction();

    console.log('✅ Transaction Committed Successfully');

    // ─────────────────────────────────────────────────────────────
    // STEP 17: Fetch Final Payment Detail
    // ─────────────────────────────────────────────────────────────
    console.log('\n[STEP 17] Fetching Final Payment Details');

    const finalPayment = await getPaymentTransactionDetail(
      paymentTransaction._id
    );

    console.log(
      'Final Payment Detail:',
      JSON.stringify(finalPayment, null, 2)
    );

    console.log('\n================= CREATE PAYMENT SUCCESS =================\n');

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

    console.log('\nRolling back transaction...');

    await session.abortTransaction();

    console.log('✅ Transaction Rolled Back');

    throw error;
  } finally {
    // ─────────────────────────────────────────────────────────────
    // SESSION CLEANUP
    // ─────────────────────────────────────────────────────────────
    console.log('\n[FINAL] Ending MongoDB Session');

    await session.endSession();

    console.log('✅ MongoDB Session Ended');

    console.log('================= CREATE PAYMENT END =================\n');
  }
}

export async function getPaymentTransactionDetail(paymentTransactionId) {
  const payment = await getPaymentTransactionById(paymentTransactionId);

  if (!payment) {
    throw new AppError('Payment transaction not found', StatusCodes.NOT_FOUND);
  }

  const allocations = await getPaymentAllocations({ paymentTransactionId });

  return {
    ...payment.toObject(),
    allocations
  };
}

export async function getPaymentList(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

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

export async function reversePayment(paymentTransactionId) {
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

      touchedAssignmentIds.add(allocation.assignmentId.toString());
    }

    for (const assignmentId of touchedAssignmentIds) {
      await recalculateAssignmentSummary(assignmentId, session);
    }

    await deletePaymentAllocations({ paymentTransactionId }, { session });

    await updatePaymentTransactionById(
      paymentTransactionId,
      {
        paymentStatus: paymentStatuses.REVERSED,
        amountAllocated: 0,
        amountUnallocated: payment.amountReceived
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