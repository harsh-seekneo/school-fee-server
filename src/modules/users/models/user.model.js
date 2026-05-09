import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    // ================= NAME =================
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    // ================= EMAIL =================
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    // ================= PASSWORD =================
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    // ================= ROLE =================
    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Role",
      required: true,
      index: true,
    },

    // ================= PHONE =================
    phone: {
      type: String,
      trim: true,
      default: "",
    },

    // ================= PERMISSION =================
    permission: {
      type: String,
      enum: [
        "none",
        "view",
        "edit",
        "admin",
      ],
      default: "none",
    },

    // ================= STATUS =================
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    // ================= LAST LOGIN =================
    lastLoginAt: {
      type: Date,
      default: null,
    },

  },

  {
    timestamps: true,
    versionKey: false,

    // ================= FRONTEND TRANSFORM =================
    toJSON: {

      virtuals: true,

      transform: (_, ret) => {

        ret.id = ret._id;

        delete ret._id;
        delete ret.passwordHash;

        return ret;
      },
    },

    toObject: {
      virtuals: true,
    },

  }
);

// =====================================================
// VIRTUALS
// =====================================================

// FRONTEND EXPECTS name
userSchema.virtual("name").get(
  function () {
    return this.fullName;
  }
);

// FRONTEND EXPECTS role
userSchema.virtual("role").get(
  function () {

    if (
      this.roleId &&
      typeof this.roleId === "object"
    ) {
      return this.roleId.name || "User";
    }

    return "User";
  }
);

// FRONTEND EXPECTS status
userSchema.virtual("status").get(
  function () {

    return this.isActive
      ? "Active"
      : "Inactive";
  }
);

// FRONTEND EXPECTS lastLogin
userSchema.virtual("lastLogin").get(
  function () {

    return this.lastLoginAt
      ? new Date(
          this.lastLoginAt
        ).toLocaleString()
      : "—";
  }
);

// =====================================================
// INDEXES
// =====================================================
userSchema.index(
  { email: 1 },
  { unique: true }
);

userSchema.index({
  roleId: 1,
  isActive: 1,
});

userSchema.index({
  fullName: 1,
});

userSchema.index({
  lastLoginAt: 1,
  isActive: 1,
});

// =====================================================
// MODEL
// =====================================================
const User = mongoose.model(
  "User",
  userSchema
);

export default User;