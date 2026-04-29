import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  createStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent,
  getStudentDetails,
  getNextStudentIdPreview
} from '../services/student.service.js';

export const createStudentHandler = asyncHandler(async (req, res) => {
  const student = await createStudent(req.body);

  return sendSuccess(
    res,
    student,
    'Student created successfully',
    StatusCodes.CREATED
  );
});

export const getStudentsHandler = asyncHandler(async (req, res) => {
  const result = await getStudents(req.query);

  return sendSuccess(
    res,
    result.items,
    'Students fetched successfully',
    StatusCodes.OK,
    result.meta
  );
});

export const getStudentByIdHandler = asyncHandler(async (req, res) => {
  const student = await getStudentById(req.params.studentId);

  return sendSuccess(res, student, 'Student fetched successfully');
});

export const getStudentDetailsHandler = asyncHandler(async (req, res) => {
  const studentDetails = await getStudentDetails(req.params.studentId)

  return sendSuccess(
    res,
    studentDetails,
    'Student details fetched successfully'
  )
})

export const updateStudentHandler = asyncHandler(async (req, res) => {
  const student = await updateStudent(req.params.studentId, req.body);

  return sendSuccess(res, student, 'Student updated successfully');
});

export const getNextStudentIdHandler = asyncHandler(async (req, res) => {
  const result = await getNextStudentIdPreview();

  return sendSuccess(
    res,
    result,
    'Next student ID generated successfully',
    StatusCodes.OK
  );
});

export const deleteStudentHandler = asyncHandler(async (req, res) => {
  const student = await deleteStudent(req.params.studentId);

  return sendSuccess(res, student, 'Student deleted successfully');
});
