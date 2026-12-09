function sanitizeText(val, maxLen = 2000) {
  if (val === null || val === undefined) return '';
  return String(val).trim().slice(0, maxLen);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function parsePositiveNumber(val) {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseNonNegativeNumber(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function maskPhone(phone) {
  const s = String(phone || '').replace(/\s+/g, '');
  if (s.length < 4) return 'XXXX';
  return `${s.slice(0, 3)}XXXX${s.slice(-4)}`;
}

function maskUpiVpa(vpa) {
  const s = String(vpa || '').trim();
  const parts = s.split('@');
  if (parts.length !== 2) return 'user***@upi';
  const prefix = parts[0].slice(0, Math.min(4, parts[0].length));
  return `${prefix}***@${parts[1]}`;
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

module.exports = {
  sanitizeText,
  isValidEmail,
  parsePositiveNumber,
  parseNonNegativeNumber,
  maskPhone,
  maskUpiVpa,
  slugify
};
