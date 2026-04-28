import User from '../models/user.model.js';

/* =========================
   GET USER BY EMAIL
========================= */
export async function getUserByEmail(email, includePassword = false) {
  let query = User.findOne({ email }).populate('roleId');

  // ✅ include password only when needed (login)
  if (includePassword) {
    query = query.select('+passwordHash');
  }

  const user = await query;

  return user; // ✅ DO NOT use .lean()
}

/* =========================
   GET USER BY ID
========================= */
export async function getUserById(userId) {
  return User.findById(userId).populate('roleId'); // ✅ no .lean()
}

/* =========================
   UPDATE USER BY ID
========================= */
export async function updateUserById(userId, updateData) {
  return User.findByIdAndUpdate(userId, updateData, {
    new: true
  });
}

/* =========================
   GET ALL USERS
========================= */
export async function getAllUsers() {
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
   DELETE USER
========================= */
export async function deleteUser(userId) {
  return User.findByIdAndDelete(userId);
}

export default {
  getUserByEmail,
  getUserById,
  updateUserById,
  getAllUsers,
  createUser,
  deleteUser
};