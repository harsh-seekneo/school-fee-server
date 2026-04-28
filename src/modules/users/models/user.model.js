import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120   // ✅ fixed (was max_length ❌)
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    passwordHash: {
      type: String,
      required: true,
      select: false
    },

    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      required: true,
      index: true
    },

    phone: {
      type: String,
      trim: true,
      default: ''
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true
    },

    // ✅ USE THIS (already correct)
    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// ✅ Indexes
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ roleId: 1, isActive: 1 });
userSchema.index({ fullName: 1 });
userSchema.index({ lastLoginAt: 1, isActive: 1 });

// ✅ Model
const User = mongoose.model('User', userSchema);

export default User;