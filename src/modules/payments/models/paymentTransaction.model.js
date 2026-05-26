import mongoose from 'mongoose';
import {
  paymentModes,
  paymentStatuses
} from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const paymentTransactionSchema = new Schema(
  {
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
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
    classId: {
      type: Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
      index: true
    },
    paymentDate: {
      type: Date,
      required: true,
      index: true
    },
    paymentMode: {
      type: String,
      enum: Object.values(paymentModes),
      required: true,
      index: true
    },
    transactionId: {
      type: String,
      trim: true,
      default: ''
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: ''
    },
    amountReceived: {
      type: Number,
      required: true,
      min: 0
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    discountType: {
      type: String,
      enum: ['FLAT', 'PERCENTAGE', 'NONE'],
      default: 'NONE'
    },
    discountValue: {
      type: Number,
      default: 0,
      min: 0
    },
    amountAllocated: {
      type: Number,
      default: 0,
      min: 0
    },
    amountUnallocated: {
      type: Number,
      default: 0,
      min: 0
    },
    receiptSummary: {
      totalFee: { type: Number, default: 0, min: 0 },
      lastYearBalance: { type: Number, default: 0, min: 0 },
      totalDiscount: { type: Number, default: 0, min: 0 },
      netFee: { type: Number, default: 0, min: 0 },
      remainingBeforePayment: { type: Number, default: 0, min: 0 },
      amountReceived: { type: Number, default: 0, min: 0 },
      discountApplied: { type: Number, default: 0, min: 0 },
      amountSettled: { type: Number, default: 0, min: 0 },
      remainingAfterPayment: { type: Number, default: 0, min: 0 }
    },
    paymentStatus: {
      type: String,
      enum: Object.values(paymentStatuses),
      required: true,
      index: true
    },
    collectedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    reversedAt: {
      type: Date,
      default: null
    },
    reversedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reversalReason: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

paymentTransactionSchema.index({ receiptNumber: 1 }, { unique: true });
paymentTransactionSchema.index({ studentId: 1, paymentDate: -1 });
paymentTransactionSchema.index({ academicSessionId: 1, classId: 1, paymentDate: -1 });
paymentTransactionSchema.index({ paymentStatus: 1, paymentDate: -1 });

const PaymentTransaction = model('PaymentTransaction', paymentTransactionSchema);

export default PaymentTransaction;
