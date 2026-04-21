import mongoose from 'mongoose';

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    tokenId: {
      type: String,
      required: true,
      unique: true
    },
    tokenHash: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    revokedAt: {
      type: Date,
      default: null
    },
    replacedByTokenId: {
      type: String,
      default: null
    },
    createdByIp: {
      type: String,
      default: null
    },
    revokedByIp: {
      type: String,
      default: null
    },
    userAgent: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

refreshTokenSchema.index({ userId: 1, expiresAt: 1 });
refreshTokenSchema.index({ tokenId: 1 }, { unique: true });

const RefreshToken=  mongoose.model('RefreshToken', refreshTokenSchema);
export default RefreshToken;