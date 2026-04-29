import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, parseBoolean, escapeRegex } from '../../../common/utils/query.js';

import {
  createFeeComponent as createFeeComponentRecord,
  getFeeComponentById as getFeeComponentByIdRecord,
  getFeeComponentByCode,
  getFeeComponents as getFeeComponentRecords,
  updateFeeComponentById,
  deleteFeeComponentById
} from '../repositories/feeComponent.repository.js';

export async function createFeeComponent(payload) {
  const normalizedCode = payload.code.trim().toUpperCase();
  const existingFeeComponent = await getFeeComponentByCode(normalizedCode);

  if (existingFeeComponent) {
    throw new AppError('Fee component code already exists', StatusCodes.CONFLICT);
  }

  return createFeeComponentRecord({
    ...payload,
    code: normalizedCode,
    name: payload.name.trim()
  });
}

export async function getFeeComponents(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { code: searchRegex },
      { name: searchRegex }
    ];
  }

  if (query.category) {
    filter.category = query.category;
  }

  if (query.recurrenceType) {
    filter.recurrenceType = query.recurrenceType;
  }

  const isOptional = parseBoolean(query.isOptional);
  if (typeof isOptional === 'boolean') {
    filter.isOptional = isOptional;
  }

  const isActive = parseBoolean(query.isActive);
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'code',
    'name',
    'category',
    'recurrenceType',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getFeeComponentRecords({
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

export async function getFeeComponentById(feeComponentId) {
  const feeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!feeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  return feeComponent;
}

export async function updateFeeComponent(feeComponentId, payload) {
  const existingFeeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!existingFeeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  if (payload.code) {
    const normalizedCode = payload.code.trim().toUpperCase();

    if (normalizedCode !== existingFeeComponent.code) {
      const duplicate = await getFeeComponentByCode(normalizedCode);

      if (duplicate) {
        throw new AppError('Fee component code already exists', StatusCodes.CONFLICT);
      }
    }

    payload.code = normalizedCode;
  }

  if (payload.name) {
    payload.name = payload.name.trim();
  }

  return updateFeeComponentById(feeComponentId, payload);
}

export async function deleteFeeComponent(feeComponentId) {
  const existingFeeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!existingFeeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  return deleteFeeComponentById(feeComponentId);
}
