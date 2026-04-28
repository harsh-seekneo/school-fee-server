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

    sections: [
      {
        name: {
          type: String,
          required: true,
          trim: true,
          maxlength: 20
        },
        displayOrder: {
          type: Number,
          default: 0
        },
        isActive: {
          type: Boolean,
          default: true
        }
      }
    ],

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

// unique class per session
classSchema.index(
  { academicSessionId: 1, name: 1 },
  { unique: true }
);

const ClassModel = model('Class', classSchema);

export default ClassModel;