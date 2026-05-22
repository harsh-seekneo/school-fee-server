import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  createClass,
  getClasses,
  getClassById,
  updateClass,
  createSection,
  editSection,
  deleteSection
} from '../services/class.service.js';

export const createClassHandler = asyncHandler(async (req, res) => {
  const classItem = await createClass(req.body);

  return sendSuccess(
    res,
    classItem,
    'Class created successfully',
    StatusCodes.CREATED
  );
});

export const getClassesHandler = asyncHandler(async (req, res) => {
  const result = await getClasses(req.query);

  return sendSuccess(
    res,
    result.items,
    'Classes fetched successfully',
    StatusCodes.OK,
    result.meta
  );
});

export const getClassByIdHandler = asyncHandler(async (req, res) => {
  const classItem = await getClassById(req.params.classId);

  return sendSuccess(res, classItem, 'Class fetched successfully');
});

export const updateClassHandler = asyncHandler(async (req, res) => {
  const classItem = await updateClass(req.params.classId, req.body);

  return sendSuccess(res, classItem, 'Class updated successfully');
});

export const createSectionHandler = asyncHandler(async (req, res) => {
  const { classId } = req.params;

  const result = await createSection(classId, req.body);

  return sendSuccess(
    res,
    result,
    'Section added successfully',
    StatusCodes.CREATED
  );
});

export const updateSectionHandler = asyncHandler(async (req, res) => {
  const { classId, sectionId } = req.params;

  const result = await editSection(classId, sectionId, req.body);

  return sendSuccess(
    res,
    result,
    'Section updated successfully'
  );
});

export const deleteSectionHandler = asyncHandler(async (req, res) => {
  const { classId, sectionId } = req.params;

  const result = await deleteSection(classId, sectionId, req.auth, req.body?.deletionRemark);

  return sendSuccess(
    res,
    result,
    'Section deleted successfully'
  );
});
