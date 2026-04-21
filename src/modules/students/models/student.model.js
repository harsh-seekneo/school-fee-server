import mongoose from 'mongoose';
import {
  studentGenders,
  studentProfileStatuses
} from '../../../common/constants/enum.constants.js';

const { Schema, model } = mongoose;

const studentSchema = new Schema(
  {
    studentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    admissionNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    rollNumber: {
      type: String,
      trim: true,
      default: ''
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    gender: {
      type: String,
      enum: Object.values(studentGenders),
      default: studentGenders.OTHER
    },
    dateOfBirth: {
      type: Date,
      default: null
    },
    admissionDate: {
      type: Date,
      required: true
    },
    academicSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true,
      index: true
    },
    classId: {
      type: Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
      index: true
    },
    className: {
      type: String,
      required: true,
      trim: true
    },
    section: {
      type: String,
      required: true,
      trim: true
    },
    batchYear: {
      type: Number,
      default: null
    },
    transportRouteCode: {
      type: String,
      trim: true,
      default: ''
    },
    transportOpted: {
      type: Boolean,
      default: false,
      index: true
    },
    lastYearBalance: {
      type: Number,
      default: 0,
      min: 0
    },
    profileStatus: {
      type: String,
      enum: Object.values(studentProfileStatuses),
      default: studentProfileStatuses.ACTIVE,
      index: true
    },
    parentName: {
      type: String,
      trim: true,
      default: ''
    },
    motherName: {
      type: String,
      trim: true,
      default: ''
    },
    parentContact: {
      type: String,
      trim: true,
      default: ''
    },
    motherContact: {
      type: String,
      trim: true,
      default: ''
    },
    addressLine: {
      type: String,
      trim: true,
      default: ''
    },
    city: {
      type: String,
      trim: true,
      default: ''
    },
    state: {
      type: String,
      trim: true,
      default: ''
    },
    postalCode: {
      type: String,
      trim: true,
      default: ''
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

studentSchema.index({ studentId: 1 }, { unique: true });
studentSchema.index({ admissionNumber: 1 }, { unique: true });
studentSchema.index({ academicSessionId: 1, classId: 1, profileStatus: 1 });
studentSchema.index({ fullName: 1 });
studentSchema.index({ parentContact: 1 });
studentSchema.index({ transportOpted: 1, isActive: 1 });

const Student = model('Student', studentSchema);

export default Student;
