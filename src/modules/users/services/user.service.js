import { StatusCodes } from 'http-status-codes';
import AppError from '../../../common/errors/app.error.js';
import { hashPassword } from '../../../common/utils/password.js';

import userRepository from '../repositories/user.repository.js';
import roleRepository from '../../roles/repositories/role.repository.js';

/**
 * CREATE USER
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
    password: passwordHash, // ✅ FIXED (store correct field)
    roleId: payload.roleId,
    phone: payload.phone || '',
    isActive: typeof payload.isActive === 'boolean' ? payload.isActive : true
  });
}


/**
 * GET ALL USERS (IMPORTANT FIX FOR YOUR UI)
 */
async function getUsers() {
  const users = await userRepository.getUsers();

  // optional: hide password before sending to frontend
  return users.map(user => {
    const obj = user.toObject ? user.toObject() : user;
    delete obj.password;
    return obj;
  });
}

/**
 * GET USER BY ID
 */
async function getUserById(userId) {
  const user = await userRepository.getUserById(userId);

  if (!user) {
    throw new AppError('User not found', StatusCodes.NOT_FOUND);
  }

  const obj = user.toObject ? user.toObject() : user;
  delete obj.password;

  return obj;
}

/**
 * UPDATE USER
 */
async function updateUser(userId, payload) {
  if (payload.roleId) {
    const role = await roleRepository.getRoleById(payload.roleId);

    if (!role || !role.isActive) {
      throw new AppError('Role not found or inactive', StatusCodes.BAD_REQUEST);
    }
  }

  const updatedUser = await userRepository.updateUserById(userId, payload);

  if (!updatedUser) {
    throw new AppError('User not found', StatusCodes.NOT_FOUND);
  }

  const obj = updatedUser.toObject ? updatedUser.toObject() : updatedUser;
  delete obj.password;

  return obj;
}


export default {
  createUser,
  getUsers,
  getUserById,
  updateUser
};