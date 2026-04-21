import mongoose from 'mongoose';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, escapeRegex } from '../../../common/utils/query.js';
import {
  assignmentStatuses,
  assignmentComponentStatuses,
  installmentStatuses,
  studentFeeAssignmentSources,
  feeStructureApplicabilityTypes
} from '../../../common/constants/enum.constants.js';

import { getStudentById, getStudentsRecords } from '../../students/repositories/student.repository.js';
import { getClassById } from '../../classes/repositories/class.repository.js';
import { getFeeStructureById, getFeeStructureComponents } from '../../feeStructures/repositories/feeStructure.repository.js';

import {
  createStudentFeeAssignment,
  createStudentFeeAssignmentComponents,
  createInstallments,
  getStudentFeeAssignmentById,
  getStudentFeeAssignmentByUniqueKey,
  getStudentFeeAssignments,
  getAssignmentComponents,
  getInstallments
} from '../repositories/studentFeeAssignment.repository.js';

function calculateAssignmentStatus({ amountDue, amountPaid, dueDate }) {
  if (amountDue <= 0) {
    return assignmentStatuses.PAID;
  }

  if (amountPaid > 0 && amountDue > 0) {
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

function calculateComponentStatus({ amountDue, amountPaid }) {
  if (amountDue <= 0) {
    return assignmentComponentStatuses.PAID;
  }

  if (amountPaid > 0 && amountDue > 0) {
    return assignmentComponentStatuses.PARTIAL;
  }

  return assignmentComponentStatuses.PENDING;
}

function calculateInstallmentStatus({ amountDue, amountPaid, dueDate }) {
  if (amountDue <= 0) {
    return installmentStatuses.PAID;
  }

  if (amountPaid > 0 && amountDue > 0) {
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

function splitAmountIntoInstallments(totalAmount, installmentCount) {
  const normalizedTotal = Number(totalAmount || 0);
  const count = Number(installmentCount || 1);

  const baseAmount = Math.floor((normalizedTotal / count) * 100) / 100;
  const installments = [];
  let accumulated = 0;

  for (let i = 1; i <= count; i += 1) {
    let amount = baseAmount;

    if (i === count) {
      amount = Number((normalizedTotal - accumulated).toFixed(2));
    }

    accumulated = Number((accumulated + amount).toFixed(2));
    installments.push(amount);
  }

  return installments;
}

function addMonths(dateValue, months) {
  const date = new Date(dateValue);
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

async function buildAssignmentPayload({
  student,
  feeStructure,
  structureComponents,
  authUser,
  dueDate,
  assignmentSource
}) {
  const grossAmount = structureComponents.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const lastYearBalance = Number(student.lastYearBalance || 0);
  const discountAmount = 0;
  const fineAmount = 0;
  const netAmount = grossAmount + lastYearBalance - discountAmount + fineAmount;
  const amountPaid = 0;
  const amountDue = netAmount;
  const paymentProgressPercent = netAmount > 0 ? 0 : 100;

  const finalDueDate = dueDate || feeStructure.dueDate || null;

  const assignmentPayload = {
    academicSessionId: feeStructure.academicSessionId._id.toString(),
    studentId: student._id,
    classId: student.classId._id ? student.classId._id : student.classId,
    feeStructureId: feeStructure._id,
    assignmentSource,
    assignedOn: new Date(),
    dueDate: finalDueDate,
    lastYearBalance,
    grossAmount,
    discountAmount,
    fineAmount,
    netAmount,
    amountPaid,
    amountDue,
    paymentProgressPercent,
    status: calculateAssignmentStatus({
      amountDue,
      amountPaid,
      dueDate: finalDueDate
    }),
    createdBy: authUser.userId
  };

  const componentPayloads = structureComponents.map((item) => {
    const baseAmount = Number(item.amount || 0);
    const componentDiscountAmount = 0;
    const componentFineAmount = 0;
    const componentNetAmount = baseAmount - componentDiscountAmount + componentFineAmount;
    const componentAmountPaid = 0;
    const componentAmountDue = componentNetAmount;

    return {
      feeComponentId: item.feeComponentId._id ? item.feeComponentId._id : item.feeComponentId,
      componentName: item.componentName,
      baseAmount,
      discountAmount: componentDiscountAmount,
      fineAmount: componentFineAmount,
      netAmount: componentNetAmount,
      amountPaid: componentAmountPaid,
      amountDue: componentAmountDue,
      status: calculateComponentStatus({
        amountDue: componentAmountDue,
        amountPaid: componentAmountPaid
      })
    };
  });

  const installmentPayloads = [];

  if (feeStructure.installmentAllowed && feeStructure.installmentCount > 1) {
    const amounts = splitAmountIntoInstallments(netAmount, feeStructure.installmentCount);
    const baseDueDate = finalDueDate ? new Date(finalDueDate) : new Date();

    amounts.forEach((amount, index) => {
      const installmentDueDate =
        feeStructure.frequency === 'MONTHLY'
          ? addMonths(baseDueDate, index)
          : baseDueDate;

      installmentPayloads.push({
        installmentNo: index + 1,
        title: `Installment ${index + 1}`,
        dueDate: installmentDueDate,
        amount,
        amountPaid: 0,
        amountDue: amount,
        status: calculateInstallmentStatus({
          amountDue: amount,
          amountPaid: 0,
          dueDate: installmentDueDate
        })
      });
    });
  }

  return {
    assignmentPayload,
    componentPayloads,
    installmentPayloads
  };
}

async function validateAssignmentCandidate({ student, feeStructure }) {
  if (!student || !student.isActive) {
    throw new AppError('Student not found or inactive', StatusCodes.BAD_REQUEST);
  }

  if (!feeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.BAD_REQUEST);
  }

  if (feeStructure.status !== 'ACTIVE') {
    throw new AppError('Only ACTIVE fee structures can be assigned', StatusCodes.BAD_REQUEST);
  }

  if (student.academicSessionId._id.toString() !== feeStructure.academicSessionId._id.toString()) {
    throw new AppError('Student and fee structure academic session mismatch', StatusCodes.BAD_REQUEST);
  }

  if (
    feeStructure.applicabilityType === feeStructureApplicabilityTypes.CLASS &&
    feeStructure.classId &&
    student.classId._id.toString() !== feeStructure.classId._id.toString()
  ) {
    throw new AppError('Student does not belong to the class mapped to fee structure', StatusCodes.BAD_REQUEST);
  }

  if (
    feeStructure.applicabilityType === feeStructureApplicabilityTypes.STUDENT &&
    feeStructure.studentId &&
    student._id.toString() !== feeStructure.studentId._id.toString()
  ) {
    throw new AppError('This fee structure is mapped to a different student', StatusCodes.BAD_REQUEST);
  }
}

export async function assignFeeStructureToStudent({ feeStructureId, studentId, dueDate }, authUser) {
  const [student, feeStructure, structureComponents] = await Promise.all([
    getStudentById(studentId),
    getFeeStructureById(feeStructureId),
    getFeeStructureComponents(feeStructureId)
  ]);

  await validateAssignmentCandidate({ student, feeStructure });

  if (!structureComponents.length) {
    throw new AppError('Fee structure has no components', StatusCodes.BAD_REQUEST);
  }

  const existingAssignment = await getStudentFeeAssignmentByUniqueKey({
    academicSessionId: feeStructure.academicSessionId._id.toString(),
    studentId: student._id.toString(),
    feeStructureId: feeStructure._id.toString()
  });

  if (existingAssignment) {
    throw new AppError('Fee structure already assigned to this student', StatusCodes.CONFLICT);
  }

  const built = await buildAssignmentPayload({
    student,
    feeStructure,
    structureComponents,
    authUser,
    dueDate,
    assignmentSource:
      feeStructure.applicabilityType === feeStructureApplicabilityTypes.CLASS
        ? studentFeeAssignmentSources.CLASS_STRUCTURE
        : studentFeeAssignmentSources.STUDENT_STRUCTURE
  });

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const assignment = await createStudentFeeAssignment(built.assignmentPayload, { session });

    const componentDocs = built.componentPayloads.map((item) => ({
      assignmentId: assignment._id,
      ...item
    }));

    await createStudentFeeAssignmentComponents(componentDocs, { session });

    if (built.installmentPayloads.length) {
      const installmentDocs = built.installmentPayloads.map((item) => ({
        assignmentId: assignment._id,
        ...item
      }));

      await createInstallments(installmentDocs, { session });
    }

    await session.commitTransaction();

    return getStudentFeeAssignmentDetail(assignment._id);
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function assignFeeStructureToClass({ feeStructureId, classId, dueDate }, authUser) {
  const [classItem, feeStructure, structureComponents] = await Promise.all([
    getClassById(classId),
    getFeeStructureById(feeStructureId),
    getFeeStructureComponents(feeStructureId)
  ]);

  if (!classItem || !classItem.isActive) {
    throw new AppError('Class not found or inactive', StatusCodes.BAD_REQUEST);
  }

  if (!feeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.BAD_REQUEST);
  }

  if (feeStructure.applicabilityType !== feeStructureApplicabilityTypes.CLASS) {
    throw new AppError('Only CLASS fee structures can be assigned to a class', StatusCodes.BAD_REQUEST);
  }

  if (!feeStructure.classId || feeStructure.classId._id.toString() !== classId) {
    throw new AppError('Fee structure does not belong to the selected class', StatusCodes.BAD_REQUEST);
  }

  if (!structureComponents.length) {
    throw new AppError('Fee structure has no components', StatusCodes.BAD_REQUEST);
  }

  const { items: students } = await getStudentsRecords({
    filter: {
      academicSessionId: feeStructure.academicSessionId._id.toString(),
      classId,
      isActive: true
    },
    sort: { fullName: 1 },
    skip: 0,
    limit: 5000
  });

  if (!students.length) {
    throw new AppError('No active students found in this class', StatusCodes.BAD_REQUEST);
  }

  const assignmentsToInsert = [];
  const componentsToInsert = [];
  const installmentsToInsert = [];
  const createdAssignmentIds = [];

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    for (const student of students) {
      const existingAssignment = await getStudentFeeAssignmentByUniqueKey({
        academicSessionId: feeStructure.academicSessionId._id.toString(),
        studentId: student._id.toString(),
        feeStructureId: feeStructure._id.toString()
      });

      if (existingAssignment) {
        continue;
      }

      const built = await buildAssignmentPayload({
        student,
        feeStructure,
        structureComponents,
        authUser,
        dueDate,
        assignmentSource: studentFeeAssignmentSources.CLASS_STRUCTURE
      });

      const assignment = await createStudentFeeAssignment(built.assignmentPayload, { session });
      createdAssignmentIds.push(assignment._id);

      built.componentPayloads.forEach((item) => {
        componentsToInsert.push({
          assignmentId: assignment._id,
          ...item
        });
      });

      built.installmentPayloads.forEach((item) => {
        installmentsToInsert.push({
          assignmentId: assignment._id,
          ...item
        });
      });

      assignmentsToInsert.push(assignment);
    }

    if (!assignmentsToInsert.length) {
      throw new AppError('All eligible students already have this assignment', StatusCodes.CONFLICT);
    }

    if (componentsToInsert.length) {
      await createStudentFeeAssignmentComponents(componentsToInsert, { session });
    }

    if (installmentsToInsert.length) {
      await createInstallments(installmentsToInsert, { session });
    }

    await session.commitTransaction();

    return {
      createdCount: assignmentsToInsert.length,
      assignmentIds: createdAssignmentIds
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function getStudentFeeAssignmentDetail(assignmentId) {
  const assignment = await getStudentFeeAssignmentById(assignmentId);

  if (!assignment) {
    throw new AppError('Student fee assignment not found', StatusCodes.NOT_FOUND);
  }

  const [components, installments] = await Promise.all([
    getAssignmentComponents(assignmentId),
    getInstallments(assignmentId)
  ]);

  return {
    ...assignment.toObject(),
    components,
    installments
  };
}

export async function getStudentFeeAssignmentList(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.studentId) {
    filter.studentId = query.studentId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.feeStructureId) {
    filter.feeStructureId = query.feeStructureId;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.assignmentSource) {
    filter.assignmentSource = query.assignmentSource;
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { status: searchRegex }
    ];
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'assignedOn',
    'dueDate',
    'grossAmount',
    'netAmount',
    'amountPaid',
    'amountDue',
    'status',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getStudentFeeAssignments({
    filter,
    sort,
    skip,
    limit
  });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total })
  };
}