import User from '../models/user.model.js';

async function createUser(payload) {
  return User.create(payload);
}

async function getUserById(userId) {
  return User.findById(userId).populate('roleId');
}

async function getUserByEmail(email, includePasswordHash = false) {
  const query = User.findOne({ email }).populate('roleId');

  if (includePasswordHash) {
    query.select('+passwordHash');
  }

  return query;
}

async function getUsers(filter = {}) {
  return User.find(filter)
    .populate('roleId')
    .sort({ createdAt: -1 });
}

async function updateUserById(userId, payload) {
  return User.findByIdAndUpdate(userId, payload, {
    new: true,
    runValidators: true
  }).populate('roleId');
}

export default {
  createUser,
  getUserById,
  getUserByEmail,
  getUsers,
  updateUserById
};