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
  getInstallments,
  updateStudentFeeAssignmentById
} from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';
import Installment from '../../studentFeeAssignments/models/installment.model.js';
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

async function recalculateInstallments(assignmentId, session) {
  const assignment = await getStudentFeeAssignmentById(assignmentId);
  const installments = await Installment.find({ assignmentId }).sort({ installmentNo: 1 }).session(session);

  if (!assignment || !installments.length) {
    return;
  }

  let remainingPaid = normalizeMoney(assignment.amountPaid || 0);

  for (const installment of installments) {
    const installmentAmount = normalizeMoney(installment.amount || 0);
    const appliedPaid = Math.min(remainingPaid, installmentAmount);
    const amountDue = normalizeMoney(Math.max(0, installmentAmount - appliedPaid));

    await Installment.findByIdAndUpdate(
      installment._id,
      {
        amountPaid: normalizeMoney(appliedPaid),
        amountDue,
        status: getInstallmentStatus({
          amountDue,
          amountPaid: appliedPaid,
          dueDate: installment.dueDate
        })
      },
      {
        new: true,
        runValidators: true,
        session
      }
    );

    remainingPaid = normalizeMoney(Math.max(0, remainingPaid - appliedPaid));
  }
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

async function buildAutoAllocations(studentId, amountReceived, assignmentId = null) {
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

  let remainingAmount = normalizeMoney(amountReceived);
  const allocations = [];

  for (const assignment of assignments) {
    if (remainingAmount <= 0) {
      break;
    }

    const components = await getAssignmentComponents(assignment._id);

    for (const component of components) {
      if (remainingAmount <= 0) {
        break;
      }

      const amountDue = normalizeMoney(component.amountDue || 0);

      if (amountDue <= 0) {
        continue;
      }

      const allocatedAmount = normalizeMoney(Math.min(remainingAmount, amountDue));

      allocations.push({
        assignmentId: assignment._id.toString(),
        assignmentComponentId: component._id.toString(),
        allocatedAmount
      });

      remainingAmount = normalizeMoney(remainingAmount - allocatedAmount);
    }
  }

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
  const amountReceived = normalizeMoney(payload.amountReceived);
  const discountAmount = normalizeMoney(payload.discountAmount || 0);
  const manualAllocations = payload.allocations || [];

  const student = await validateStudentAndAssignments(payload.studentId, manualAllocations);
  if (amountReceived <= 0 && discountAmount <= 0) {
    throw new AppError('Payment or discount amount is required', StatusCodes.BAD_REQUEST);
  }

  const receiptNumber = await generateReceiptNumber();

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {
      touchedAssignmentIds: discountTouchedAssignmentIds,
      discountAllocations
    } = await applyPaymentDiscount(
      payload.studentId,
      payload.assignmentId || null,
      discountAmount,
      session
    );

    const allocations = manualAllocations.length
      ? await buildManualAllocations(payload.studentId, manualAllocations, amountReceived)
      : await buildAutoAllocations(payload.studentId, amountReceived, payload.assignmentId || null);

    const amountAllocated = normalizeMoney(
      allocations.reduce((sum, item) => sum + Number(item.allocatedAmount || 0), 0)
    );

    const amountUnallocated = normalizeMoney(amountReceived - amountAllocated);

    let paymentStatus = paymentStatuses.SUCCESS;

    if (amountAllocated === 0 && amountReceived > 0) {
      paymentStatus = paymentStatuses.UNALLOCATED;
    } else if (amountUnallocated > 0) {
      paymentStatus = paymentStatuses.PARTIAL_ALLOCATED;
    }

    const paymentTransaction = await createPaymentTransaction(
      {
        receiptNumber,
        academicSessionId: student.academicSessionId?._id || student.academicSessionId,
        studentId: student._id,
        classId: student.classId?._id || student.classId,
        paymentDate: payload.paymentDate,
        paymentMode: payload.paymentMode,
        transactionId: payload.transactionId?.trim() || '',
        referenceNumber: payload.referenceNumber?.trim() || '',
        amountReceived,
        discountAmount,
        discountType: payload.discountType || (discountAmount > 0 ? 'FLAT' : 'NONE'),
        discountValue: normalizeMoney(payload.discountValue || discountAmount),
        amountAllocated,
        amountUnallocated,
        paymentStatus,
        collectedBy: authUser.userId,
        notes: payload.notes?.trim() || ''
      },
      { session }
    );

    let affectedAssignmentIds = [];

    if (allocations.length) {
      affectedAssignmentIds = await applyAllocationsToComponents(
        paymentTransaction._id,
        allocations,
        authUser,
        session
      );

    }

    if (discountAllocations.length) {
      await createPaymentAllocations(
        discountAllocations.map((item) => ({
          paymentTransactionId: paymentTransaction._id,
          assignmentId: item.assignmentId,
          assignmentComponentId: item.assignmentComponentId,
          allocatedAmount: 0,
          discountAmount: item.discountAmount,
          allocationType: allocationTypes.PARTIAL,
          allocatedOn: new Date(),
          createdBy: authUser.userId
        })),
        { session }
      );
    }

    affectedAssignmentIds = [...new Set([...affectedAssignmentIds, ...discountTouchedAssignmentIds])];

    for (const assignmentId of affectedAssignmentIds) {
      await recalculateAssignmentSummary(assignmentId, session);
      await recalculateInstallments(assignmentId, session);
    }

    await session.commitTransaction();

    return {
      payment: await getPaymentTransactionDetail(paymentTransaction._id),
      affectedAssignmentIds
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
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
      await recalculateInstallments(assignmentId, session);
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
