import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  createPayment,
  getPaymentTransactionDetail,
  getPaymentList,
  reversePayment
} from '../services/payment.service.js';

export const createPaymentHandler = asyncHandler(async (req, res) => {
  const result = await createPayment(req.body, req.auth);

  return sendSuccess(
    res,
    result,
    'Payment collected successfully',
    StatusCodes.CREATED
  );
});

export const getPaymentsHandler = asyncHandler(async (req, res) => {
  const result = await getPaymentList(req.query);

  return sendSuccess(
    res,
    result.items,
    'Payments fetched successfully',
    StatusCodes.OK,
    result.meta
  );
});

export const getPaymentByIdHandler = asyncHandler(async (req, res) => {
  const result = await getPaymentTransactionDetail(req.params.paymentTransactionId);

  return sendSuccess(res, result, 'Payment fetched successfully');
});

export const reversePaymentHandler = asyncHandler(async (req, res) => {
  const result = await reversePayment(
    req.params.paymentTransactionId,
    req.body,
    req.auth
  );

  return sendSuccess(res, result, 'Payment reversed successfully');
});
