import User from '../models/user.model.js';

/* =========================
   CREATE USER
========================= */
async function createUser(payload) {
  return User.create(payload);
}

/* =========================
   GET USER BY ID
   (FIXED: includes lastLoginAt explicitly)
========================= */
async function getUserById(userId) {
  return User.findById(userId)
    .populate('roleId')
    .select(
      'fullName email phone isActive roleId lastLoginAt createdAt updatedAt'
    );
}

/* =========================
   GET USER BY EMAIL
   (FIXED: ensures password + lastLoginAt available when needed)
========================= */
async function getUserByEmail(email, includePasswordHash = false) {
  let query = User.findOne({ email }).populate('roleId');

  if (includePasswordHash) {
    query = query.select(
      '+passwordHash fullName email phone isActive roleId lastLoginAt'
    );
  } else {
    query = query.select(
      'fullName email phone isActive roleId lastLoginAt createdAt updatedAt'
    );
  }

  return query;
}

/* =========================
    GET ALL USERS
    (FIXED: includes lastLoginAt for table display)
========================= */
async function getUsers(filter = {}) {
  return User.find(filter)
    .populate('roleId')
    .select(
      'fullName email phone isActive roleId lastLoginAt createdAt updatedAt'
    )
    .sort({ createdAt: -1 });
}

/* =========================
    UPDATE USER BY ID
========================= */
async function updateUserById(userId, payload) {
  return User.findByIdAndUpdate(userId, payload, {
    new: true,
    runValidators: true
  }).populate('roleId');
}

/* =========================
    EXPORT
========================= */
export default {
  createUser,
  getUserById,
  getUserByEmail,
  getUsers,
  updateUserById
};