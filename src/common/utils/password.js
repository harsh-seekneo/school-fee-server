import bcrypt from 'bcryptjs';
import env from '../../config/env.js';

export async function hashPassword(password) {
  return bcrypt.hash(password, env.bcryptSaltRounds);
}

export async function comparePassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

