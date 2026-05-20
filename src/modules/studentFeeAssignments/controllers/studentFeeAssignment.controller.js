import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  assignFeeStructureToStudent,
  assignFeeStructureToClass,
  getStudentFeeAssignmentDetail,
  getStudentFeeAssignmentList
} from '../services/studentFeeAssignment.service.js';

export const assignFeeStructureToStudentHandler = asyncHandler(async (req, res) => {
  const result = await assignFeeStructureToStudent(req.body, req.auth);

  return sendSuccess(
    res,
    result,
    'Fee structure assigned to student successfully',
    StatusCodes.CREATED
  );
});

export const assignFeeStructureToClassHandler = asyncHandler(async (req, res) => {
  const result = await assignFeeStructureToClass(req.body, req.auth);

  return sendSuccess(
    res,
    result,
    'Fee structure assigned to class students successfully',
    StatusCodes.CREATED
  );
});

export const getStudentFeeAssignmentByIdHandler = asyncHandler(async (req, res) => {
  const result = await getStudentFeeAssignmentDetail(req.params.assignmentId);

  return sendSuccess(res, result, 'Student fee assignment fetched successfully');
});

export const getStudentFeeAssignmentsHandler = asyncHandler(async (req, res) => {
  const result = await getStudentFeeAssignmentList(req.query);

  return sendSuccess(
    res,
    result.items,           // data
    'Student fee assignments fetched successfully',  // message
    StatusCodes.OK,         // statusCode
    {
      ...result.meta,
      availableClasses: result.availableClasses,  // ✅ meta ke andar bhejo
    }
  );
});