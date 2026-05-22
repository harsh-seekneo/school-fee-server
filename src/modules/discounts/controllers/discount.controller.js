import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  createDiscountRule,
  getDiscountRuleList,
  getDiscountRuleById,
  updateDiscountRule,
  deleteDiscountRule,
  applyDiscountToAssignment
} from '../services/discount.service.js';

export const createDiscountHandler = asyncHandler(async (req, res) => {
  const discount = await createDiscountRule(req.body, req.auth);

  return sendSuccess(
    res,
    discount,
    'Discount created successfully',
    StatusCodes.CREATED
  );
});

export const getDiscountsHandler = asyncHandler(async (req, res) => {
  const result = await getDiscountRuleList(req.query);

  return sendSuccess(
    res,
    result.items,
    'Discounts fetched successfully',
    StatusCodes.OK,
    result.meta
  );
});

export const getDiscountByIdHandler = asyncHandler(async (req, res) => {
  const discount = await getDiscountRuleById(req.params.discountId);

  return sendSuccess(res, discount, 'Discount fetched successfully');
});

export const updateDiscountHandler = asyncHandler(async (req, res) => {
  const discount = await updateDiscountRule(req.params.discountId, req.body);

  return sendSuccess(res, discount, 'Discount updated successfully');
});

export const deleteDiscountHandler = asyncHandler(async (req, res) => {
  const discount = await deleteDiscountRule(req.params.discountId, req.auth, req.body?.deletionRemark);

  return sendSuccess(res, discount, 'Discount deleted successfully');
});

export const applyDiscountHandler = asyncHandler(async (req, res) => {
  const result = await applyDiscountToAssignment(req.body, req.auth);

  return sendSuccess(res, result, 'Discount applied successfully');
});
