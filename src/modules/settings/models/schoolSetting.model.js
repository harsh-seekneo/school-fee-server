import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const schoolSettingSchema = new Schema(
  {
    // 🏫 General Settings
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

    // 💰 System Config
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
    },

    // ⏱️ Session Settings (NEW — from your UI)
    sessionTimeout: {
      type: Number, // in minutes
      default: 30
    },
    autoLogout: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

const SchoolSetting = model('SchoolSetting', schoolSettingSchema);

export default SchoolSetting;