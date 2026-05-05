import mongoose from 'mongoose';
import { academicSessionStatuses } from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const academicSessionSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    code: {
      type: String,
      // required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 30
    },
    startDate: {
      type: Date,
      // required: true
    },
    endDate: {
      type: Date,
      // required: true
    },
    isCurrent: {
      type: Boolean,
      default: false,
      index: true
    },
    status: {
      type: String,
      enum: Object.values(academicSessionStatuses),
      required: true,
      default: academicSessionStatuses.PLANNED,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

academicSessionSchema.index({ code: 1 }, { unique: true });
academicSessionSchema.index({ status: 1, isCurrent: 1 });
academicSessionSchema.index({ startDate: 1, endDate: 1 });

const AcademicSession = model('AcademicSession', academicSessionSchema);

export default AcademicSession;