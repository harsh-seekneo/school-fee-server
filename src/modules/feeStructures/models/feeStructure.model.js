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
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      default: null,
      index: true
    },
    frequency: {
      type: String,
      enum: Object.values(feeStructureFrequencies),
      required: true,
      index: true
    },
    installmentAllowed: {
      type: Boolean,
      default: false
    },
    installmentCount: {
      type: Number,
      default: 1,
      min: 1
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
    sections: [
      {
        _id: {
          type: Schema.Types.ObjectId,
          default: () => new mongoose.Types.ObjectId()
        },
        name: {
          type: String,
          required: true,
          trim: true,
          maxlength: 100
        },
        displayOrder: {
          type: Number,
          default: 0
        },
        components: [
          {
            _id: {
              type: Schema.Types.ObjectId,
              default: () => new mongoose.Types.ObjectId()
            },
            feeComponentId: {
              type: Schema.Types.ObjectId,
              ref: 'FeeComponent',
              required: true
            },
            componentName: {
              type: String,
              required: true,
              trim: true,
              maxlength: 120
            },
            amount: {
              type: Number,
              required: true,
              min: 0
            },
            displayOrder: {
              type: Number,
              default: 0
            },
            isOptional: {
              type: Boolean,
              default: false
            }
          }
        ]
      }
    ],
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
feeStructureSchema.index({ studentId: 1, status: 1 });

const FeeStructure = model('FeeStructure', feeStructureSchema);

export default FeeStructure;