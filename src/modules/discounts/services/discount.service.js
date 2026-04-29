import mongoose from 'mongoose';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, parseBoolean, escapeRegex } from '../../../common/utils/query.js';
import {
  discountTargetTypes,
  discountScopeTypes,
  discountTypes,
  discountStatuses,
  discountAppliedScopes,
  assignmentStatuses,
  assignmentComponentStatuses
} from '../../../common/constants/enum.constants.js';

import { getAcademicSessionById } from '../../academicSessions/repositories/academicSession.repository.js';
import { getClassById } from '../../classes/repositories/class.repository.js';
import { getStudentById } from '../../students/repositories/student.repository.js';
import { getFeeComponentById } from '../../feeComponents/repositories/feeComponent.repository.js';
import {
  getStudentFeeAssignmentById,
  getAssignmentComponents,
  updateStudentFeeAssignmentById
} from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';

import {
  createDiscount,
  getDiscountById,
  getDiscountByCode,
  getDiscounts,
  updateDiscountById,
  deleteDiscountById,
  createStudentDiscountApplication,
  getStudentDiscountApplications,
  getStudentDiscountApplicationByUniqueKey
} from '../repositories/discount.repository.js';

function ensureDiscountWindow(startDate, endDate) {
  if (new Date(endDate) < new Date(startDate)) {
    throw new AppError('endDate must be greater than or equal to startDate', StatusCodes.BAD_REQUEST);
  }
}

async function validateDiscountRelations(payload) {
  const academicSession = await getAcademicSessionById(payload.academicSessionId);

  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  }

  if (payload.targetType === discountTargetTypes.CLASS) {
    if (!payload.classId) {
      throw new AppError('classId is required for CLASS targetType', StatusCodes.BAD_REQUEST);
    }

    if (payload.studentId) {
      throw new AppError('studentId must be empty for CLASS targetType', StatusCodes.BAD_REQUEST);
    }

    const classItem = await getClassById(payload.classId);

    if (!classItem) {
      throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
    }

    const classSessionId =
      classItem.academicSessionId?._id?.toString?.() ||
      classItem.academicSessionId?.toString?.();

    if (classSessionId !== payload.academicSessionId.toString()) {
      throw new AppError('Class does not belong to selected academic session', StatusCodes.BAD_REQUEST);
    }
  }

  if (payload.targetType === discountTargetTypes.STUDENT) {
    if (!payload.studentId) {
      throw new AppError('studentId is required for STUDENT targetType', StatusCodes.BAD_REQUEST);
    }

    const student = await getStudentById(payload.studentId);

    if (!student) {
      throw new AppError('Student not found', StatusCodes.BAD_REQUEST);
    }

    const studentSessionId =
      student.academicSessionId?._id?.toString?.() ||
      student.academicSessionId?.toString?.();

    if (studentSessionId !== payload.academicSessionId.toString()) {
      throw new AppError('Student does not belong to selected academic session', StatusCodes.BAD_REQUEST);
    }

    if (payload.classId) {
      const studentClassId =
        student.classId?._id?.toString?.() ||
        student.classId?.toString?.();

      if (studentClassId !== payload.classId.toString()) {
        throw new AppError('studentId and classId mismatch', StatusCodes.BAD_REQUEST);
      }
    }
  }

  if (payload.scopeType === discountScopeTypes.COMPONENT_ONLY) {
    if (!payload.feeComponentId) {
      throw new AppError('feeComponentId is required for COMPONENT_ONLY scope', StatusCodes.BAD_REQUEST);
    }

    const feeComponent = await getFeeComponentById(payload.feeComponentId);

    if (!feeComponent) {
      throw new AppError('Fee component not found', StatusCodes.BAD_REQUEST);
    }
  }

  if (payload.scopeType === discountScopeTypes.FULL_ASSIGNMENT && payload.feeComponentId) {
    throw new AppError('feeComponentId must be empty for FULL_ASSIGNMENT scope', StatusCodes.BAD_REQUEST);
  }

  if (payload.discountType === discountTypes.PERCENTAGE && Number(payload.value) > 100) {
    throw new AppError('Percentage discount cannot exceed 100', StatusCodes.BAD_REQUEST);
  }
}

function calculateDiscountAmount({ discountType, value, baseAmount, maxDiscountAmount = null }) {
  let amount = 0;

  if (discountType === discountTypes.PERCENTAGE) {
    amount = Number(((Number(baseAmount) * Number(value)) / 100).toFixed(2));
  }

  if (discountType === discountTypes.FLAT) {
    amount = Number(Number(value).toFixed(2));
  }

  if (maxDiscountAmount !== null && maxDiscountAmount !== undefined) {
    amount = Math.min(amount, Number(maxDiscountAmount));
  }

  amount = Math.min(amount, Number(baseAmount));
  amount = Math.max(0, Number(amount.toFixed(2)));

  return amount;
}

function calculateHeaderStatus({ amountDue, amountPaid, dueDate }) {
  if (Number(amountDue) <= 0) {
    return assignmentStatuses.PAID;
  }

  if (Number(amountPaid) > 0 && Number(amountDue) > 0) {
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
  if (Number(amountDue) <= 0) {
    return assignmentComponentStatuses.PAID;
  }

  if (Number(amountPaid) > 0 && Number(amountDue) > 0) {
    return assignmentComponentStatuses.PARTIAL;
  }

  return assignmentComponentStatuses.PENDING;
}

export async function createDiscountRule(payload, authUser) {
  const normalizedCode = payload.code.trim().toUpperCase();

  const existingDiscount = await getDiscountByCode(normalizedCode);

  if (existingDiscount) {
    throw new AppError('Discount code already exists', StatusCodes.CONFLICT);
  }

  ensureDiscountWindow(payload.startDate, payload.endDate);
  await validateDiscountRelations(payload);

  return createDiscount({
    ...payload,
    code: normalizedCode,
    name: payload.name.trim(),
    value: Number(payload.value),
    maxDiscountAmount:
      payload.maxDiscountAmount !== null &&
      payload.maxDiscountAmount !== undefined &&
      payload.maxDiscountAmount !== ''
        ? Number(payload.maxDiscountAmount)
        : null,
    priority: payload.priority ? Number(payload.priority) : 1,
    createdBy: authUser.userId
  });
}

export async function getDiscountRuleList(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { code: searchRegex },
      { name: searchRegex }
    ];
  }

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.studentId) {
    filter.studentId = query.studentId;
  }

  if (query.feeComponentId) {
    filter.feeComponentId = query.feeComponentId;
  }

  if (query.targetType) {
    filter.targetType = query.targetType;
  }

  if (query.scopeType) {
    filter.scopeType = query.scopeType;
  }

  if (query.discountType) {
    filter.discountType = query.discountType;
  }

  if (query.status) {
    filter.status = query.status;
  }

  const isActive = parseBoolean(query.isActive);
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'code',
    'priority',
    'value',
    'startDate',
    'endDate',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getDiscounts({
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

export async function getDiscountRuleById(discountId) {
  const discount = await getDiscountById(discountId);

  if (!discount) {
    throw new AppError('Discount not found', StatusCodes.NOT_FOUND);
  }

  return discount;
}

export async function updateDiscountRule(discountId, payload) {
  const existingDiscount = await getDiscountById(discountId);

  if (!existingDiscount) {
    throw new AppError('Discount not found', StatusCodes.NOT_FOUND);
  }

  if (payload.code) {
    const normalizedCode = payload.code.trim().toUpperCase();

    if (normalizedCode !== existingDiscount.code) {
      const duplicateCode = await getDiscountByCode(normalizedCode);

      if (duplicateCode) {
        throw new AppError('Discount code already exists', StatusCodes.CONFLICT);
      }
    }

    payload.code = normalizedCode;
  }

  const mergedPayload = {
    academicSessionId:
      payload.academicSessionId ||
      existingDiscount.academicSessionId?._id?.toString?.() ||
      existingDiscount.academicSessionId?.toString?.(),
    targetType: payload.targetType || existingDiscount.targetType,
    classId:
      payload.classId !== undefined
        ? payload.classId
        : existingDiscount.classId?._id?.toString?.() || existingDiscount.classId?.toString?.() || null,
    studentId:
      payload.studentId !== undefined
        ? payload.studentId
        : existingDiscount.studentId?._id?.toString?.() || existingDiscount.studentId?.toString?.() || null,
    scopeType: payload.scopeType || existingDiscount.scopeType,
    feeComponentId:
      payload.feeComponentId !== undefined
        ? payload.feeComponentId
        : existingDiscount.feeComponentId?._id?.toString?.() || existingDiscount.feeComponentId?.toString?.() || null,
    discountType: payload.discountType || existingDiscount.discountType,
    value: payload.value !== undefined ? Number(payload.value) : existingDiscount.value,
    maxDiscountAmount:
      payload.maxDiscountAmount !== undefined
        ? payload.maxDiscountAmount
        : existingDiscount.maxDiscountAmount,
    startDate: payload.startDate || existingDiscount.startDate,
    endDate: payload.endDate || existingDiscount.endDate
  };

  ensureDiscountWindow(mergedPayload.startDate, mergedPayload.endDate);
  await validateDiscountRelations(mergedPayload);

  return updateDiscountById(discountId, {
    ...payload,
    ...(payload.name !== undefined && { name: payload.name.trim() }),
    ...(payload.value !== undefined && { value: Number(payload.value) }),
    ...(payload.priority !== undefined && { priority: Number(payload.priority) }),
    ...(payload.maxDiscountAmount !== undefined && {
      maxDiscountAmount:
        payload.maxDiscountAmount === null || payload.maxDiscountAmount === ''
          ? null
          : Number(payload.maxDiscountAmount)
    })
  });
}

export async function deleteDiscountRule(discountId) {
  const existingDiscount = await getDiscountById(discountId);

  if (!existingDiscount) {
    throw new AppError('Discount not found', StatusCodes.NOT_FOUND);
  }

  return deleteDiscountById(discountId);
}

async function validateDiscountApplicability({ assignment, assignmentComponents, discount }) {
  if (!assignment) {
    throw new AppError('Assignment not found', StatusCodes.BAD_REQUEST);
  }

  if (!discount) {
    throw new AppError('Discount not found', StatusCodes.BAD_REQUEST);
  }

  if (!discount.isActive || discount.status !== discountStatuses.ACTIVE) {
    throw new AppError('Discount is not active', StatusCodes.BAD_REQUEST);
  }

  const now = new Date();

  if (now < new Date(discount.startDate) || now > new Date(discount.endDate)) {
    throw new AppError('Discount is outside active date range', StatusCodes.BAD_REQUEST);
  }

  const assignmentAcademicSessionId =
    assignment.academicSessionId?._id?.toString?.() ||
    assignment.academicSessionId?.toString?.();

  const discountAcademicSessionId =
    discount.academicSessionId?._id?.toString?.() ||
    discount.academicSessionId?.toString?.();

  if (assignmentAcademicSessionId !== discountAcademicSessionId) {
    throw new AppError('Assignment and discount academic session mismatch', StatusCodes.BAD_REQUEST);
  }

  if (discount.targetType === discountTargetTypes.CLASS) {
    const assignmentClassId =
      assignment.classId?._id?.toString?.() ||
      assignment.classId?.toString?.();

    const discountClassId =
      discount.classId?._id?.toString?.() ||
      discount.classId?.toString?.();

    if (!discountClassId || assignmentClassId !== discountClassId) {
      throw new AppError('Discount does not belong to assignment class', StatusCodes.BAD_REQUEST);
    }
  }

  if (discount.targetType === discountTargetTypes.STUDENT) {
    const assignmentStudentId =
      assignment.studentId?._id?.toString?.() ||
      assignment.studentId?.toString?.();

    const discountStudentId =
      discount.studentId?._id?.toString?.() ||
      discount.studentId?.toString?.();

    if (!discountStudentId || assignmentStudentId !== discountStudentId) {
      throw new AppError('Discount does not belong to assignment student', StatusCodes.BAD_REQUEST);
    }
  }

  if (discount.scopeType === discountScopeTypes.COMPONENT_ONLY) {
    if (!discount.feeComponentId) {
      throw new AppError('Discount feeComponentId missing', StatusCodes.BAD_REQUEST);
    }

    const discountFeeComponentId =
      discount.feeComponentId?._id?.toString?.() ||
      discount.feeComponentId?.toString?.();

    const targetComponent = assignmentComponents.find((item) => {
      const componentFeeComponentId =
        item.feeComponentId?._id?.toString?.() ||
        item.feeComponentId?.toString?.();

      return componentFeeComponentId === discountFeeComponentId;
    });

    if (!targetComponent) {
      throw new AppError('Assignment does not contain target fee component', StatusCodes.BAD_REQUEST);
    }
  }
}

async function recalculateAssignmentHeader(assignmentId, session) {
  const components = await StudentFeeAssignmentComponent.find({ assignmentId }).session(session);
  const assignment = await getStudentFeeAssignmentById(assignmentId);

  if (!assignment) {
    throw new AppError('Assignment not found while recalculating', StatusCodes.NOT_FOUND);
  }

  const grossAmount = Number(
    components.reduce((sum, item) => sum + Number(item.baseAmount || 0), 0).toFixed(2)
  );

  const discountAmount = Number(
    components.reduce((sum, item) => sum + Number(item.discountAmount || 0), 0).toFixed(2)
  );

  const fineAmount = Number(
    components.reduce((sum, item) => sum + Number(item.fineAmount || 0), 0).toFixed(2)
  );

  const componentNetTotal = Number(
    components.reduce((sum, item) => sum + Number(item.netAmount || 0), 0).toFixed(2)
  );

  const componentPaidTotal = Number(
    components.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0).toFixed(2)
  );

  const lastYearBalance = Number(assignment.lastYearBalance || 0);
  const netAmount = Number((componentNetTotal + lastYearBalance).toFixed(2));
  const amountPaid = Number(componentPaidTotal.toFixed(2));
  const amountDue = Number(Math.max(0, netAmount - amountPaid).toFixed(2));

  const paymentProgressPercent =
    netAmount > 0
      ? Number(Math.min(100, ((amountPaid / netAmount) * 100).toFixed(2)))
      : 100;

  const status = calculateHeaderStatus({
    amountDue,
    amountPaid,
    dueDate: assignment.dueDate
  });

  return updateStudentFeeAssignmentById(
    assignmentId,
    {
      grossAmount,
      discountAmount,
      fineAmount,
      netAmount,
      amountPaid,
      amountDue,
      paymentProgressPercent,
      status
    },
    { session }
  );
}

export async function applyDiscountToAssignment({ assignmentId, discountId, remarks = '' }, authUser) {
  const [assignment, discount, assignmentComponents] = await Promise.all([
    getStudentFeeAssignmentById(assignmentId),
    getDiscountById(discountId),
    getAssignmentComponents(assignmentId)
  ]);

  await validateDiscountApplicability({ assignment, assignmentComponents, discount });

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    if (discount.scopeType === discountScopeTypes.FULL_ASSIGNMENT) {
      const existingApplication = await getStudentDiscountApplicationByUniqueKey({
        assignmentId,
        discountId,
        feeComponentId: null
      });

      if (existingApplication) {
        throw new AppError('This assignment-level discount is already applied', StatusCodes.CONFLICT);
      }

      const eligibleBaseAmount = Number(
        assignmentComponents.reduce((sum, item) => sum + Number(item.baseAmount || 0), 0).toFixed(2)
      );

      const totalDiscountAmount = calculateDiscountAmount({
        discountType: discount.discountType,
        value: discount.value,
        baseAmount: eligibleBaseAmount,
        maxDiscountAmount: discount.maxDiscountAmount
      });

      if (totalDiscountAmount <= 0) {
        throw new AppError('Calculated discount amount is zero', StatusCodes.BAD_REQUEST);
      }

      let distributedDiscount = 0;

      for (let index = 0; index < assignmentComponents.length; index += 1) {
        const component = assignmentComponents[index];
        const isLast = index === assignmentComponents.length - 1;

        let componentDiscount = 0;
        const currentBaseAmount = Number(component.baseAmount || 0);
        const currentDiscountAmount = Number(component.discountAmount || 0);

        if (isLast) {
          componentDiscount = Number((totalDiscountAmount - distributedDiscount).toFixed(2));
        } else {
          const proportionalShare =
            eligibleBaseAmount > 0
              ? (currentBaseAmount / eligibleBaseAmount) * totalDiscountAmount
              : 0;

          componentDiscount = Number(proportionalShare.toFixed(2));
          componentDiscount = Math.min(
            componentDiscount,
            Math.max(0, currentBaseAmount - currentDiscountAmount)
          );
        }

        distributedDiscount = Number((distributedDiscount + componentDiscount).toFixed(2));

        const updatedDiscountAmount = Number((currentDiscountAmount + componentDiscount).toFixed(2));
        const updatedNetAmount = Number(
          Math.max(
            0,
            currentBaseAmount - updatedDiscountAmount + Number(component.fineAmount || 0)
          ).toFixed(2)
        );
        const updatedAmountDue = Number(
          Math.max(0, updatedNetAmount - Number(component.amountPaid || 0)).toFixed(2)
        );

        await StudentFeeAssignmentComponent.findByIdAndUpdate(
          component._id,
          {
            discountAmount: updatedDiscountAmount,
            netAmount: updatedNetAmount,
            amountDue: updatedAmountDue,
            status: calculateComponentStatus({
              amountDue: updatedAmountDue,
              amountPaid: component.amountPaid || 0
            })
          },
          {
            new: true,
            runValidators: true,
            session
          }
        );
      }

      await createStudentDiscountApplication(
        {
          academicSessionId:
            assignment.academicSessionId?._id || assignment.academicSessionId,
          studentId:
            assignment.studentId?._id || assignment.studentId,
          assignmentId: assignment._id,
          discountId: discount._id,
          feeComponentId: null,
          appliedScope: discountAppliedScopes.ASSIGNMENT,
          discountAmount: totalDiscountAmount,
          appliedOn: new Date(),
          remarks: remarks?.trim() || '',
          createdBy: authUser.userId
        },
        { session }
      );
    }

    if (discount.scopeType === discountScopeTypes.COMPONENT_ONLY) {
      const discountFeeComponentId =
        discount.feeComponentId?._id?.toString?.() ||
        discount.feeComponentId?.toString?.();

      const targetComponent = assignmentComponents.find((item) => {
        const componentFeeComponentId =
          item.feeComponentId?._id?.toString?.() ||
          item.feeComponentId?.toString?.();

        return componentFeeComponentId === discountFeeComponentId;
      });

      if (!targetComponent) {
        throw new AppError('Target component not found in assignment', StatusCodes.BAD_REQUEST);
      }

      const existingApplication = await getStudentDiscountApplicationByUniqueKey({
        assignmentId,
        discountId,
        feeComponentId: discountFeeComponentId
      });

      if (existingApplication) {
        throw new AppError('This component-level discount is already applied', StatusCodes.CONFLICT);
      }

      const discountableBaseAmount = Math.max(
        0,
        Number(targetComponent.baseAmount || 0) - Number(targetComponent.discountAmount || 0)
      );

      const componentDiscountAmount = calculateDiscountAmount({
        discountType: discount.discountType,
        value: discount.value,
        baseAmount: discountableBaseAmount,
        maxDiscountAmount: discount.maxDiscountAmount
      });

      if (componentDiscountAmount <= 0) {
        throw new AppError('Calculated discount amount is zero', StatusCodes.BAD_REQUEST);
      }

      const updatedDiscountAmount = Number(
        (Number(targetComponent.discountAmount || 0) + componentDiscountAmount).toFixed(2)
      );

      const updatedNetAmount = Number(
        Math.max(
          0,
          Number(targetComponent.baseAmount || 0) -
            updatedDiscountAmount +
            Number(targetComponent.fineAmount || 0)
        ).toFixed(2)
      );

      const updatedAmountDue = Number(
        Math.max(0, updatedNetAmount - Number(targetComponent.amountPaid || 0)).toFixed(2)
      );

      await StudentFeeAssignmentComponent.findByIdAndUpdate(
        targetComponent._id,
        {
          discountAmount: updatedDiscountAmount,
          netAmount: updatedNetAmount,
          amountDue: updatedAmountDue,
          status: calculateComponentStatus({
            amountDue: updatedAmountDue,
            amountPaid: targetComponent.amountPaid || 0
          })
        },
        {
          new: true,
          runValidators: true,
          session
        }
      );

      await createStudentDiscountApplication(
        {
          academicSessionId:
            assignment.academicSessionId?._id || assignment.academicSessionId,
          studentId:
            assignment.studentId?._id || assignment.studentId,
          assignmentId: assignment._id,
          discountId: discount._id,
          feeComponentId:
            discount.feeComponentId?._id || discount.feeComponentId,
          appliedScope: discountAppliedScopes.COMPONENT,
          discountAmount: componentDiscountAmount,
          appliedOn: new Date(),
          remarks: remarks?.trim() || '',
          createdBy: authUser.userId
        },
        { session }
      );
    }

    const updatedAssignment = await recalculateAssignmentHeader(assignmentId, session);

    await session.commitTransaction();

    const applications = await getStudentDiscountApplications({ assignmentId });

    return {
      assignment: updatedAssignment,
      applications
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}
