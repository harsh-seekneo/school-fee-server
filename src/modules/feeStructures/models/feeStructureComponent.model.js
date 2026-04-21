import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const feeStructureComponentSchema = new Schema(
  {
    feeStructureId: {
      type: Schema.Types.ObjectId,
      ref: 'FeeStructure',
      required: true,
      index: true
    },
    feeComponentId: {
      type: Schema.Types.ObjectId,
      ref: 'FeeComponent',
      required: true,
      index: true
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
      default: 0,
      index: true
    },
    isOptional: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

feeStructureComponentSchema.index(
  { feeStructureId: 1, feeComponentId: 1 },
  { unique: true }
);

feeStructureComponentSchema.index({ feeStructureId: 1, displayOrder: 1 });

const FeeStructureComponent = model('FeeStructureComponent', feeStructureComponentSchema);

export default FeeStructureComponent;