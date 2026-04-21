import mongoose from 'mongoose';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, escapeRegex } from '../../../common/utils/query.js';
import {
  feeStructureApplicabilityTypes,
  feeStructureStatuses
} from '../../../common/constants/enum.constants.js';

import { getAcademicSessionById } from '../../academicSessions/repositories/academicSession.repository.js';
import { getClassById } from '../../classes/repositories/class.repository.js';
import { getStudentById } from '../../students/repositories/student.repository.js';
import { getFeeComponentById } from '../../feeComponents/repositories/feeComponent.repository.js';

import {
  createFeeStructure as createFeeStructureRecord,
  getFeeStructureById as getFeeStructureByIdRecord,
  getFeeStructureByCode,
  getFeeStructures as getFeeStructureRecords,
  updateFeeStructureById,
  createFeeStructureComponents,
  getFeeStructureComponents,
  deleteFeeStructureComponents
} from '../repositories/feeStructure.repository.js';

async function validateApplicability(payload) {
  if (payload.applicabilityType === feeStructureApplicabilityTypes.CLASS) {
    if (!payload.classId) {
      throw new AppError('classId is required for CLASS applicability', StatusCodes.BAD_REQUEST);
    }

    if (payload.studentId) {
      throw new AppError('studentId must be empty for CLASS applicability', StatusCodes.BAD_REQUEST);
    }
  }

  if (payload.applicabilityType === feeStructureApplicabilityTypes.STUDENT) {
    if (!payload.studentId) {
      throw new AppError('studentId is required for STUDENT applicability', StatusCodes.BAD_REQUEST);
    }
  }
}

async function validateRelations(payload) {
  const academicSession = await getAcademicSessionById(payload.academicSessionId);

  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  }

  if (payload.classId) {
    const classItem = await getClassById(payload.classId);

    if (!classItem) {
      throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
    }

    if (classItem.academicSessionId._id.toString() !== payload.academicSessionId) {
      throw new AppError('Class does not belong to the selected academic session', StatusCodes.BAD_REQUEST);
    }
  }

  if (payload.studentId) {
    const student = await getStudentById(payload.studentId);

    if (!student) {
      throw new AppError('Student not found', StatusCodes.BAD_REQUEST);
    }

    if (student.academicSessionId._id.toString() !== payload.academicSessionId) {
      throw new AppError('Student does not belong to the selected academic session', StatusCodes.BAD_REQUEST);
    }

    if (payload.classId && student.classId._id.toString() !== payload.classId) {
      throw new AppError('studentId and classId mismatch', StatusCodes.BAD_REQUEST);
    }
  }
}

async function buildStructureComponents(components, feeStructureId) {
  const builtComponents = [];

  for (const [index, item] of components.entries()) {
    const feeComponent = await getFeeComponentById(item.feeComponentId);

    if (!feeComponent || !feeComponent.isActive) {
      throw new AppError(`Fee component not found or inactive at item ${index + 1}`, StatusCodes.BAD_REQUEST);
    }

    builtComponents.push({
      feeStructureId,
      feeComponentId: feeComponent._id,
      componentName: feeComponent.name,
      amount: Number(item.amount),
      displayOrder: typeof item.displayOrder === 'number' ? item.displayOrder : index,
      isOptional: typeof item.isOptional === 'boolean' ? item.isOptional : feeComponent.isOptional
    });
  }

  return builtComponents;
}

function calculateTotalAmount(components) {
  return components.reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

export async function createFeeStructure(payload, authUser) {
  const normalizedCode = payload.code.trim().toUpperCase();

  const existingFeeStructure = await getFeeStructureByCode(normalizedCode);
  if (existingFeeStructure) {
    throw new AppError('Fee structure code already exists', StatusCodes.CONFLICT);
  }

  await validateApplicability(payload);
  await validateRelations(payload);

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const feeStructure = await createFeeStructureRecord(
      {
        name: payload.name.trim(),
        code: normalizedCode,
        academicSessionId: payload.academicSessionId,
        applicabilityType: payload.applicabilityType,
        classId: payload.classId || null,
        studentId: payload.studentId || null,
        frequency: payload.frequency,
        installmentAllowed: payload.installmentAllowed ?? false,
        installmentCount: payload.installmentAllowed ? payload.installmentCount || 1 : 1,
        dueDate: payload.dueDate || null,
        totalAmount: 0,
        status: payload.status || feeStructureStatuses.DRAFT,
        notes: payload.notes?.trim() || '',
        createdBy: authUser.userId
      },
      { session }
    );

    const builtComponents = await buildStructureComponents(payload.components, feeStructure._id);
    const totalAmount = calculateTotalAmount(builtComponents);

    await createFeeStructureComponents(builtComponents, { session });

    const updatedFeeStructure = await updateFeeStructureById(
      feeStructure._id,
      { totalAmount },
      { session }
    );

    await session.commitTransaction();

    return updatedFeeStructure;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function getFeeStructures(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { name: searchRegex },
      { code: searchRegex }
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

  if (query.applicabilityType) {
    filter.applicabilityType = query.applicabilityType;
  }

  if (query.frequency) {
    filter.frequency = query.frequency;
  }

  if (query.status) {
    filter.status = query.status;
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'code',
    'totalAmount',
    'frequency',
    'status',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getFeeStructureRecords({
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

export async function getFeeStructureById(feeStructureId) {
  const feeStructure = await getFeeStructureByIdRecord(feeStructureId);

  if (!feeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.NOT_FOUND);
  }

  const components = await getFeeStructureComponents(feeStructureId);

  return {
    ...feeStructure.toObject(),
    components
  };
}

export async function updateFeeStructure(feeStructureId, payload) {
  const existingFeeStructure = await getFeeStructureByIdRecord(feeStructureId);

  if (!existingFeeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.NOT_FOUND);
  }

  if (payload.code) {
    const normalizedCode = payload.code.trim().toUpperCase();

    if (normalizedCode !== existingFeeStructure.code) {
      const duplicateCode = await getFeeStructureByCode(normalizedCode);

      if (duplicateCode) {
        throw new AppError('Fee structure code already exists', StatusCodes.CONFLICT);
      }
    }

    payload.code = normalizedCode;
  }

  const mergedPayload = {
    academicSessionId: payload.academicSessionId || existingFeeStructure.academicSessionId._id.toString(),
    applicabilityType: payload.applicabilityType || existingFeeStructure.applicabilityType,
    classId: payload.classId !== undefined ? payload.classId : existingFeeStructure.classId?._id?.toString() || null,
    studentId: payload.studentId !== undefined ? payload.studentId : existingFeeStructure.studentId?._id?.toString() || null
  };

  await validateApplicability(mergedPayload);
  await validateRelations(mergedPayload);

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const updatePayload = {
      ...(payload.name !== undefined && { name: payload.name.trim() }),
      ...(payload.code !== undefined && { code: payload.code }),
      ...(payload.academicSessionId !== undefined && { academicSessionId: payload.academicSessionId }),
      ...(payload.applicabilityType !== undefined && { applicabilityType: payload.applicabilityType }),
      ...(payload.classId !== undefined && { classId: payload.classId || null }),
      ...(payload.studentId !== undefined && { studentId: payload.studentId || null }),
      ...(payload.frequency !== undefined && { frequency: payload.frequency }),
      ...(payload.installmentAllowed !== undefined && { installmentAllowed: payload.installmentAllowed }),
      ...(payload.installmentCount !== undefined && { installmentCount: payload.installmentCount }),
      ...(payload.dueDate !== undefined && { dueDate: payload.dueDate || null }),
      ...(payload.status !== undefined && { status: payload.status }),
      ...(payload.notes !== undefined && { notes: payload.notes?.trim() || '' })
    };

    let totalAmount = existingFeeStructure.totalAmount;

    if (payload.components?.length) {
      await deleteFeeStructureComponents(feeStructureId, { session });

      const builtComponents = await buildStructureComponents(payload.components, feeStructureId);
      totalAmount = calculateTotalAmount(builtComponents);

      await createFeeStructureComponents(builtComponents, { session });
      updatePayload.totalAmount = totalAmount;
    }

    const updatedFeeStructure = await updateFeeStructureById(
      feeStructureId,
      updatePayload,
      { session }
    );

    await session.commitTransaction();

    return updatedFeeStructure;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}