import { StatusCodes } from 'http-status-codes';
import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import userService from '../services/user.service.js';

const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body);
  return sendSuccess(res, user, 'User created successfully', StatusCodes.CREATED);
});

const getUsers = asyncHandler(async (req, res) => {
  const users = await userService.getUsers();
  return sendSuccess(res, users, 'Users fetched successfully');
});

const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.params.userId);
  return sendSuccess(res, user, 'User fetched successfully');
});

const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.params.userId, req.body);
  return sendSuccess(res, user, 'User updated successfully');
});

export default {
  createUser,
  getUsers,
  getUserById,
  updateUser
};