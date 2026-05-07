import { StatusCodes } from "http-status-codes";
import asyncHandler from "../../../common/utils/asyncHandler.js";
import { sendSuccess } from "../../../common/utils/apiResponse.js";
import bcrypt from "bcryptjs";

import userService from "../services/user.service.js";
import User from "../models/user.model.js";

// ================= CREATE USER =================
const createUser = asyncHandler(async (req, res) => {
  const { fullName, email, password, roleId, isActive } = req.body;

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.create({
    fullName,
    email,
    passwordHash,
    roleId,
    isActive: isActive ?? true,
  });

  const populatedUser = await User.findById(user._id).populate("roleId", "name");

  return res.status(201).json({
    success: true,
    data: {
      id: populatedUser._id,
      name: populatedUser.fullName,
      email: populatedUser.email,
      role: populatedUser.role,
      status: populatedUser.status,
      lastLogin: populatedUser.lastLogin,
    },
  });
});

// ================= GET USERS =================
const getUsers = asyncHandler(async (req, res) => {
const users = await User.find()
.populate("roleId", "name")
.sort({ createdAt: -1 });

const formattedUsers = users.map((u) => ({
id: u._id,
name: u.fullName,
email: u.email,
role: u.role,
status: u.status,
lastLogin: u.lastLogin,
}));

return sendSuccess(
res,
formattedUsers,
"Users fetched successfully"
);
});

// ================= GET USER BY ID =================
const getUserById = asyncHandler(async (req, res) => {
const user = await userService.getUserById(req.params.userId);

return sendSuccess(
res,
user,
"User fetched successfully"
);
});

// ================= UPDATE USER =================
export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;

    const updatedUser = await User.findByIdAndUpdate(
      id,
      req.body,
      { new: true }
    );

    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json(updatedUser);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ================= DELETE USER =================

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findByIdAndDelete(id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ message: "User deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
// ================= EXPORT =================
export default {
createUser,
getUsers,
getUserById,
updateUser,
deleteUser
};
