const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9._-]{3,40}$/i;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function sanitizeText(value, maxLength = 255) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  return normalized.length <= 191 && EMAIL_REGEX.test(normalized);
}

export function isValidUsername(username) {
  if (typeof username !== 'string') return false;
  return USERNAME_REGEX.test(username.trim());
}

export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Password must be between 8 and 128 characters.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one uppercase letter, one lowercase letter, and one number.';
  }
  return null;
}

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num >= 1 ? num : null;
}

export function parseNonNegativeInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num >= 0 ? num : null;
}
