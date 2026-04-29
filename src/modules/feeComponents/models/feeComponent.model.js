import mongoose from 'mongoose';
import {
  feeComponentCategories,
  recurrenceTypes
} from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const feeComponentSchema = new Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 40
    },
    defaultAmount: {
      type: Number,
      required: true,
      min: 0
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    category: {
      type: String,
      enum: Object.values(feeComponentCategories),
      index: true
    },
    recurrenceType: {
      type: String,
      enum: Object.values(recurrenceTypes),
      index: true
    },
    isOptional: {
      type: Boolean,
      default: false,
      index: true
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

feeComponentSchema.index({ code: 1 }, { unique: true });
feeComponentSchema.index({ recurrenceType: 1, isActive: 1 });
feeComponentSchema.index({ name: 1 });

const FeeComponent = model('FeeComponent', feeComponentSchema);

export default FeeComponent;