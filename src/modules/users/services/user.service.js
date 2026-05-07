import { StatusCodes } from 'http-status-codes';
import AppError from '../../../common/errors/app.error.js';
import { hashPassword } from '../../../common/utils/password.js';

import userRepository from '../repositories/user.repository.js';
import roleRepository from '../../roles/repositories/role.repository.js';


/**
 * ================= CREATE USER =================
 */
async function createUser(payload) {
  const existingUser = await userRepository.getUserByEmail(payload.email);

  if (existingUser) {
    throw new AppError('Email already registered', StatusCodes.CONFLICT);
  }

  const role = await roleRepository.getRoleById(payload.roleId);

  if (!role || !role.isActive) {
    throw new AppError('Role not found or inactive', StatusCodes.BAD_REQUEST);
  }

  const passwordHash = await hashPassword(payload.password);

  return userRepository.createUser({
    fullName: payload.fullName,
    email: payload.email,
    passwordHash,
    roleId: payload.roleId,
    phone: payload.phone || '',
    isActive:
      typeof payload.isActive === 'boolean' ? payload.isActive : true,
  });
}


/**
 * ================= GET ALL USERS =================
 * 🔥 IMPORTANT: MAP BACKEND → FRONTEND FORMAT
 */
async function getUsers() {
  const users = await userRepository.getUsers();

  return users.map((user) => {
    const obj = user.toObject ? user.toObject() : user;

    return {
      _id: obj._id,
      name: obj.fullName, // ✅ KEY FIX
      email: obj.email,
      role: obj.roleId?.name || "User",
      status: obj.isActive ? "Active" : "Inactive",
      lastLogin: obj.lastLoginAt,
      permission: obj.permission || "none",
    };
  });
}


/**
 * ================= GET USER BY ID =================
 */
async function getUserById(userId) {
  const user = await userRepository.getUserById(userId);

  if (!user) {
    throw new AppError('User not found', StatusCodes.NOT_FOUND);
  }

  const obj = user.toObject();

  return {
    _id: obj._id,
    name: obj.fullName,
    email: obj.email,
    role: obj.roleId?.name || "User",
    status: obj.isActive ? "Active" : "Inactive",
    lastLogin: obj.lastLoginAt,
    permission: obj.permission || "none",
  };
}


/**
 * ================= UPDATE USER =================
 * 🔥 THIS FIXES EDIT NOT WORKING
 */
async function updateUser(userId, payload) {
  // ✅ HANDLE FRONTEND "name"
  if (payload.name) {
    payload.fullName = payload.name;
    delete payload.name;
  }

  // ✅ HANDLE STATUS
  if (payload.status) {
    payload.isActive = payload.status === "Active";
    delete payload.status;
  }

  // ✅ HANDLE ROLE
  if (payload.roleId) {
    const role = await roleRepository.getRoleById(payload.roleId);

    if (!role || !role.isActive) {
      throw new AppError('Role not found or inactive', StatusCodes.BAD_REQUEST);
    }
  }

  // ✅ HANDLE PASSWORD
  if (payload.password) {
    payload.passwordHash = await hashPassword(payload.password);
    delete payload.password;
  }

  const updatedUser = await userRepository.updateUserById(
    userId,
    payload
  );

  if (!updatedUser) {
    throw new AppError('User not found', StatusCodes.NOT_FOUND);
  }

  const obj = updatedUser.toObject();

  return {
    _id: obj._id,
    name: obj.fullName,
    email: obj.email,
    role: obj.roleId?.name || "User",
    status: obj.isActive ? "Active" : "Inactive",
    lastLogin: obj.lastLoginAt,
    permission: obj.permission || "none",
  };
}


/**
 * ================= DELETE USER =================
 */
async function deleteUser(userId) {
  const deleted = await userRepository.deleteUserById(userId);

  if (!deleted) {
    throw new AppError("User not found", StatusCodes.NOT_FOUND);
  }

  return deleted;
}


export default {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
};