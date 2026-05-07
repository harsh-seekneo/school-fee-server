import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
{
fullName: {
type: String,
required: true,
trim: true,
maxlength: 120,
},

email: {
  type: String,
  required: true,
  unique: true,
  lowercase: true,
  trim: true,
},

passwordHash: {
  type: String,
  required: true,
  select: false,
},

roleId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Role",
  required: true,
  index: true,
},

phone: {
  type: String,
  trim: true,
  default: "",
},

// ✅ STATUS
isActive: {
  type: Boolean,
  default: true,
  index: true,
},

// ✅ LAST LOGIN
lastLoginAt: {
  type: Date,
  default: null,
},

},
{
timestamps: true,
versionKey: false,

// 🔥 IMPORTANT (so frontend gets virtuals)
toJSON: {
  virtuals: true,
  transform: (_, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.passwordHash;
    return ret;
  },
},
toObject: { virtuals: true },

}
);

// =========================
// ✅ VIRTUALS (FOR FRONTEND)
// =========================

// 👉 name (UI expects this)
userSchema.virtual("name").get(function () {
return this.fullName;
});

// 👉 role (after populate)
userSchema.virtual("role").get(function () {
return this.roleId?.name || "User";
});

// 👉 status (UI badge)
userSchema.virtual("status").get(function () {
return this.isActive ? "Active" : "Inactive";
});

// 👉 lastLogin (UI format)
userSchema.virtual("lastLogin").get(function () {
return this.lastLoginAt
? new Date(this.lastLoginAt).toLocaleString()
: "—";
});

// =========================
// ✅ INDEXES
// =========================
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ roleId: 1, isActive: 1 });
userSchema.index({ fullName: 1 });
userSchema.index({ lastLoginAt: 1, isActive: 1 });

// =========================
// ✅ MODEL
// =========================
const User = mongoose.model("User", userSchema);

export default User;
