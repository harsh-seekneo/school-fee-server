import { StatusCodes } from 'http-status-codes';
import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import roleService from '../services/role.service.js';

const createRole = asyncHandler(async (req, res) => {
  const role = await roleService.createRole(req.body);
  return sendSuccess(res, role, 'Role created successfully', StatusCodes.CREATED);
});

const getRoles = asyncHandler(async (req, res) => {
  const roles = await roleService.getRoles();
  return sendSuccess(res, roles, 'Roles fetched successfully');
});

const getRoleById = asyncHandler(async (req, res) => {
  const role = await roleService.getRoleById(req.params.roleId);
  return sendSuccess(res, role, 'Role fetched successfully');
});

const updateRole = asyncHandler(async (req, res) => {
  const role = await roleService.updateRole(req.params.roleId, req.body);
  return sendSuccess(res, role, 'Role updated successfully');
});

export default {
  createRole,
  getRoles,
  getRoleById,
  updateRole
};