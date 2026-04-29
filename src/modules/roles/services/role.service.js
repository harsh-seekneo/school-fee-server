import { StatusCodes } from 'http-status-codes';
import AppError from '../../../common/errors/app.error.js';
import roleRepository from '../repositories/role.repository.js';
import { normalizePermission } from '../../../common/constants/permission.constants.js';

function normalizeRolePayload(payload) {
  if (!Array.isArray(payload.permissions)) {
    return payload;
  }

  return {
    ...payload,
    permissions: payload.permissions.map(normalizePermission)
  };
}

async function createRole(payload) {
  const existingRole = await roleRepository.getRoleByName(payload.name);

  if (existingRole) {
    throw new AppError('Role already exists', StatusCodes.CONFLICT);
  }

  return roleRepository.createRole(normalizeRolePayload(payload));
}

async function getRoles() {
  return roleRepository.getRoles();
}

async function getRoleById(roleId) {
  const role = await roleRepository.getRoleById(roleId);

  if (!role) {
    throw new AppError('Role not found', StatusCodes.NOT_FOUND);
  }

  return role;
}

async function updateRole(roleId, payload) {
  const updatedRole = await roleRepository.updateRoleById(roleId, normalizeRolePayload(payload));

  if (!updatedRole) {
    throw new AppError('Role not found', StatusCodes.NOT_FOUND);
  }

  return updatedRole;
}

export default {
  createRole,
  getRoles,
  getRoleById,
  updateRole
};
