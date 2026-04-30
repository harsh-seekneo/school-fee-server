import mongoose from 'mongoose';
import {
  studentFeeAssignmentSources,
  assignmentStatuses
} from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const studentFeeAssignmentSchema = new Schema(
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
    classId: {
      type: Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
      index: true
    },
    feeStructureId: {
      type: Schema.Types.ObjectId,
      ref: 'FeeStructure',
      required: true,
      index: true
    },
    additionalFeeStructureIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'FeeStructure' }],
    assignmentSource: {
      type: String,
      enum: Object.values(studentFeeAssignmentSources),
      required: true,
      index: true
    },
    assignedOn: {
      type: Date,
      default: Date.now,
      index: true
    },
    dueDate: {
      type: Date,
      default: null,
      index: true
    },
    lastYearBalance: {
      type: Number,
      default: 0,
      min: 0
    },
    grossAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0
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
      min: 0,
      default: 0
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0
    },
    amountDue: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },
    paymentProgressPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    status: {
      type: String,
      enum: Object.values(assignmentStatuses),
      default: assignmentStatuses.PENDING,
      index: true
    },
    lastPaymentDate: {
      type: Date,
      default: null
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

studentFeeAssignmentSchema.index(
  { academicSessionId: 1, studentId: 1, feeStructureId: 1 },
  { unique: true }
);

studentFeeAssignmentSchema.index({ academicSessionId: 1, classId: 1, status: 1 });
studentFeeAssignmentSchema.index({ studentId: 1, status: 1, dueDate: 1 });
studentFeeAssignmentSchema.index({ feeStructureId: 1, assignmentSource: 1 });

const StudentFeeAssignment = model('StudentFeeAssignment', studentFeeAssignmentSchema);

export default StudentFeeAssignment;