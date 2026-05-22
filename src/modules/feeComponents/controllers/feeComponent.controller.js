import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  createFeeComponent,
  getFeeComponents,
  getFeeComponentById,
  updateFeeComponent,
  deleteFeeComponent,
  getStudentsByFeeComponentId
} from '../services/feeComponent.service.js';

export const createFeeComponentHandler = asyncHandler(async (req, res) => {
  const feeComponent = await createFeeComponent(req.body);

  return sendSuccess(
    res,
    feeComponent,
    'Fee component created successfully',
    StatusCodes.CREATED
  );
});

export const getFeeComponentsHandler = asyncHandler(async (req, res) => {
  const result = await getFeeComponents(req.query);

 

  return sendSuccess(
    res,
    result.items,
    'Fee components fetched successfully',
    StatusCodes.OK,
    result.meta
  );
});

export const getFeeComponentByIdHandler = asyncHandler(async (req, res) => {
  const feeComponent = await getFeeComponentById(req.params.feeComponentId);

  return sendSuccess(res, feeComponent, 'Fee component fetched successfully');
});

export const getStudentsByFeeComponentIdHandler = asyncHandler(async (req, res) => {
  const result = await getStudentsByFeeComponentId(
    req.params.feeComponentId,
    req.query   // search, classId, feeStatus, page, limit
  );

  return sendSuccess(res, result, 'Students fetched successfully');
});

export const updateFeeComponentHandler = asyncHandler(async (req, res) => {
  const feeComponent = await updateFeeComponent(req.params.feeComponentId, req.body);

  return sendSuccess(res, feeComponent, 'Fee component updated successfully');
});

export const deleteFeeComponentHandler = asyncHandler(async (req, res) => {
  const feeComponent = await deleteFeeComponent(req.params.feeComponentId, req.auth, req.body?.deletionRemark);

  return sendSuccess(res, feeComponent, 'Fee component deleted successfully');
});
