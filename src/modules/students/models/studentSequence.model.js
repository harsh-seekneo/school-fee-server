import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const studentSequenceSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

studentSequenceSchema.index({ key: 1 }, { unique: true });

const StudentSequence = model('StudentSequence', studentSequenceSchema);

export default StudentSequence;
