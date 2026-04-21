import Role from '../models/role.model.js';

async function createRole(payload) {
  return Role.create(payload);
}

async function getRoleById(roleId) {
  return Role.findById(roleId);
}

async function getRoleByName(name) {
  return Role.findOne({ name });
}

async function getRoles(filter = {}) {
  return Role.find(filter).sort({ createdAt: -1 });
}

async function updateRoleById(roleId, payload) {
  return Role.findByIdAndUpdate(roleId, payload, {
    new: true,
    runValidators: true
  });
}

export default {
  createRole,
  getRoleById,
  getRoleByName,
  getRoles,
  updateRoleById
};