import mongoose from "mongoose";

const { Schema } = mongoose;

// ==========================
// 🔹 Access Schema
// ==========================
const accessSchema = new Schema(
  {
    feeStructure: {
      type: String,
      enum: ["none", "view", "full"],
      default: "none",
    },
    studentManagement: {
      type: String,
      enum: ["none", "view", "full"],
      default: "none",
    },
    feeCollection: {
      type: String,
      enum: ["none", "view", "full"],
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
      enum: ["ADMIN", "ACCOUNTS"],
      required: true,
    },
    access: {
      type: accessSchema,
      default: {
        feeStructure: "none",
        studentManagement: "none",
        feeCollection: "none",
        reports: "none",
      },
    },
  },
  { _id: false }
);

// ==========================
// 🏫 MAIN SETTINGS SCHEMA
// ==========================
const schoolSettingSchema = new Schema(
  {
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

    logoUrl: {
      type: String,
      trim: true,
      default: "",
    },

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

    sessionTimeout: {
      type: Number,
      default: 30,
      min: 1,
    },

    autoLogout: {
      type: Boolean,
      default: true,
    },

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

// ==========================
// 🚀 MODEL EXPORT
// ==========================
const SchoolSetting =
  mongoose.models.SchoolSetting ||
  mongoose.model("SchoolSetting", schoolSettingSchema);

export default SchoolSetting;