import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  createAcademicSession,
  getAcademicSessions,
  getAcademicSessionById,
  updateAcademicSession
} from '../services/academicSession.service.js';

export const createAcademicSessionHandler = asyncHandler(async (req, res) => {
  const academicSession = await createAcademicSession(req.body);

  return sendSuccess(
    res,
    academicSession,
    'Academic session created successfully',
    StatusCodes.CREATED
  );
});

export const getAcademicSessionsHandler = asyncHandler(async (req, res) => {
  const result = await getAcademicSessions(req.query);

  return sendSuccess(
    res,
    result.items,
    'Academic sessions fetched successfully',
    StatusCodes.OK,
    result.meta
  );
});

export const getAcademicSessionByIdHandler = asyncHandler(async (req, res) => {
  const academicSession = await getAcademicSessionById(req.params.academicSessionId);

  return sendSuccess(res, academicSession, 'Academic session fetched successfully');
});

export const updateAcademicSessionHandler = asyncHandler(async (req, res) => {
  const academicSession = await updateAcademicSession(req.params.academicSessionId, req.body);

  return sendSuccess(res, academicSession, 'Academic session updated successfully');
});