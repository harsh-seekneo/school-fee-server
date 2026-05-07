import User from '../models/user.model.js';

/* =========================
   GET USER BY EMAIL
========================= */
export async function getUserByEmail(email, includePassword = false) {
  let query = User.findOne({ email }).populate('roleId');

  if (includePassword) {
    query = query.select('+passwordHash');
  }

  return await query;
}

/* =========================
   GET USER BY ID
========================= */
export async function getUserById(userId) {
  return User.findById(userId).populate('roleId');
}

/* =========================
   UPDATE USER BY ID
========================= */
export async function updateUserById(userId, updateData) {
  return User.findByIdAndUpdate(userId, updateData, {
    new: true,
  });
}

/* =========================
   GET ALL USERS
========================= */
export async function getUsers() {
  return User.find()
    .populate('roleId')
    .sort({ createdAt: -1 });
}

/* =========================
   CREATE USER
========================= */
export async function createUser(data) {
  return User.create(data);
}

/* =========================
   DELETE USER BY ID
========================= */
export async function deleteUserById(userId) {
  return User.findByIdAndDelete(userId);
}

/* =========================
   EXPORTS (FIXED)
========================= */
export default {
  getUserByEmail,
  getUserById,
  updateUserById,
  getUsers,
  createUser,
  deleteUserById, // ✅ FIXED NAME
};