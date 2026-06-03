import mongoose from 'mongoose';
import {
  allocationTypes,
  paymentAllocationHeads
} from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const paymentAllocationSchema = new Schema(
  {
    paymentTransactionId: {
      type: Schema.Types.ObjectId,
      ref: 'PaymentTransaction',
      required: true,
      index: true
    },
    assignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'StudentFeeAssignment',
      required: true,
      index: true
    },
    assignmentComponentId: {
      type: Schema.Types.ObjectId,
      ref: 'StudentFeeAssignmentComponent',
      index: true
    },
    allocationHead: {
      type: String,
      enum: Object.values(paymentAllocationHeads),
      default: paymentAllocationHeads.COMPONENT,
      required: true,
      index: true
    },
    allocatedAmount: {
      type: Number,
      required: true,
      min: 0
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    allocationType: {
      type: String,
      enum: Object.values(allocationTypes),
      required: true,
      index: true
    },
    allocatedOn: {
      type: Date,
      default: Date.now,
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

paymentAllocationSchema.index({ paymentTransactionId: 1, assignmentComponentId: 1 });
paymentAllocationSchema.index({ assignmentId: 1, allocatedOn: -1 });

const PaymentAllocation = model('PaymentAllocation', paymentAllocationSchema);

export default PaymentAllocation;
