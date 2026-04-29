import mongoose from "mongoose";

const { Schema, model } = mongoose;

// ==========================
// 🔹 Access Schema
// ==========================
const accessSchema = new Schema(
  {
    feeStructure: {
      type: String,
      enum: ["none", "full"],
      default: "none",
    },
    studentManagement: {
      type: String,
      enum: ["none", "view", "full"],
      default: "none",
    },
    feeCollection: {
      type: String,
      enum: ["none", "full"],
      default: "none",
    },
    reports: {
      type: String,
      enum: ["none", "view", "full"],
      default: "none",
    },
  },
  { _id: false }
);

// ==========================
// 🔹 Permission Schema
// ==========================
const permissionSchema = new Schema(
  {
    role: {
      type: String,
      enum: ['ADMIN', 'ACCOUNTANT', 'STAFF'],
      required: true,
    },
    access: {
      type: accessSchema,
      default: () => ({}),
    },
  },
  { _id: false }
);

// ==========================
// 🏫 MAIN SETTINGS SCHEMA
// ==========================
const schoolSettingSchema = new Schema(
  {
    // 🏫 General Settings
    schoolName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    schoolCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 50,
    },

    // 🔥 IMPORTANT: keep DB field
    logoUrl: {
      type: String,
      trim: true,
      default: "",
    },

    // 👇 Frontend-friendly alias
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    contactPhone: {
      type: String,
      trim: true,
      default: "",
    },
    address: {
      type: String,
      trim: true,
      default: "",
    },

    // 💰 System Config
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "INR",
      maxlength: 10,
    },
    timezone: {
      type: String,
      trim: true,
      default: "Asia/Kolkata",
    },
    receiptPrefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: "RCPT",
    },

    // ⏱️ Session Settings
    sessionTimeout: {
      type: Number,
      default: 30,
    },
    autoLogout: {
      type: Boolean,
      default: true,
    },

    // 🔐 Permissions
    permissions: {
      type: [permissionSchema],
      default: [
        { role: "ADMIN", access: {} },
        { role: "ACCOUNTANT", access: {} },
        { role: "STAFF", access: {} },
      ],
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ==========================
// 🔥 VIRTUAL FIELD (KEY FIX)
// ==========================

// 👉 frontend uses "logo"
schoolSettingSchema.virtual("logo").get(function () {
  return this.logoUrl;
});

schoolSettingSchema.virtual("logo").set(function (value) {
  this.logoUrl = value;
});

const SchoolSetting = model("SchoolSetting", schoolSettingSchema);

export default SchoolSetting;
