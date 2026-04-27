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

    // ⏱️ Session Settings
    sessionTimeout: {
      type: Number, // in minutes
      default: 30
    },
    autoLogout: {
      type: Boolean,
      default: true
    },

    // 🔐 Roles & Permissions (NEW)
    permissions: [
      {
        role: {
          type: String,
          enum: ['ADMIN', 'ACCOUNTS'],
          required: true
        },
        access: {
          feeStructure: {
            type: String,
            enum: ['none', 'full'],
            default: 'none'
          },
          studentManagement: {
            type: String,
            enum: ['none', 'full'],
            default: 'none'
          },
          feeCollection: {
            type: String,
            enum: ['none', 'full'],
            default: 'none'
          },
          reports: {
            type: String,
            enum: ['none', 'view', 'full'], // 👈 supports "View Only"
            default: 'none'
          }
        }
      }
    ]
  },
  {
    timestamps: true,
    versionKey: false
  }
);

const SchoolSetting = model('SchoolSetting', schoolSettingSchema);

export default SchoolSetting;