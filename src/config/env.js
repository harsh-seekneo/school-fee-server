import dotenv from 'dotenv';

dotenv.config();

function getEnvValue(key, fallback = '') {
  return process.env[key] || fallback;
}

const env = {
  nodeEnv: getEnvValue('NODE_ENV', 'development'),
  port: Number(getEnvValue('PORT', 5000)),
  appName: getEnvValue('APP_NAME', 'School Fee Management System'),
  apiPrefix: getEnvValue('API_PREFIX', '/api/v1'),

  mongodbUri: getEnvValue('MONGODB_URI'),

  jwtAccessSecret: getEnvValue('JWT_ACCESS_SECRET'),
  jwtAccessExpiresIn: getEnvValue('JWT_ACCESS_EXPIRES_IN', '15m'),

  jwtRefreshSecret: getEnvValue('JWT_REFRESH_SECRET'),
  jwtRefreshExpiresIn: getEnvValue('JWT_REFRESH_EXPIRES_IN', '30d'),

  jwtIssuer: getEnvValue('JWT_ISSUER', 'school-fee-management-system'),
  jwtAudience: getEnvValue('JWT_AUDIENCE', 'school-fee-management-users'),

  cookieDomain: getEnvValue('COOKIE_DOMAIN', ''),
  cookieSecure: getEnvValue('COOKIE_SECURE', 'false') === 'true',
  cookieSameSite: getEnvValue('COOKIE_SAME_SITE', 'lax'),

  corsOrigin: getEnvValue('CORS_ORIGIN', 'http://localhost:3000', 'https://school-fee-client.onrender.com', 'https://aksharapublicschool.net'),

  bcryptSaltRounds: Number(getEnvValue('BCRYPT_SALT_ROUNDS', 12)),

  partialPaymentReminderDays: Number(getEnvValue('PARTIAL_PAYMENT_REMINDER_DAYS', 30))
};

export default env;
