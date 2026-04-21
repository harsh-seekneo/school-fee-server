import mongoose from 'mongoose';
import { assignmentComponentStatuses } from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const studentFeeAssignmentComponentSchema = new Schema(
  {
    assignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'StudentFeeAssignment',
      required: true,
      index: true
    },
    feeComponentId: {
      type: Schema.Types.ObjectId,
      ref: 'FeeComponent',
      required: true,
      index: true
    },
    componentName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    baseAmount: {
      type: Number,
      required: true,
      min: 0
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    fineAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    netAmount: {
      type: Number,
      required: true,
      min: 0
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0
    },
    amountDue: {
      type: Number,
      required: true,
      min: 0
    },
    status: {
      type: String,
      enum: Object.values(assignmentComponentStatuses),
      default: assignmentComponentStatuses.PENDING,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

studentFeeAssignmentComponentSchema.index(
  { assignmentId: 1, feeComponentId: 1 },
  { unique: true }
);

studentFeeAssignmentComponentSchema.index({ assignmentId: 1, status: 1 });

const StudentFeeAssignmentComponent = model(
  'StudentFeeAssignmentComponent',
  studentFeeAssignmentComponentSchema
);

export default StudentFeeAssignmentComponent;