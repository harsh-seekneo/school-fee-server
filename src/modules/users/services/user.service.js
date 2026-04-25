import { StatusCodes } from 'http-status-codes';
import AppError from '../../../common/errors/app.error.js';
import { hashPassword } from '../../../common/utils/password.js';
import userRepository from '../repositories/user.repository.js';
import roleRepository from '../../roles/repositories/role.repository.js';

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
    isActive: typeof payload.isActive === 'boolean' ? payload.isActive : true
  });
}

async function getUsers() {
  // We keep the call to the repository to maintain your clean architecture
  return userRepository.getUsers(); 
}

async function getUserById(userId) {
  const user = await userRepository.getUserById(userId);

  if (!user) {
    throw new AppError('User not found', StatusCodes.NOT_FOUND);
  }

  return user;
}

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

  return updatedUser;
}

export default {
  createUser,
  getUsers,
  getUserById,
  updateUser
};