import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, parseBoolean, escapeRegex } from '../../../common/utils/query.js';

import { getAcademicSessionById } from '../../academicSessions/repositories/academicSession.repository.js';

import {
  createClass as createClassRecord,
  getClassById as getClassByIdRecord,
  getClassBySessionNameSection,
  getClasses as getClassesRecords,
  updateClassById
} from '../repositories/class.repository.js';

export async function createClass(payload) {
  const academicSession = await getAcademicSessionById(payload.academicSessionId);

  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  }

  const existingClass = await getClassBySessionNameSection({
    academicSessionId: payload.academicSessionId,
    name: payload.name.trim(),
    section: payload.section.trim()
  });

  if (existingClass) {
    throw new AppError('Class already exists for this academic session', StatusCodes.CONFLICT);
  }

  return createClassRecord({
    ...payload,
    name: payload.name.trim(),
    section: payload.section.trim().toUpperCase()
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
      { section: searchRegex }
    ];
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'section',
    'displayOrder',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getClassesRecords({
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

  const academicSessionId = payload.academicSessionId || existingClass.academicSessionId._id.toString();
  const name = payload.name ? payload.name.trim() : existingClass.name;
  const section = payload.section ? payload.section.trim().toUpperCase() : existingClass.section;

  const academicSession = await getAcademicSessionById(academicSessionId);

  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  }

  const duplicateClass = await getClassBySessionNameSection({
    academicSessionId,
    name,
    section
  });

  if (duplicateClass && duplicateClass._id.toString() !== classId) {
    throw new AppError('Class already exists for this academic session', StatusCodes.CONFLICT);
  }

  return updateClassById(classId, {
    ...payload,
    name,
    section
  });
}