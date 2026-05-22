import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  createFeeStructure,
  getFeeStructures,
  getFeeStructureById,
  updateFeeStructure,
  deleteFeeStructure
} from '../services/feeStructure.service.js';

export const createFeeStructureHandler = asyncHandler(async (req, res) => {
  const feeStructure = await createFeeStructure(req.body, req.auth);

  return sendSuccess(
    res,
    feeStructure,
    'Fee structure created successfully',
    StatusCodes.CREATED
  );
});

export const getFeeStructuresHandler = asyncHandler(async (req, res) => {
  const result = await getFeeStructures(req.query);

  return sendSuccess(
    res,
    result.items,
    'Fee structures fetched successfully',
    StatusCodes.OK,
    result.meta
  );
});

export const getFeeStructureByIdHandler = asyncHandler(async (req, res) => {
  const feeStructure = await getFeeStructureById(req.params.feeStructureId);

  return sendSuccess(res, feeStructure, 'Fee structure fetched successfully');
});

export const updateFeeStructureHandler = asyncHandler(async (req, res) => {
  const feeStructure = await updateFeeStructure(req.params.feeStructureId, req.body);

  return sendSuccess(res, feeStructure, 'Fee structure updated successfully');
});

export const deleteFeeStructureHandler = asyncHandler(async (req, res) => {
  const feeStructure = await deleteFeeStructure(req.params.feeStructureId, req.auth, req.body?.deletionRemark);

  return sendSuccess(res, feeStructure, 'Fee structure deleted successfully');
});
