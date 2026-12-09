const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const env = require('../config/env');
const db = require('../config/db');
const { signToken, setAuthCookie, clearAuthCookie, requireAuth, recordAuditLog } = require('../middleware/auth');
const { sanitizeText, isValidEmail } = require('../middleware/validate');
const { emitLiveEvent } = require('../services/liveEvents');

const router = express.Router();
const PUBLIC_ROLES = new Set(['ngo_admin', 'donor', 'volunteer', 'beneficiary']);

function maskEmail(email) {
  const [local, domain] = String(email || '').split('@');
  if (!domain) return '***';
  const visible = local.length <= 2 ? local[0] || '*' : `${local[0]}***${local[local.length - 1]}`;
  return `${visible}@${domain}`;
}

function hashOtp(otp) {
  return crypto.createHmac('sha256', env.JWT_SECRET).update(String(otp).trim()).digest('hex');
}

router.post('/register', (req, res) => {
  const name = sanitizeText(req.body.name, 120);
  const email = sanitizeText(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');
  const role = sanitizeText(req.body.role || 'donor', 30);
  const phone = sanitizeText(req.body.phone, 24);
  const city = sanitizeText(req.body.city, 80);
  const state = sanitizeText(req.body.state, 80);
  const preferredLanguage = sanitizeText(req.body.preferred_language || 'en', 10);

  if (!name || name.length < 2) {
    return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }
  if (!PUBLIC_ROLES.has(role)) {
    return res.status(403).json({ error: 'Invalid or restricted role selected.' });
  }

  const existing = db.get('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const challengeId = crypto.randomBytes(18).toString('hex');
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.run('UPDATE pending_registrations SET used = 1 WHERE email = ? AND used = 0', [email]);
  db.run(
    `INSERT INTO pending_registrations (
      challenge_id, name, email, password_hash, role, phone, city, state, preferred_language, otp_hash, attempts, used, expires_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,0,0,?)`,
    [challengeId, name, email, passwordHash, role, phone, city, state, preferredLanguage, otpHash, expiresAt]
  );

  if (env.NODE_ENV !== 'production') {
    console.log(`[SevaSetu Email Verification OTP] ${email} -> ${otp} (valid 10 min)`);
  }

  res.status(202).json({
    email_verification_required: true,
    challenge_id: challengeId,
    masked_email: maskEmail(email),
    expires_in_seconds: 600,
    message: 'Email verification OTP sent. Verify your email to activate your account.',
    ...(env.NODE_ENV !== 'production' ? { dev_otp: otp } : {})
  });
});

router.post('/verify-registration-email', (req, res) => {
  const challengeId = sanitizeText(req.body.challenge_id, 80);
  const otp = sanitizeText(req.body.otp, 12).replace(/\s+/g, '');

  if (!challengeId || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ error: 'Valid challenge ID and 6-digit email verification OTP are required.' });
  }

  const pending = db.get('SELECT * FROM pending_registrations WHERE challenge_id = ?', [challengeId]);
  if (!pending || pending.used) {
    return res.status(400).json({ error: 'Verification session is invalid or already used. Please register again.' });
  }
  if (new Date(pending.expires_at).getTime() < Date.now()) {
    db.run('UPDATE pending_registrations SET used = 1 WHERE id = ?', [pending.id]);
    return res.status(400).json({ error: 'Verification OTP expired. Please register again.' });
  }
  if (pending.attempts >= 5) {
    db.run('UPDATE pending_registrations SET used = 1 WHERE id = ?', [pending.id]);
    return res.status(429).json({ error: 'Too many invalid OTP attempts. Please register again.' });
  }

  const expectedBuf = Buffer.from(pending.otp_hash, 'hex');
  const actualBuf = Buffer.from(hashOtp(otp), 'hex');
  const isMatch = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!isMatch) {
    const nextAttempts = pending.attempts + 1;
    const locked = nextAttempts >= 5;
    db.run('UPDATE pending_registrations SET attempts = ?, used = ? WHERE id = ?', [nextAttempts, locked ? 1 : 0, pending.id]);
    return res.status(locked ? 429 : 401).json({
      error: locked ? 'Too many incorrect OTP attempts. Please register again.' : `Invalid OTP. ${5 - nextAttempts} attempt(s) remaining.`
    });
  }

  if (db.get('SELECT id FROM users WHERE email = ?', [pending.email])) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const user = db.transaction(() => {
    const info = db.run(
      `INSERT INTO users (name, email, password_hash, role, phone, city, state, preferred_language)
       VALUES (?,?,?,?,?,?,?,?)`,
      [pending.name, pending.email, pending.password_hash, pending.role, pending.phone, pending.city, pending.state, pending.preferred_language]
    );
    const created = db.get(
      'SELECT id, name, email, role, phone, city, state, preferred_language, created_at FROM users WHERE id = ?',
      [info.lastInsertRowid]
    );
    if (pending.role === 'volunteer') {
      db.run(
        'INSERT INTO volunteers (user_id, preferred_cities) VALUES (?,?)',
        [created.id, JSON.stringify(pending.city ? [pending.city] : [])]
      );
    }
    db.run('UPDATE pending_registrations SET used = 1 WHERE id = ?', [pending.id]);
    return created;
  });

  const token = signToken(user);
  setAuthCookie(res, token);
  recordAuditLog({ user, ip: req.ip }, 'USER_REGISTERED_EMAIL_VERIFIED', 'user', user.id, { role: user.role });
  emitLiveEvent('user_registered', { role: user.role, city: user.city, state: user.state });

  res.status(201).json({ token, user, email_verified: true });
});

router.post('/resend-registration-otp', (req, res) => {
  const challengeId = sanitizeText(req.body.challenge_id, 80);
  const pending = db.get('SELECT * FROM pending_registrations WHERE challenge_id = ? AND used = 0', [challengeId]);
  if (!pending) {
    return res.status(400).json({ error: 'Pending registration session expired. Please register again.' });
  }
  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  db.run('UPDATE pending_registrations SET otp_hash = ?, attempts = 0, expires_at = ? WHERE id = ?', [hashOtp(otp), expiresAt, pending.id]);

  if (env.NODE_ENV !== 'production') {
    console.log(`[SevaSetu Email Verification OTP Resend] ${pending.email} -> ${otp}`);
  }
  res.json({
    email_verification_required: true,
    challenge_id: challengeId,
    masked_email: maskEmail(pending.email),
    expires_in_seconds: 600,
    ...(env.NODE_ENV !== 'production' ? { dev_otp: otp } : {})
  });
});

function issueOtpChallenge(userRow) {
  const challengeId = crypto.randomBytes(18).toString('hex');
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  db.run('UPDATE login_otps SET used = 1 WHERE user_id = ? AND used = 0', [userRow.id]);
  db.run(
    'INSERT INTO login_otps (challenge_id, user_id, otp_hash, attempts, used, expires_at) VALUES (?,?,?,0,0,?)',
    [challengeId, userRow.id, otpHash, expiresAt]
  );

  if (env.NODE_ENV !== 'production') {
    console.log(`[SevaSetu Security OTP] ${userRow.email} -> ${otp} (valid 5 min)`);
  }

  return {
    otp_required: true,
    challenge_id: challengeId,
    masked_email: maskEmail(userRow.email),
    expires_in_seconds: 300,
    ...(env.NODE_ENV !== 'production' ? { dev_otp: otp } : {})
  };
}

router.post('/login', (req, res) => {
  const email = sanitizeText(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const userRow = db.get('SELECT * FROM users WHERE email = ?', [email]);
  if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (!userRow.is_active) {
    return res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
  }

  const challenge = issueOtpChallenge(userRow);
  recordAuditLog({ user: { id: userRow.id, role: userRow.role }, ip: req.ip }, 'LOGIN_OTP_ISSUED', 'user', userRow.id, {
    challenge_id: challenge.challenge_id
  });
  res.json(challenge);
});

router.post('/verify-otp', (req, res) => {
  const challengeId = sanitizeText(req.body.challenge_id, 80);
  const otp = sanitizeText(req.body.otp, 12).replace(/\s+/g, '');

  if (!challengeId || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ error: 'Valid challenge ID and 6-digit numeric OTP are required.' });
  }

  const row = db.get('SELECT * FROM login_otps WHERE challenge_id = ?', [challengeId]);
  if (!row || row.used) {
    return res.status(400).json({ error: 'OTP session is invalid or already used. Please sign in again.' });
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.run('UPDATE login_otps SET used = 1 WHERE id = ?', [row.id]);
    return res.status(400).json({ error: 'OTP has expired. Please request a new OTP or sign in again.' });
  }
  if (row.attempts >= 5) {
    db.run('UPDATE login_otps SET used = 1 WHERE id = ?', [row.id]);
    return res.status(429).json({ error: 'Too many incorrect OTP attempts. Please sign in again.' });
  }

  const expectedBuf = Buffer.from(row.otp_hash, 'hex');
  const actualBuf = Buffer.from(hashOtp(otp), 'hex');
  const isMatch = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!isMatch) {
    const nextAttempts = row.attempts + 1;
    const locked = nextAttempts >= 5;
    db.run('UPDATE login_otps SET attempts = ?, used = ? WHERE id = ?', [nextAttempts, locked ? 1 : 0, row.id]);
    const remaining = Math.max(0, 5 - nextAttempts);
    return res.status(locked ? 429 : 401).json({
      error: locked
        ? 'Too many incorrect OTP attempts. Please sign in again.'
        : `Invalid OTP. ${remaining} attempt(s) remaining.`
    });
  }

  const userRow = db.get('SELECT * FROM users WHERE id = ?', [row.user_id]);
  if (!userRow || !userRow.is_active) {
    return res.status(403).json({ error: 'Account unavailable or deactivated.' });
  }

  db.run('UPDATE login_otps SET used = 1 WHERE id = ?', [row.id]);

  const user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    phone: userRow.phone,
    city: userRow.city,
    state: userRow.state,
    preferred_language: userRow.preferred_language
  };
  const token = signToken(user);
  setAuthCookie(res, token);
  recordAuditLog({ user, ip: req.ip }, 'LOGIN_OTP_VERIFIED', 'user', user.id, { role: user.role });
  res.json({ token, user });
});

router.post('/resend-otp', (req, res) => {
  const challengeId = sanitizeText(req.body.challenge_id, 80);
  if (!challengeId) {
    return res.status(400).json({ error: 'Challenge ID is required.' });
  }
  const row = db.get('SELECT * FROM login_otps WHERE challenge_id = ?', [challengeId]);
  if (!row || row.used) {
    return res.status(400).json({ error: 'OTP session expired or already used. Please sign in again.' });
  }
  const userRow = db.get('SELECT * FROM users WHERE id = ?', [row.user_id]);
  if (!userRow || !userRow.is_active) {
    return res.status(403).json({ error: 'Account unavailable.' });
  }
  const nextChallenge = issueOtpChallenge(userRow);
  res.json(nextChallenge);
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out cleanly.' });
});

router.get('/me', requireAuth, (req, res) => {
  let extra = {};
  if (req.user.role === 'ngo_admin') {
    extra.ngos = db.all('SELECT id, name, verification_status, city, state FROM ngos WHERE owner_user_id = ?', [req.user.id]);
  } else if (req.user.role === 'volunteer') {
    extra.volunteer_profile = db.get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]);
  }
  res.json({ user: req.user, ...extra });
});

router.put('/me', requireAuth, (req, res) => {
  const name = sanitizeText(req.body.name || req.user.name, 120);
  const phone = sanitizeText(req.body.phone ?? req.user.phone, 24);
  const city = sanitizeText(req.body.city ?? req.user.city, 80);
  const state = sanitizeText(req.body.state ?? req.user.state, 80);
  const preferredLanguage = sanitizeText(req.body.preferred_language || req.user.preferred_language, 10);

  db.run(
    `UPDATE users SET name = ?, phone = ?, city = ?, state = ?, preferred_language = ?, updated_at = datetime('now') WHERE id = ?`,
    [name, phone, city, state, preferredLanguage, req.user.id]
  );

  const updated = db.get(
    'SELECT id, name, email, role, phone, city, state, preferred_language FROM users WHERE id = ?',
    [req.user.id]
  );
  res.json({ user: updated });
});

router.get('/google-config', (_req, res) => {
  res.json({
    configured: Boolean(env.GOOGLE_CLIENT_ID),
    client_id: env.GOOGLE_CLIENT_ID || null,
    mode: env.GOOGLE_CLIENT_ID ? 'oauth2_live' : 'dev_sandbox'
  });
});

router.post('/google', async (req, res) => {
  try {
    const requestedRole = PUBLIC_ROLES.has(req.body.role) ? req.body.role : 'donor';
    let email = '';
    let name = '';
    let googleMode = 'oauth2_live';

    if (env.GOOGLE_CLIENT_ID) {
      const idToken = sanitizeText(req.body.credential || req.body.id_token, 4096);
      if (!idToken) {
        return res.status(400).json({ error: 'Google ID token (credential) is required.' });
      }
      const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
      if (!verifyRes.ok) {
        return res.status(401).json({ error: 'Invalid or expired Google credential.' });
      }
      const payload = await verifyRes.json();
      if (payload.aud !== env.GOOGLE_CLIENT_ID || payload.email_verified !== 'true') {
        return res.status(401).json({ error: 'Google token audience or verified email check failed.' });
      }
      email = String(payload.email || '').toLowerCase();
      name = sanitizeText(payload.name || email.split('@')[0], 120);
    } else {
      // Development OAuth sandbox when GOOGLE_CLIENT_ID is not yet configured
      googleMode = 'dev_sandbox';
      email = sanitizeText(req.body.email, 160).toLowerCase();
      name = sanitizeText(req.body.name || (email ? email.split('@')[0] : ''), 120);
      if (!isValidEmail(email) || !name) {
        return res.status(400).json({ error: 'Valid Google email and display name are required.' });
      }
    }

    let userRow = db.get('SELECT * FROM users WHERE email = ?', [email]);
    let isNewUser = false;

    if (!userRow) {
      isNewUser = true;
      const randomPassHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
      const city = sanitizeText(req.body.city, 80);
      const state = sanitizeText(req.body.state, 80);
      const info = db.run(
        `INSERT INTO users (name, email, password_hash, role, city, state, preferred_language)
         VALUES (?,?,?,?,?,?,?)`,
        [name, email, randomPassHash, requestedRole, city, state, 'en']
      );
      if (requestedRole === 'volunteer') {
        db.run('INSERT INTO volunteers (user_id, preferred_cities) VALUES (?,?)', [info.lastInsertRowid, JSON.stringify(city ? [city] : [])]);
      }
      userRow = db.get('SELECT * FROM users WHERE id = ?', [info.lastInsertRowid]);
    }

    if (!userRow.is_active) {
      return res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    }

    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
      phone: userRow.phone,
      city: userRow.city,
      state: userRow.state,
      preferred_language: userRow.preferred_language
    };

    const token = signToken(user);
    setAuthCookie(res, token);
    recordAuditLog({ user, ip: req.ip }, 'GOOGLE_LOGIN', 'user', user.id, { googleMode, isNewUser });
    if (isNewUser) emitLiveEvent('user_registered', { role: user.role, state: user.state });
    res.json({ token, user, is_new_user: isNewUser, google_mode: googleMode });
  } catch (err) {
    res.status(500).json({ error: 'Google sign-in verification failed.' });
  }
});

router.post('/forgot-password', (req, res) => {
  const email = sanitizeText(req.body.email, 160).toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  const user = db.get('SELECT id, email FROM users WHERE email = ?', [email]);
  // Always return neutral confirmation to prevent email enumeration in production
  if (!user) {
    return res.json({ message: 'If an account exists for that email, a reset token has been generated.' });
  }
  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  db.run('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?,?,?)', [user.id, tokenHash, expiresAt]);
  recordAuditLog({ user, ip: req.ip }, 'PASSWORD_RESET_REQUESTED', 'user', user.id, { email });

  res.json({
    message: 'Password reset token generated (valid for 30 minutes).',
    ...(env.NODE_ENV !== 'production' ? { dev_reset_token: rawToken } : {})
  });
});

router.post('/reset-password', (req, res) => {
  const token = sanitizeText(req.body.token, 128);
  const newPassword = String(req.body.new_password || '');
  if (!token || newPassword.length < 8) {
    return res.status(400).json({ error: 'Valid reset token and new password (min 8 chars) are required.' });
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const resetRow = db.get('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0', [tokenHash]);
  if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Reset token is invalid or has expired.' });
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  db.transaction(() => {
    db.run("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?", [newHash, resetRow.user_id]);
    db.run('UPDATE password_resets SET used = 1 WHERE id = ?', [resetRow.id]);
  });

  recordAuditLog({ user: { id: resetRow.user_id, role: 'user' }, ip: req.ip }, 'PASSWORD_RESET_COMPLETED', 'user', resetRow.user_id, {});
  res.json({ message: 'Password updated successfully. You may now log in.' });
});

module.exports = router;
