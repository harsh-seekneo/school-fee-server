import { StatusCodes } from 'http-status-codes';
import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import userService from '../services/user.service.js';

const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body);
  return sendSuccess(res, user, 'User created successfully', StatusCodes.CREATED);
});

const getUsers = asyncHandler(async (req, res) => {
  const users = [
    {
      id: 1,
      name: "Yash Shah",
      email: "yashshah@school.edu",
      role: "Admin",
      status: "Active",
      lastLogin: "2026-04-13 10:30 AM",
    },
    {
      id: 2,
      name: "Sarah Patel",
      email: "sarahpatel@school.edu",
      role: "Accounts Staff",
      status: "Active",
      lastLogin: "2026-04-13 09:15 AM",
    },
    {
      id: 3,
      name: "Raj Gowda",
      email: "rajgowda@school.edu",
      role: "Accounts Staff",
      status: "Inactive",
      lastLogin: "2026-04-10 03:20 PM",
    },
  ];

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