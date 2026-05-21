import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  getDashboardSummary,
  getClassWiseCollection,
  getSessionWiseCollection,
  getDefaulters,
  getPartialPaymentReminders
} from '../services/report.service.js';
import { getPaymentTransactionDetail } from '../../payments/services/payment.service.js';
import mongoose from 'mongoose';
import { fetchOnlyRemainingAmount } from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';

export const getDashboardSummaryHandler = asyncHandler(async (req, res) => {
  const result = await getDashboardSummary(req.query);
  return sendSuccess(res, result, 'Dashboard summary fetched successfully');
});

export const getTransactionDataHandler = asyncHandler(async (req, res) => {
  const result = await getPaymentTransactionDetail(new mongoose.Types.ObjectId(req.params.id));
  const remainingAmount = await fetchOnlyRemainingAmount(result.studentId._id);

  return sendSuccess(res, { ...result, remainingAmount }, 'Transaction data fetched successfully');
});

export const getClassWiseCollectionHandler = asyncHandler(async (req, res) => {
  const result = await getClassWiseCollection(req.query);
  return sendSuccess(res, result, 'Class-wise collection fetched successfully');
});

export const getSessionWiseCollectionHandler = asyncHandler(async (req, res) => {
  const result = await getSessionWiseCollection(req.query);
  return sendSuccess(res, result, 'Session-wise collection fetched successfully');
});

export const getDefaultersHandler = asyncHandler(async (req, res) => {
  const result = await getDefaulters(req.query);
  
  return sendSuccess(res, result[0], 'Defaulter report fetched successfully');
});

export const getPartialPaymentRemindersHandler = asyncHandler(async (req, res) => {
  const result = await getPartialPaymentReminders(req.query);

  return sendSuccess(res, result, 'Partial payment reminders fetched successfully');
});
