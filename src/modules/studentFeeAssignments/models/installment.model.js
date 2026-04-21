import mongoose from 'mongoose';
import { installmentStatuses } from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const installmentSchema = new Schema(
  {
    assignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'StudentFeeAssignment',
      required: true,
      index: true
    },
    installmentNo: {
      type: Number,
      required: true,
      min: 1
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    dueDate: {
      type: Date,
      required: true,
      index: true
    },
    amount: {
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
      enum: Object.values(installmentStatuses),
      default: installmentStatuses.PENDING,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

installmentSchema.index({ assignmentId: 1, installmentNo: 1 }, { unique: true });
installmentSchema.index({ assignmentId: 1, dueDate: 1 });

const Installment = model('Installment', installmentSchema);

export default Installment;