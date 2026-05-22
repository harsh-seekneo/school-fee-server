import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const trashRecordSchema = new Schema(
  {
    entityType: {
      type: String,
      required: true,
      index: true,
      trim: true,
      uppercase: true
    },
    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true
    },
    displayName: {
      type: String,
      trim: true,
      default: ''
    },
    academicSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicSession',
      default: null,
      index: true
    },
    classId: {
      type: Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
      index: true
    },
    className: {
      type: String,
      trim: true,
      default: ''
    },
    section: {
      type: String,
      trim: true,
      default: ''
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    deletionRemark: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    deletedAt: {
      type: Date,
      default: Date.now,
      index: true
    },
    restoredBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    restoredAt: {
      type: Date,
      default: null,
      index: true
    },
    snapshot: {
      type: Schema.Types.Mixed,
      required: true
    },
    relatedSnapshots: {
      type: Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

trashRecordSchema.index({ entityType: 1, deletedAt: -1 });
trashRecordSchema.index({ academicSessionId: 1, classId: 1, deletedAt: -1 });

const TrashRecord = model('TrashRecord', trashRecordSchema);

export default TrashRecord;
