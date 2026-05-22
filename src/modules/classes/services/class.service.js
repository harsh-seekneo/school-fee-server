import { StatusCodes } from 'http-status-codes';
import mongoose from 'mongoose';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, parseBoolean, escapeRegex } from '../../../common/utils/query.js';
import Student from '../../students/models/student.model.js';
import ClassModel from '../models/class.model.js';
import { archiveTrashRecord } from '../../trash/services/trash.service.js';

import { getAcademicSessionById } from '../../academicSessions/repositories/academicSession.repository.js';

import {
  createClass as createClassRecord,
  getClassById as getClassByIdRecord,
  getClassBySessionName,
  getClasses as getClassesRecords,
  updateClassById,
  addSection,
  updateSection,
  removeSection,
  addSectionSafe
} from '../repositories/class.repository.js';

export async function createClass(payload) {
  const academicSession = await getAcademicSessionById(payload.academicSessionId);

  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  }

  const name = payload.name.trim();

  const existingClass = await getClassBySessionName({
    academicSessionId: payload.academicSessionId,
    name
  });

  if (existingClass) {
    throw new AppError('Class already exists for this academic session', StatusCodes.CONFLICT);
  }

  return createClassRecord({
    ...payload,
    name
  });
}

export async function getClasses(query) {
  const { page, limit, skip } = getPagination(query);



  const filter = {};

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  const isActive = parseBoolean(query.isActive);
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');

    filter.$or = [
      { name: searchRegex },
      { 'sections.name': searchRegex } // ✅ FIXED
    ];
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'displayOrder',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getClassesRecords({
    filter,
    sort,
    skip,
    
  });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total })
  };
}

export async function getClassById(classId) {
  const classItem = await getClassByIdRecord(classId);

  if (!classItem) {
    throw new AppError('Class not found', StatusCodes.NOT_FOUND);
  }

  return classItem;
}

export async function updateClass(classId, payload) {
  const existingClass = await getClassByIdRecord(classId);

  if (!existingClass) {
    throw new AppError('Class not found', StatusCodes.NOT_FOUND);
  }

  const academicSessionId =
    payload.academicSessionId || existingClass.academicSessionId._id.toString();

  const name = payload.name ? payload.name.trim() : existingClass.name;

  const academicSession = await getAcademicSessionById(academicSessionId);

  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  }

  const duplicateClass = await getClassBySessionName({
    academicSessionId,
    name
  });

  if (duplicateClass && duplicateClass._id.toString() !== classId) {
    throw new AppError('Class already exists for this academic session', StatusCodes.CONFLICT);
  }

  return updateClassById(classId, {
    ...payload,
    name
  });
}


export async function createSection(classId, payload) {
  const existingClass = await getClassByIdRecord(classId);

  if (!existingClass) {
    throw new AppError('Class not found', StatusCodes.NOT_FOUND);
  }

  return addSectionSafe(classId, {
    name: payload.name.trim().toUpperCase(),
    displayOrder: payload.displayOrder || 0,
    isActive: payload.isActive ?? true
  });
}


export async function editSection(classId, sectionId, payload) {
  const existingClass = await getClassByIdRecord(classId);

  if (!existingClass) {
    throw new AppError('Class not found', StatusCodes.NOT_FOUND);
  }

  const sectionExists = existingClass.sections.id(sectionId);

  if (!sectionExists) {
    throw new AppError('Section not found', StatusCodes.NOT_FOUND);
  }

  return updateSection(classId, sectionId, {
    name: payload.name?.trim().toUpperCase(),
    displayOrder: payload.displayOrder,
    isActive: payload.isActive
  });
}



export async function deleteSection(classId, sectionId, authUser, deletionRemark) {
  const existingClass = await getClassByIdRecord(classId);

  if (!existingClass) {
    throw new AppError('Class not found', StatusCodes.NOT_FOUND);
  }

  const sectionExists = existingClass.sections.id(sectionId);

  if (!sectionExists) {
    throw new AppError('Section not found', StatusCodes.NOT_FOUND);
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const affectedStudents = await Student.find({
        classId,
        section: sectionExists.name
      }).lean().session(session);

      await archiveTrashRecord(
        {
          entityType: 'CLASS_SECTION',
          entity: {
            _id: sectionExists._id,
            ...sectionExists.toObject(),
            classId: existingClass._id,
            className: existingClass.name,
            academicSessionId: existingClass.academicSessionId?._id ?? existingClass.academicSessionId
          },
          displayName: `${existingClass.name}-${sectionExists.name}`,
          academicSessionId: existingClass.academicSessionId?._id ?? existingClass.academicSessionId,
          classId: existingClass._id,
          className: existingClass.name,
          section: sectionExists.name,
          deletedBy: authUser?.userId ?? null,
          deletionRemark,
          relatedSnapshots: {
            affectedStudents
          }
        },
        { session }
      );

      await Student.updateMany(
        { classId, section: sectionExists.name },
        { $set: { section: '' } },
        { session }
      );

      await ClassModel.findByIdAndUpdate(
        classId,
        { $pull: { sections: { _id: sectionId } } },
        { new: true, session }
      );
    });
  } finally {
    await session.endSession();
  }

  return getClassByIdRecord(classId);
}
