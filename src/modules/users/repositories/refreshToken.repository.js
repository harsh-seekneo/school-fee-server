import RefreshToken from '../models/refreshToken.model.js';

export async function createRefreshToken(payload) {
  return RefreshToken.create(payload);
}

export async function getRefreshTokenByTokenId(tokenId) {
  return RefreshToken.findOne({ tokenId });
}

export async function revokeRefreshTokenByTokenId(tokenId, payload = {}) {
  return RefreshToken.findOneAndUpdate(
    { tokenId },
    payload,
    { new: true }
  );
}

export async function revokeAllUserRefreshTokens(userId, payload = {}) {
  return RefreshToken.updateMany(
    { userId, revokedAt: null },
    payload
  );
}

export default {
  createRefreshToken,
  getRefreshTokenByTokenId,
  revokeRefreshTokenByTokenId,
  revokeAllUserRefreshTokens
};