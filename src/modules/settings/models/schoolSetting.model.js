import mongoose from "mongoose";

const { Schema, model } = mongoose;

// ==========================
// 🔹 Access Schema (UPDATED)
// ==========================
const accessSchema = new Schema(
  {
    feeStructure: {
      type: String,
      enum: ["none", "view", "full"], // ✅ added "view"
      default: "none",
    },
    studentManagement: {
      type: String,
      enum: ["none", "view", "full"], // ✅ added "view"
      default: "none",
    },
    feeCollection: {
      type: String,
      enum: ["none", "view", "full"], // ✅ added "view"
      default: "none",
    },
    reports: {
      type: String,
      enum: ["none", "view", "full"], // ✅ already correct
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
      enum: ["ADMIN", "ACCOUNTS"],
      required: true,
    },
    access: {
      type: accessSchema,
      default: () => ({
        feeStructure: "none",
        studentManagement: "none",
        feeCollection: "none",
        reports: "none",
      }),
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

    // 🔥 Logo
    logoUrl: {
      type: String,
      trim: true,
      default: "",
    },

    // 📧 Contact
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

    // ⏱️ Session
    sessionTimeout: {
      type: Number,
      default: 30,
    },
    autoLogout: {
      type: Boolean,
      default: true,
    },

    // 🔐 Permissions (UNCHANGED STRUCTURE)
    permissions: {
      type: [permissionSchema],
      default: [
        {
          role: "ADMIN",
          access: {
            feeStructure: "full",
            studentManagement: "full",
            feeCollection: "full",
            reports: "full",
          },
        },
        {
          role: "ACCOUNTS",
          access: {
            feeStructure: "none",
            studentManagement: "none",
            feeCollection: "none",
            reports: "none",
          },
        },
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
// 🔥 VIRTUAL FIELD
// ==========================
schoolSettingSchema.virtual("logo").get(function () {
  return this.logoUrl;
});

schoolSettingSchema.virtual("logo").set(function (value) {
  this.logoUrl = value;
});

const SchoolSetting =
  mongoose.models.SchoolSetting ||
  mongoose.model("SchoolSetting", schoolSettingSchema);

export default SchoolSetting;