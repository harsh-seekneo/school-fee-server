import mongoose from 'mongoose';
import {
  feeStructureApplicabilityTypes,
  feeStructureFrequencies,
  feeStructureStatuses
} from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const feeStructureSchema = new Schema(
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
      unique: true, // ✅ keep this (auto index)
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
    applicabilityType: {
      type: String,
      enum: Object.values(feeStructureApplicabilityTypes),
      required: true,
      index: true
    },
    classId: {
      type: Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
      index: true
    },
    studentIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Student',
      default: null,
      index: true
    },
    studentSelection: {
      mode: {
        type: String,
        enum: ['IDS', 'FILTER'],
        default: null
      },
      filters: {
        search: { type: String, default: '' },
        classId: { type: String, default: '' },
        transport: { type: String, default: '' },
        gender: { type: String, default: '' },
        batch: { type: String, default: '' },
        admissionYear: { type: String, default: '' }
      },
      excludedStudentIds: {
        type: [Schema.Types.ObjectId],
        ref: 'Student',
        default: []
      },
      selectedCount: {
        type: Number,
        default: 0
      }
    },
    frequency: {
      type: String,
      enum: Object.values(feeStructureFrequencies),
      required: true,
      index: true
    },
    
    dueDate: {
      type: Date,
      default: null
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },
    status: {
      type: String,
      enum: Object.values(feeStructureStatuses),
      default: feeStructureStatuses.DRAFT,
      index: true
    },
    notes: {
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

// ❌ REMOVED duplicate:
// feeStructureSchema.index({ code: 1 }, { unique: true });

// ✅ KEEP OTHER INDEXES (these are composite / useful)
feeStructureSchema.index({ academicSessionId: 1, applicabilityType: 1, status: 1 });
feeStructureSchema.index({ classId: 1, status: 1 });
feeStructureSchema.index({ studentIds: 1, status: 1 });

const FeeStructure = model('FeeStructure', feeStructureSchema);

export default FeeStructure;
