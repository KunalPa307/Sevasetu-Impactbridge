const express = require('express');
const crypto = require('crypto');
const db = require('../config/db');
const { requireAuth, optionalAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { sanitizeText, parseNonNegativeNumber } = require('../middleware/validate');

const router = express.Router();

function safeJsonParse(str, fallback = []) {
  try { return JSON.parse(str || '[]'); } catch { return fallback; }
}

// Public opportunity discovery + skill-based match scoring when logged in
router.get('/opportunities', optionalAuth, (req, res) => {
  const q = sanitizeText(req.query.q || '', 100).toLowerCase();
  const city = sanitizeText(req.query.city || '', 60).toLowerCase();
  const state = sanitizeText(req.query.state || '', 80);
  const category = sanitizeText(req.query.category || '', 60);
  const emergencyOnly = req.query.emergency === '1' || req.query.emergency === 'true';

  let sql = `
    SELECT o.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status, n.state AS ngo_state
    FROM volunteer_opportunities o
    JOIN ngos n ON n.id = o.ngo_id
    WHERE o.status = 'Open'
  `;
  const params = [];

  if (q) {
    sql += ' AND (LOWER(o.title) LIKE ? OR LOWER(o.description) LIKE ? OR LOWER(o.required_skills) LIKE ?)';
    const pat = `%${q}%`;
    params.push(pat, pat, pat);
  }
  if (city && city !== 'all') {
    sql += ' AND (LOWER(o.city) LIKE ? OR o.is_remote = 1)';
    params.push(`%${city}%`);
  }
  if (state && state !== 'All') {
    sql += ' AND (LOWER(n.state) = LOWER(?) OR o.is_remote = 1)';
    params.push(state);
  }
  if (category && category !== 'All') {
    sql += ' AND LOWER(o.cause_category) = LOWER(?)';
    params.push(category);
  }
  if (emergencyOnly) {
    sql += ' AND o.is_emergency = 1';
  }

  let volSkills = [];
  let volInterests = [];
  let volCities = [];
  if (req.user) {
    const profile = db.get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]);
    if (profile) {
      volSkills = safeJsonParse(profile.skills).map((s) => s.toLowerCase());
      volInterests = safeJsonParse(profile.interests).map((s) => s.toLowerCase());
      volCities = safeJsonParse(profile.preferred_cities).map((s) => s.toLowerCase());
    }
  }

  const opportunities = db.all(sql, params).map((o) => {
    const reqSkills = safeJsonParse(o.required_skills);
    const matchedSkills = reqSkills.filter((sk) =>
      volSkills.some((vs) => vs.includes(sk.toLowerCase()) || sk.toLowerCase().includes(vs))
    );
    let matchScore = 0;
    if (req.user && (volSkills.length || volInterests.length)) {
      matchScore += matchedSkills.length * 35;
      if (volInterests.includes(o.cause_category.toLowerCase())) matchScore += 25;
      if (o.is_remote || volCities.includes(o.city.toLowerCase())) matchScore += 15;
      matchScore = Math.min(100, matchScore);
    }
    return {
      ...o,
      required_skills_list: reqSkills,
      matched_skills: matchedSkills,
      match_score: matchScore
    };
  });

  opportunities.sort((a, b) => (b.match_score - a.match_score) || (b.is_emergency - a.is_emergency));
  res.json({ opportunities });
});

router.post('/opportunities', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const title = sanitizeText(req.body.title, 160);
  const description = sanitizeText(req.body.description, 2000);
  const skills = Array.isArray(req.body.required_skills)
    ? req.body.required_skills
    : String(req.body.required_skills || '').split(',').map((s) => s.trim()).filter(Boolean);
  const causeCategory = sanitizeText(req.body.cause_category || ngo.cause_category, 80);
  const city = sanitizeText(req.body.city || ngo.city, 80);
  const isRemote = req.body.is_remote ? 1 : 0;
  const isEmergency = req.body.is_emergency ? 1 : 0;
  const commitment = sanitizeText(req.body.commitment || 'Flexible', 80);
  const spotsTotal = parseNonNegativeNumber(req.body.spots_total, 10) || 10;
  const startDate = sanitizeText(req.body.start_date || new Date().toISOString().slice(0, 10), 20);

  if (!title || !description) {
    return res.status(400).json({ error: 'Title and description are required.' });
  }

  const info = db.run(
    `INSERT INTO volunteer_opportunities (ngo_id, title, description, required_skills, cause_category, city, is_remote, is_emergency, commitment, spots_total, start_date)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [ngoId, title, description, JSON.stringify(skills), causeCategory, city, isRemote, isEmergency, commitment, spotsTotal, startDate]
  );

  res.status(201).json({ opportunity: db.get('SELECT * FROM volunteer_opportunities WHERE id = ?', [info.lastInsertRowid]) });
});

router.get('/profile', requireAuth, requireRole('volunteer'), (req, res) => {
  let profile = db.get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]);
  if (!profile) {
    db.run('INSERT INTO volunteers (user_id) VALUES (?)', [req.user.id]);
    profile = db.get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]);
  }
  res.json({
    profile: {
      ...profile,
      skills_list: safeJsonParse(profile.skills),
      interests_list: safeJsonParse(profile.interests),
      preferred_cities_list: safeJsonParse(profile.preferred_cities)
    }
  });
});

router.put('/profile', requireAuth, requireRole('volunteer'), (req, res) => {
  const toArray = (v) => Array.isArray(v) ? v : String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
  const skills = toArray(req.body.skills);
  const interests = toArray(req.body.interests);
  const preferredCities = toArray(req.body.preferred_cities);
  const availability = sanitizeText(req.body.availability || 'Weekends', 80);
  const bio = sanitizeText(req.body.bio, 1000);
  const emergencyReady = req.body.emergency_ready ? 1 : 0;

  const exists = db.get('SELECT id FROM volunteers WHERE user_id = ?', [req.user.id]);
  if (exists) {
    db.run(
      `UPDATE volunteers SET skills=?, interests=?, preferred_cities=?, availability=?, bio=?, emergency_ready=?, updated_at=datetime('now') WHERE user_id=?`,
      [JSON.stringify(skills), JSON.stringify(interests), JSON.stringify(preferredCities), availability, bio, emergencyReady, req.user.id]
    );
  } else {
    db.run(
      `INSERT INTO volunteers (user_id, skills, interests, preferred_cities, availability, bio, emergency_ready) VALUES (?,?,?,?,?,?,?)`,
      [req.user.id, JSON.stringify(skills), JSON.stringify(interests), JSON.stringify(preferredCities), availability, bio, emergencyReady]
    );
  }

  const updated = db.get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]);
  res.json({
    profile: {
      ...updated,
      skills_list: skills,
      interests_list: interests,
      preferred_cities_list: preferredCities
    }
  });
});

// POST /api/volunteers/apply
router.post('/apply', requireAuth, requireRole('volunteer'), (req, res) => {
  const opportunityId = Number(req.body.opportunity_id);
  const motivation = sanitizeText(req.body.motivation, 1000);

  const opp = db.get('SELECT o.*, n.owner_user_id FROM volunteer_opportunities o JOIN ngos n ON n.id = o.ngo_id WHERE o.id = ?', [opportunityId]);
  if (!opp) return res.status(404).json({ error: 'Volunteer opportunity not found.' });

  const duplicate = db.get('SELECT id FROM volunteer_applications WHERE opportunity_id = ? AND volunteer_user_id = ?', [opportunityId, req.user.id]);
  if (duplicate) return res.status(409).json({ error: 'You have already applied for this opportunity.' });

  const info = db.run(
    `INSERT INTO volunteer_applications (opportunity_id, volunteer_user_id, ngo_id, motivation, status)
     VALUES (?,?,?,?,'Applied')`,
    [opportunityId, req.user.id, opp.ngo_id, motivation]
  );

  db.run(
    'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
    [opp.owner_user_id, 'New Volunteer Application', `${req.user.name} applied for "${opp.title}".`, 'volunteer', '/pages/dashboard-ngo.html']
  );

  res.status(201).json({ application: db.get('SELECT * FROM volunteer_applications WHERE id = ?', [info.lastInsertRowid]) });
});

// GET /api/volunteers/my-applications
router.get('/my-applications', requireAuth, requireRole('volunteer'), (req, res) => {
  const applications = db.all(`
    SELECT va.*, o.title AS opportunity_title, o.city, o.cause_category, o.is_emergency, n.name AS ngo_name
    FROM volunteer_applications va
    JOIN volunteer_opportunities o ON o.id = va.opportunity_id
    JOIN ngos n ON n.id = va.ngo_id
    WHERE va.volunteer_user_id = ?
    ORDER BY va.created_at DESC
  `, [req.user.id]);
  res.json({ applications });
});

// NGO reviews volunteer applications & issues certificates
router.get('/ngo-applications', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  let sql = `
    SELECT va.*, o.title AS opportunity_title, u.name AS volunteer_name, u.email AS volunteer_email,
           u.city AS volunteer_city, v.skills, n.name AS ngo_name
    FROM volunteer_applications va
    JOIN volunteer_opportunities o ON o.id = va.opportunity_id
    JOIN users u ON u.id = va.volunteer_user_id
    LEFT JOIN volunteers v ON v.user_id = u.id
    JOIN ngos n ON n.id = va.ngo_id
  `;
  const params = [];
  if (req.user.role !== 'super_admin') {
    sql += ' WHERE n.owner_user_id = ?';
    params.push(req.user.id);
  }
  sql += ' ORDER BY va.created_at DESC';
  res.json({ applications: db.all(sql, params) });
});

router.put('/applications/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const appRow = db.get('SELECT va.*, n.owner_user_id, o.title AS opportunity_title FROM volunteer_applications va JOIN ngos n ON n.id = va.ngo_id JOIN volunteer_opportunities o ON o.id = va.opportunity_id WHERE va.id = ?', [id]);
  if (!appRow) return res.status(404).json({ error: 'Application not found.' });
  if (req.user.role !== 'super_admin' && appRow.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const status = ['Applied', 'Approved', 'Rejected', 'Completed'].includes(req.body.status) ? req.body.status : appRow.status;
  const attendance = ['Not Recorded', 'Present', 'Absent', 'Partial'].includes(req.body.attendance_status) ? req.body.attendance_status : appRow.attendance_status;
  const hoursLogged = parseNonNegativeNumber(req.body.hours_logged, appRow.hours_logged);
  const issueCert = req.body.certificate_issued ? 1 : appRow.certificate_issued;
  const certCode = issueCert && !appRow.certificate_code ? `CERT-SS-${crypto.randomInt(10000, 99999)}` : appRow.certificate_code;
  const notes = sanitizeText(req.body.ngo_notes ?? appRow.ngo_notes, 500);

  db.run(
    `UPDATE volunteer_applications SET status=?, attendance_status=?, hours_logged=?, certificate_issued=?, certificate_code=?, ngo_notes=?, updated_at=datetime('now') WHERE id=?`,
    [status, attendance, hoursLogged, issueCert, certCode, notes, id]
  );

  if (hoursLogged !== appRow.hours_logged) {
    const totalHours = db.get('SELECT COALESCE(SUM(hours_logged), 0) AS hrs FROM volunteer_applications WHERE volunteer_user_id = ?', [appRow.volunteer_user_id]);
    db.run('UPDATE volunteers SET hours_contributed = ? WHERE user_id = ?', [totalHours.hrs, appRow.volunteer_user_id]);
  }

  db.run(
    'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
    [appRow.volunteer_user_id, `Volunteer Update: ${status}`, `Your application for "${appRow.opportunity_title}" is now ${status}.`, 'volunteer', '/pages/dashboard-volunteer.html']
  );

  recordAuditLog(req, 'VOLUNTEER_APPLICATION_UPDATED', 'volunteer_application', id, { status, attendance, issueCert });
  res.json({ application: db.get('SELECT * FROM volunteer_applications WHERE id = ?', [id]) });
});

module.exports = router;
