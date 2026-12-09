const jwt = require('jsonwebtoken');
const env = require('../config/env');
const db = require('../config/db');

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  const cookies = parseCookies(req.headers.cookie || '');
  if (cookies.sevasetu_token) return cookies.sevasetu_token;
  return null;
}

function setAuthCookie(res, token) {
  // Browser session cookie (no maxAge) so closing the browser never restores the previous user's session
  res.cookie('sevasetu_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
  });
}

function clearAuthCookie(res) {
  res.clearCookie('sevasetu_token', { path: '/' });
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const user = db.get('SELECT id, name, email, role, phone, city, state, preferred_language, is_active FROM users WHERE id = ?', [decoded.id]);
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Account not found or inactive.' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const user = db.get('SELECT id, name, email, role, phone, city, state, preferred_language, is_active FROM users WHERE id = ?', [decoded.id]);
    if (user && user.is_active) req.user = user;
  } catch (_err) {
    // Ignore invalid optional token for public endpoints
  }
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. This resource requires one of: ${allowedRoles.join(', ')}.`
      });
    }
    next();
  };
}

function recordAuditLog(req, action, entityType, entityId = null, details = '') {
  try {
    db.run(
      `INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
       VALUES (?,?,?,?,?,?,?)`,
      [
        req.user?.id || null,
        req.user?.role || 'anonymous',
        action,
        entityType,
        entityId,
        typeof details === 'string' ? details : JSON.stringify(details),
        req.ip || 'unknown'
      ]
    );
  } catch (_err) {
    // Audit logging should not crash the request flow
  }
}

module.exports = {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
  optionalAuth,
  requireRole,
  recordAuditLog
};
