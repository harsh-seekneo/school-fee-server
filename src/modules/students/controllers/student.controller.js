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
  getNextStudentIdPreview,
  getAdmissionYears
} from '../services/student.service.js';
import ClassModel from '../../classes/models/class.model.js';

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


function extractClassKey(name) {
  const normalized = name.trim().toUpperCase()

  // Named early-education classes
  if (/^NUR(SERY)?$/.test(normalized)) return { type: 'named', key: 'NUR' }
  if (/^LKG$/.test(normalized))        return { type: 'named', key: 'LKG' }
  if (/^UKG$/.test(normalized))        return { type: 'named', key: 'UKG' }

  // Numeric classes: "Class 1", "Class 10", "1", "10"
  const match = normalized.match(/\d+/)
  if (match) return { type: 'numeric', key: match[0] }

  return null
}

export const getNextStudentIdHandler = asyncHandler(async (req, res) => {
  const { classId } = req.query

  if (!classId) {
    return res.status(400).json({ message: 'classId is required' })
  }

  const classDoc = await ClassModel.findById(classId).lean()
  if (!classDoc) {
    return res.status(404).json({ message: 'Class not found' })
  }

  const classKey = extractClassKey(classDoc.name)  // ← new helper
  if (!classKey) {
    return res.status(400).json({ message: 'Could not resolve class key from class name' })
  }

  const result = await getNextStudentIdPreview(classKey)

  return sendSuccess(res, result, 'Next student ID generated successfully', StatusCodes.OK)
})




export const deleteStudentHandler = asyncHandler(async (req, res) => {
  const student = await deleteStudent(req.params.studentId, req.auth, req.body?.deletionRemark);

  return sendSuccess(res, student, 'Student deleted successfully');
});

export const getAdmissionYearsHandler = asyncHandler(async (req, res) => {
  const years = await getAdmissionYears();
  return sendSuccess(res, years, 'Admission years fetched successfully');
});
