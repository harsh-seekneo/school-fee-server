import mongoose from 'mongoose';
import { roleNames } from '../../../common/constants/role.constants.js';

const roleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      enum: Object.values(roleNames),
      required: true,
      unique: true,
      trim: true
    },
    permissions: {
      type: [String],
      default: []
    },
    isActive: {
      type: Boolean,
      default: true
    },
    permissions: {
    feeStructure: Boolean,
    studentManagement: Boolean,
    feeCollection: Boolean,
    reports: {
    type: String, // "none" | "view" | "full"
    }
  }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

roleSchema.index({ name: 1 }, { unique: true });
roleSchema.index({ isActive: 1 });

const Role= mongoose.model('Role', roleSchema);

export default Role;