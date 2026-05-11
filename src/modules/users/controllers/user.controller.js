import { StatusCodes } from "http-status-codes";
import asyncHandler from "../../../common/utils/asyncHandler.js";
import { sendSuccess } from "../../../common/utils/apiResponse.js";

import bcrypt from "bcryptjs";

import userService from "../services/user.service.js";
import User from "../models/user.model.js";

// ======================================================
// CREATE USER
// ======================================================
const createUser = asyncHandler(async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      roleId,
      isActive,
      permission,
    } = req.body;

    // ==========================================
    // HASH PASSWORD
    // ==========================================
    const passwordHash = await bcrypt.hash(
      password,
      10
    );

    // ==========================================
    // CREATE USER
    // ==========================================
    const user = await User.create({
      fullName,
      email,
      passwordHash,
      roleId,
      isActive: isActive ?? true,
      permission: permission || "none",
    });

    // ==========================================
    // POPULATE ROLE
    // ==========================================
    const populatedUser =
      await User.findById(user._id)
        .populate("roleId", "name");

    return res.status(201).json({
      success: true,

      data: {
        id: populatedUser._id,
        fullName: populatedUser.fullName,
        email: populatedUser.email,
        role: populatedUser.roleId?.name || "",
        status: populatedUser.isActive
          ? "Active"
          : "Inactive",
        permission:
          populatedUser.permission,
        lastLogin:
          populatedUser.lastLogin,
      },
    });

  } catch (error) {

    // ==========================================
    // DUPLICATE EMAIL ERROR
    // ==========================================
    if (error.code === 11000) {

      return res.status(400).json({
        success: false,
        message: "Email already exists",
      });

    }

    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to create user",
    });
  }
});

// ======================================================
// GET USERS
// ======================================================
const getUsers = asyncHandler(
  async (req, res) => {

    const users = await User.find()

      .populate("roleId", "name")

      .sort({
        createdAt: -1,
      });

    return res.json(users);
  }
);

// ======================================================
// GET USER BY ID
// ======================================================
const getUserById = asyncHandler(
  async (req, res) => {

    const user =
      await userService.getUserById(
        req.params.userId
      );

    return sendSuccess(
      res,
      user,
      "User fetched successfully"
    );
  }
);

// ======================================================
// UPDATE USER
// ======================================================
const updateUser = asyncHandler(
  async (req, res) => {

    const {
      name,
      email,
      role,
      status,
      permission,
    } = req.body;

    // ==========================================
    // FIND USER
    // ==========================================
    const user = await User.findById(
      req.params.userId
    );

    if (!user) {

      return res.status(404).json({
        message: "User not found",
      });

    }

    // ==========================================
    // UPDATE FIELDS
    // ==========================================
    if (name !== undefined) {
      user.fullName = name;
    }

    if (email !== undefined) {
      user.email = email;
    }

    if (permission !== undefined) {
      user.permission = permission;
    }

    // ==========================================
    // STATUS
    // ==========================================
    if (status !== undefined) {

      user.isActive =
        status === "Active";

    }

    // ==========================================
    // SAVE
    // ==========================================
    await user.save();

    // ==========================================
    // POPULATE ROLE
    // ==========================================
    const updatedUser =
      await User.findById(user._id)
        .populate("roleId", "name");

    return res.json(updatedUser);
  }
);

// ======================================================
// DELETE USER
// ======================================================
const deleteUser = asyncHandler(
  async (req, res) => {

    await User.findByIdAndDelete(
      req.params.userId
    );

    return res.json({
      success: true,
      message: "User deleted",
    });
  }
);

// ======================================================
// EXPORTS
// ======================================================
export default {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
};

export {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
};