// Read only variables supplied by Docker --env-file; never print secret values.
const errors = [];
for (const key of ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'CORS_ORIGIN']) {
  const value = process.env[key] || '';
  if (!value || /REPLACE_WITH|YOUR_CLUSTER|DB_USER|DB_PASSWORD|change_this/.test(value)) {
    errors.push(`${key} must contain a real production value`);
  }
  if (/^["']|["']$/.test(value)) errors.push(`${key} must not have surrounding quotes`);
}
if (process.env.NODE_ENV !== 'production') errors.push('NODE_ENV must be production');
if (process.env.PORT !== '5000') errors.push('PORT must be 5000 for this deployment');
if (!/^mongodb(\+srv)?:\/\//.test(process.env.MONGODB_URI || '')) {
  errors.push('MONGODB_URI must start with mongodb:// or mongodb+srv://');
}
for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
  if ((process.env[key] || '').length < 32) errors.push(`${key} must be at least 32 characters`);
}
if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) {
  errors.push('JWT access and refresh secrets must be different');
}
for (const origin of (process.env.CORS_ORIGIN || '').split(',')) {
  try {
    const url = new URL(origin.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin.trim()) throw new Error();
  } catch {
    errors.push('CORS_ORIGIN must contain comma-separated origins without paths or trailing slashes');
    break;
  }
}
if (!['true', 'false'].includes(process.env.COOKIE_SECURE)) errors.push('COOKIE_SECURE must be true or false');
if (!['lax', 'strict', 'none'].includes(process.env.COOKIE_SAME_SITE)) {
  errors.push('COOKIE_SAME_SITE must be lax, strict, or none');
}
if (process.env.COOKIE_SAME_SITE === 'none' && process.env.COOKIE_SECURE !== 'true') {
  errors.push('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Deployment environment validated.');
