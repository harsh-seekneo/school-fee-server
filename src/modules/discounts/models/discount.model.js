import mongoose from 'mongoose';
import {
  discountTargetTypes,
  discountScopeTypes,
  discountTypes,
  discountStatuses
} from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const discountSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 50
    },
    academicSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true,
      index: true
    },
    targetType: {
      type: String,
      enum: Object.values(discountTargetTypes),
      required: true,
      index: true
    },
    classId: {
      type: Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
      index: true
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      default: null,
      index: true
    },
    scopeType: {
      type: String,
      enum: Object.values(discountScopeTypes),
      required: true,
      index: true
    },
    feeComponentId: {
      type: Schema.Types.ObjectId,
      ref: 'FeeComponent',
      default: null,
      index: true
    },
    discountType: {
      type: String,
      enum: Object.values(discountTypes),
      required: true,
      index: true
    },
    value: {
      type: Number,
      required: true,
      min: 0
    },
    maxDiscountAmount: {
      type: Number,
      default: null,
      min: 0
    },
    priority: {
      type: Number,
      default: 1,
      min: 1,
      index: true
    },
    startDate: {
      type: Date,
      required: true,
      index: true
    },
    endDate: {
      type: Date,
      required: true,
      index: true
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    status: {
      type: String,
      enum: Object.values(discountStatuses),
      default: discountStatuses.ACTIVE,
      index: true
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

discountSchema.index({ code: 1 }, { unique: true });
discountSchema.index({ academicSessionId: 1, targetType: 1, status: 1, isActive: 1 });
discountSchema.index({ classId: 1, priority: 1 });
discountSchema.index({ studentId: 1, priority: 1 });
discountSchema.index({ feeComponentId: 1, scopeType: 1 });

const Discount = model('Discount', discountSchema);

export default Discount;