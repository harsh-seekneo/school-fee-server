import { StatusCodes } from 'http-status-codes';
import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import userService from '../services/user.service.js';
import AppError from '../../../common/errors/app.error.js';

const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body);
  return sendSuccess(res, user, 'User created successfully', StatusCodes.CREATED);
});

// ✅ FIXED: replaced hardcoded array with real service call
const getUsers = asyncHandler(async (req, res) => {
  const { search, role } = req.query;
  const users = await userService.getUsers({ search, role });
  return sendSuccess(res, users, 'Users fetched successfully');
});

const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.params.userId);
  if (!user) throw new AppError('User not found', StatusCodes.NOT_FOUND);
  return sendSuccess(res, user, 'User fetched successfully');
});

const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.params.userId, req.body);
  if (!user) throw new AppError('User not found', StatusCodes.NOT_FOUND);
  return sendSuccess(res, user, 'User updated successfully');
});

// ✅ NEW: delete handler (route already missing — add to router too)
const deleteUser = asyncHandler(async (req, res) => {
  const user = await userService.deleteUser(req.params.userId, req.auth, req.body?.deletionRemark);
  if (!user) throw new AppError('User not found', StatusCodes.NOT_FOUND);
  return sendSuccess(res, null, 'User deleted successfully');
});

export default {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  deleteUser   // ✅ added
};
