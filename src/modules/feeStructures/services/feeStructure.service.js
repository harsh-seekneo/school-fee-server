import mongoose from 'mongoose';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, escapeRegex } from '../../../common/utils/query.js';
import {
  feeStructureApplicabilityTypes,
  feeStructureStatuses
} from '../../../common/constants/enum.constants.js';

import { getAcademicSessionById, getCurrentAcademicSession } from '../../academicSessions/repositories/academicSession.repository.js';
import { getClassById } from '../../classes/repositories/class.repository.js';
import { getStudentById } from '../../students/repositories/student.repository.js';
import { getFeeComponentById } from '../../feeComponents/repositories/feeComponent.repository.js';
import { getFeeStructureComponentsByStructureId } from '../repositories/feeStructureComponent.repository.js';

import {
  createFeeStructure as createFeeStructureRecord,
  getFeeStructureById as getFeeStructureByIdRecord,
  getFeeStructureByCode,
  getFeeStructures as getFeeStructureRecords,
  updateFeeStructureById,
  deleteFeeStructureById
} from '../repositories/feeStructure.repository.js';
import { createFeeStructureComponents, deleteFeeStructureComponentsByStructureId } from '../repositories/feeStructureComponent.repository.js';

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

  // if (!academicSession) {
  //   throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  // }

  if (payload.classId) {
    const classItem = await getClassById(payload.classId);

    if (!classItem) {
      throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
    }

    // if (classItem.academicSessionId._id.toString() !== payload.academicSessionId) {
    //   throw new AppError('Class does not belong to the selected academic session', StatusCodes.BAD_REQUEST);
    // }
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

async function buildSectionsWithComponents(sectionsData) {
  const sections = [];

  console.log('Building sections with components:', JSON.stringify(sectionsData, null, 2));
  for (const [sectionIndex, section] of sectionsData?.entries()) {
    const builtComponents = [];

    for (const [componentIndex, item] of section.components?.entries()) {
      const feeComponent = await getFeeComponentById(item.feeComponentId);

      if (!feeComponent || !feeComponent.isActive) {
        throw new AppError(
          `Fee component not found or inactive in section ${section.name} at item ${componentIndex + 1}`,
          StatusCodes.BAD_REQUEST
        );
      }

      builtComponents.push({
        feeComponentId: feeComponent._id,
        componentName: feeComponent.name,
        amount: Number(item.amount),
        displayOrder: typeof item.displayOrder === 'number' ? item.displayOrder : componentIndex,
        isOptional: typeof item.isOptional === 'boolean' ? item.isOptional : feeComponent.isOptional
      });
    }

    sections.push({
      name: section.name,
      displayOrder: typeof section.displayOrder === 'number' ? section.displayOrder : sectionIndex,
      components: builtComponents
    });
  }

  return sections;
}

function calculateTotalAmount(sections) {
  return sections.reduce((total, section) => {
    const sectionTotal = section.components.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return total + sectionTotal;
  }, 0);
}

export async function createFeeStructure(payload, authUser) {

  const currentSession = await getCurrentAcademicSession();
  if (!currentSession) {
    throw new AppError('No active academic session found', StatusCodes.BAD_REQUEST);
  }

  let className = '';
  let classCode = '';
  if (payload.classId) {
    const classItem = await getClassById(payload.classId);
    if (!classItem) throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
    className = classItem.name;
    classCode = classItem._id;
  }

 const getRandomString = (length = 5) => {
  return Math.random().toString(36).substring(2, 2 + length);
};

const generatedName =
  payload.applicabilityType === "STUDENT"
    ? `${getRandomString()}_${payload.applicabilityType}_${currentSession.name}`
    : `${className}_${payload.applicabilityType}_${currentSession.name}`;

const generatedCode =
  payload.applicabilityType === "STUDENT"
    ? `${classCode}_${payload.applicabilityType}_${currentSession.code}_${getRandomString()}`
    : `${classCode}_${payload.applicabilityType}_${currentSession.code}`;

const finalCode = generatedCode
  .trim()
  .toUpperCase()
  .replace(/\s+/g, "_");

  const existing = await getFeeStructureByCode(finalCode);
  if (existing) {
    throw new AppError(`Fee structure already exists: ${finalCode}`, StatusCodes.CONFLICT);
  }


  await validateRelations({ ...payload, academicSessionId: currentSession._id });

  // ✅ Components validate + build karo
  const builtComponents = [];
  for (const [index, item] of payload.components.entries()) {
    const feeComponent = await getFeeComponentById(item.feeComponentId);

    if (!feeComponent || !feeComponent.isActive) {
      throw new AppError(
        `Fee component not found or inactive at index ${index + 1}`,
        StatusCodes.BAD_REQUEST
      );
    }

    builtComponents.push({
      feeComponentId: feeComponent._id,
      componentName: feeComponent.name,
      amount: Number(item.amount),
      displayOrder: typeof item.displayOrder === 'number' ? item.displayOrder : index,
      isOptional: typeof item.isOptional === 'boolean' ? item.isOptional : feeComponent.isOptional,
    });
  }

  const totalAmount = builtComponents.reduce((sum, c) => sum + c.amount, 0);

  // ✅ Pehle FeeStructure save karo
  const feeStructure = await createFeeStructureRecord({
    name: generatedName,
    code: generatedCode,
    academicSessionId: currentSession._id,
    applicabilityType: payload.applicabilityType,
    classId: payload.classId || null,
    studentIds: payload.studentIds || null,
    frequency: payload.frequency,
    installmentAllowed: payload.installmentAllowed ?? false,
    installmentCount: payload.installmentAllowed ? payload.installmentCount || 1 : 1,
    dueDate: payload.dueDate || null,
    totalAmount,
    status: payload.status || feeStructureStatuses.DRAFT,
    notes: payload.notes?.trim() || '',
    createdBy: authUser.userId,
  });

  // ✅ Phir FeeStructureComponent collection mein save karo
  await createFeeStructureComponents(
    builtComponents.map((c) => ({
      ...c,
      feeStructureId: feeStructure._id,  // link karo
    }))
  );

  return feeStructure;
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

  // ✅ Separate collection se components fetch karo
  const components = await getFeeStructureComponentsByStructureId(feeStructureId);

  return {
    ...feeStructure.toObject(),
    components, // flat array
  };
}

export async function updateFeeStructure(feeStructureId, payload) {
  // 1. Existing record fetch karo
  const existingFeeStructure = await getFeeStructureByIdRecord(feeStructureId);
  if (!existingFeeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.NOT_FOUND);
  }

  // 2. Applicability validate karo
  const mergedPayload = {
    academicSessionId: existingFeeStructure.academicSessionId._id?.toString() || existingFeeStructure.academicSessionId,
    applicabilityType: payload.applicabilityType || existingFeeStructure.applicabilityType,
    classId: payload.classId !== undefined ? payload.classId : existingFeeStructure.classId?._id?.toString() || null,
    studentIds: payload.studentIds !== undefined ? payload.studentIds : existingFeeStructure.studentIds || null,
  };

  
  await validateRelations(mergedPayload);

  // 3. Sirf allowed fields update karo
  // name, code, academicSessionId — TOUCH NAHI KARNA
  const updatePayload = {
    ...(payload.applicabilityType !== undefined && { applicabilityType: payload.applicabilityType }),
    ...(payload.classId !== undefined && { classId: payload.classId || null }),
    ...(payload.studentIds !== undefined && { studentIds: payload.studentIds || null }),
    ...(payload.frequency !== undefined && { frequency: payload.frequency }),
    ...(payload.installmentAllowed !== undefined && { installmentAllowed: payload.installmentAllowed }),
    ...(payload.installmentCount !== undefined && { installmentCount: payload.installmentCount }),
    ...(payload.dueDate !== undefined && { dueDate: payload.dueDate || null }),
    ...(payload.status !== undefined && { status: payload.status }),
    ...(payload.notes !== undefined && { notes: payload.notes?.trim() || '' }),
  };

  // 4. Components update karo agar aaye hain
  if (payload.components?.length) {
    const builtComponents = [];

    for (const [index, item] of payload.components.entries()) {
      const feeComponent = await getFeeComponentById(item.feeComponentId);

      if (!feeComponent || !feeComponent.isActive) {
        throw new AppError(
          `Fee component not found or inactive at index ${index + 1}`,
          StatusCodes.BAD_REQUEST
        );
      }

      builtComponents.push({
        feeComponentId: feeComponent._id,
        componentName: feeComponent.name,
        amount: Number(item.amount),
        displayOrder: typeof item.displayOrder === 'number' ? item.displayOrder : index,
        isOptional: typeof item.isOptional === 'boolean' ? item.isOptional : feeComponent.isOptional,
      });
    }

    const totalAmount = builtComponents.reduce((sum, c) => sum + c.amount, 0);
    updatePayload.totalAmount = totalAmount;

    // Purane components delete, naye save
    await deleteFeeStructureComponentsByStructureId(feeStructureId);
    await createFeeStructureComponents(
      builtComponents.map((c) => ({
        ...c,
        feeStructureId: feeStructureId,
      }))
    );
  }

  // 5. FeeStructure update karo
  const updatedFeeStructure = await updateFeeStructureById(feeStructureId, updatePayload);

  return updatedFeeStructure;
}

export async function deleteFeeStructure(feeStructureId) {
  const existingFeeStructure = await getFeeStructureByIdRecord(feeStructureId);

  if (!existingFeeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.NOT_FOUND);
  }

  return deleteFeeStructureById(feeStructureId);
}
