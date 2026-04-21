import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const schoolSettingSchema = new Schema(
  {
    schoolName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    schoolCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 50
    },
    logoUrl: {
      type: String,
      trim: true,
      default: ''
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: ''
    },
    contactPhone: {
      type: String,
      trim: true,
      default: ''
    },
    address: {
      type: String,
      trim: true,
      default: ''
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'INR',
      maxlength: 10
    },
    timezone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata'
    },
    receiptPrefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'RCPT'
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

const SchoolSetting = model('SchoolSetting', schoolSettingSchema);

export default SchoolSetting;