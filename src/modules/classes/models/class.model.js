import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const classSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    section: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20
    },
    displayOrder: {
      type: Number,
      default: 0,
      index: true
    },
    academicSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true,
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

classSchema.index({ academicSessionId: 1, name: 1, section: 1 }, { unique: true });
classSchema.index({ academicSessionId: 1, isActive: 1, displayOrder: 1 });

const ClassModel = model('Class', classSchema);

export default ClassModel;