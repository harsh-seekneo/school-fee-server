import mongoose from 'mongoose';
import { discountAppliedScopes } from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const studentDiscountApplicationSchema = new Schema(
  {
    academicSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true,
      index: true
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true
    },
    assignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'StudentFeeAssignment',
      required: true,
      index: true
    },
    discountId: {
      type: Schema.Types.ObjectId,
      ref: 'Discount',
      required: true,
      index: true
    },
    feeComponentId: {
      type: Schema.Types.ObjectId,
      ref: 'FeeComponent',
      default: null,
      index: true
    },
    appliedScope: {
      type: String,
      enum: Object.values(discountAppliedScopes),
      required: true,
      index: true
    },
    discountAmount: {
      type: Number,
      required: true,
      min: 0
    },
    appliedOn: {
      type: Date,
      default: Date.now,
      index: true
    },
    remarks: {
      type: String,
      trim: true,
      default: ''
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

studentDiscountApplicationSchema.index(
  { assignmentId: 1, discountId: 1, feeComponentId: 1 },
  { unique: true }
);

studentDiscountApplicationSchema.index({ studentId: 1, assignmentId: 1 });
studentDiscountApplicationSchema.index({ discountId: 1, appliedOn: 1 });

const StudentDiscountApplication = model(
  'StudentDiscountApplication',
  studentDiscountApplicationSchema
);

export default StudentDiscountApplication;