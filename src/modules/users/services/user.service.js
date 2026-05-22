// src/modules/users/services/user.service.js
import bcrypt from 'bcryptjs';
import { StatusCodes } from 'http-status-codes';
import mongoose from 'mongoose';
import AppError from '../../../common/errors/app.error.js';
import userRepository from '../repositories/user.repository.js';
import User from '../models/user.model.js';
import { archiveTrashRecord } from '../../trash/services/trash.service.js';

// ✅ GET ALL USERS (with optional search + role filter)
async function getUsers({ search, role } = {}) {
  let users = await userRepository.getAllUsers();

  // 🔍 search by name or email (in-memory filter — good enough for small datasets)
  if (search?.trim()) {
    const q = search.trim().toLowerCase();
    users = users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }

  // 🔍 filter by role name
  if (role?.trim()) {
    users = users.filter(
      (u) => u.roleId?.name?.toLowerCase() === role.trim().toLowerCase()
    );
  }

  return users;
}

// ✅ GET USER BY ID
async function getUserById(userId) {
  return userRepository.getUserById(userId);
}

// ✅ CREATE USER
async function createUser(payload) {
  const { fullName, email, password, roleId, isActive = true } = payload;

  // Check duplicate email
  const existing = await userRepository.getUserByEmail(email);
  if (existing) {
    throw new AppError('Email already in use', StatusCodes.CONFLICT);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  return userRepository.createUser({
    fullName,
    email,
    passwordHash,
    roleId,
    isActive
  });
}

// ✅ UPDATE USER
async function updateUser(userId, payload) {
  const { fullName, email, password, roleId, isActive } = payload;

  const updateData = {};
  if (fullName !== undefined) updateData.fullName = fullName;
  if (email !== undefined) updateData.email = email;
  if (roleId !== undefined) updateData.roleId = roleId;
  if (isActive !== undefined) updateData.isActive = isActive;

  // 🔐 Hash new password if provided
  if (password?.trim()) {
    updateData.passwordHash = await bcrypt.hash(password, 12);
  }

  return userRepository.updateUserById(userId, updateData);
}

// ✅ DELETE USER
async function deleteUser(userId, authUser, deletionRemark) {
  const existingUser = await userRepository.getUserById(userId);

  if (!existingUser) {
    return null;
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      await archiveTrashRecord(
        {
          entityType: 'USER',
          entity: existingUser,
          displayName: existingUser.fullName,
          deletedBy: authUser?.userId ?? null,
          deletionRemark,
          relatedSnapshots: {
            role: existingUser.roleId ?? null
          }
        },
        { session }
      );

      await User.findByIdAndDelete(userId, { session });
    });
  } finally {
    await session.endSession();
  }

  return existingUser;
}

export default {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser
};
