import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, escapeRegex } from '../../../common/utils/query.js';

import {
  createFeeComponent as createFeeComponentRecord,
  getFeeComponentById as getFeeComponentByIdRecord,
  getFeeComponentByCode,
  getFeeComponents as getFeeComponentRecords,
  updateFeeComponentById,
  deleteFeeComponentById,
  getStudentsByFeeComponentRecord
} from '../repositories/feeComponent.repository.js';


// Generates a unique code from name, e.g. "Tuition Fee" → "TUITION-FEE"
async function generateUniqueCode(name) {
  const base = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')  // non-alphanumeric → dash
    .replace(/^-+|-+$/g, '');      // trim leading/trailing dashes

  let code = base;
  let suffix = 1;

  while (await getFeeComponentByCode(code)) {
    code = `${base}-${suffix}`;
    suffix++;
  }

  return code;
}


export async function createFeeComponent(payload) {
  const code = await generateUniqueCode(payload.name);

  return createFeeComponentRecord({
    code,
    name: payload.name.trim(),
    defaultAmount: payload.defaultAmount,
    description: payload.description?.trim() ?? '',
  });
}


export async function getFeeComponents(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.name = searchRegex;
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'defaultAmount',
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


export async function getStudentsByFeeComponentId(feeComponentId, query) {
  const {
    search   = '',
    classId  = 'ALL',
    feeStatus = 'ALL',
    page     = 1,
    limit    = 10
  } = query;

  const result = await getStudentsByFeeComponentRecord(feeComponentId, {
    search,
    classId,
    feeStatus,
    page: Number(page),
    limit: Number(limit)
  });

  if (!result) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  return result;
}




export async function updateFeeComponent(feeComponentId, payload) {
  const existingFeeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!existingFeeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  const updateData = {};

  if (payload.name !== undefined) {
    updateData.name = payload.name.trim();

    // Regenerate code only if name changed
    if (payload.name.trim() !== existingFeeComponent.name) {
      updateData.code = await generateUniqueCode(payload.name);
    }
  }

  if (payload.defaultAmount !== undefined) {
    updateData.defaultAmount = payload.defaultAmount;
  }

  if (payload.description !== undefined) {
    updateData.description = payload.description.trim();
  }

  return updateFeeComponentById(feeComponentId, updateData);
}


export async function deleteFeeComponent(feeComponentId) {
  const existingFeeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!existingFeeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  return deleteFeeComponentById(feeComponentId);
}
