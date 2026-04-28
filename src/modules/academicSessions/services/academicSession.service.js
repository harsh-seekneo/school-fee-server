import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, parseBoolean, escapeRegex } from '../../../common/utils/query.js';
import { academicSessionStatuses } from '../../../common/constants/enum.constants.js';

import {
  createAcademicSession as createAcademicSessionRecord,
  getAcademicSessionById as getAcademicSessionByIdRecord,
  getAcademicSessionByCode,
  getCurrentAcademicSession,
  updateAcademicSessionById,
  updateManyAcademicSessions,
  getAcademicSessions as getAcademicSessionsRecords
} from '../repositories/academicSession.repository.js';

export async function createAcademicSession(payload) {
  const existingAcademicSession = await getAcademicSessionByCode(payload.code.toUpperCase());

  if (existingAcademicSession) {
    throw new AppError('Academic session code already exists', StatusCodes.CONFLICT);
  }

  if (new Date(payload.endDate) <= new Date(payload.startDate)) {
    throw new AppError('endDate must be greater than startDate', StatusCodes.BAD_REQUEST);
  }

  if (payload.isCurrent) {
    await updateManyAcademicSessions({ isCurrent: true }, { isCurrent: false });
  }

  if (payload.status === academicSessionStatuses.ACTIVE && payload.isCurrent !== true) {
    payload.isCurrent = true;
    await updateManyAcademicSessions({ isCurrent: true }, { isCurrent: false });
  }

  return createAcademicSessionRecord({
    ...payload,
    code: payload.code.toUpperCase()
  });
}

export async function getAcademicSessions(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { name: searchRegex },
      { code: searchRegex }
    ];
  }

  // ✅ Fix 1 — isCurrent filter correctly applied
  const isCurrent = parseBoolean(query.isCurrent);
  if (typeof isCurrent === 'boolean') {
    filter.isCurrent = isCurrent; // ← field bhi sahi, value bhi boolean
  }

  // ✅ Fix 2 — isActive alag se handle karo
  const isActive = parseBoolean(query.isActive);
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  }

  if (query.status) {
    filter.status = query.status;
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'code',
    'startDate',
    'endDate',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getAcademicSessionsRecords({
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

export async function getAcademicSessionById(academicSessionId) {
  const academicSession = await getAcademicSessionByIdRecord(academicSessionId);

  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.NOT_FOUND);
  }

  return academicSession;
}

export async function updateAcademicSession(academicSessionId, payload) {
  const existingAcademicSession = await getAcademicSessionByIdRecord(academicSessionId);

  if (!existingAcademicSession) {
    throw new AppError('Academic session not found', StatusCodes.NOT_FOUND);
  }

  if (payload.code && payload.code.toUpperCase() !== existingAcademicSession.code) {
    const duplicateCode = await getAcademicSessionByCode(payload.code.toUpperCase());

    if (duplicateCode) {
      throw new AppError('Academic session code already exists', StatusCodes.CONFLICT);
    }
  }

  const startDate = payload.startDate ? new Date(payload.startDate) : new Date(existingAcademicSession.startDate);
  const endDate = payload.endDate ? new Date(payload.endDate) : new Date(existingAcademicSession.endDate);

  if (endDate <= startDate) {
    throw new AppError('endDate must be greater than startDate', StatusCodes.BAD_REQUEST);
  }

  if (payload.isCurrent === true) {
    await updateManyAcademicSessions(
      { _id: { $ne: academicSessionId }, isCurrent: true },
      { isCurrent: false }
    );
  }

  if (payload.status === academicSessionStatuses.ACTIVE) {
    payload.isCurrent = true;
    await updateManyAcademicSessions(
      { _id: { $ne: academicSessionId }, isCurrent: true },
      { isCurrent: false }
    );
  }

  const updatedAcademicSession = await updateAcademicSessionById(academicSessionId, {
    ...payload,
    code: payload.code ? payload.code.toUpperCase() : existingAcademicSession.code
  });

  return updatedAcademicSession;
}

export async function getActiveOrCurrentAcademicSession() {
  const currentAcademicSession = await getCurrentAcademicSession();

  if (currentAcademicSession) {
    return currentAcademicSession;
  }

  throw new AppError('No current academic session found', StatusCodes.NOT_FOUND);
}