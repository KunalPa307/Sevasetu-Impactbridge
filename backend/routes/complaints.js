const express = require('express');
const crypto = require('crypto');
const db = require('../config/db');
const { requireAuth, optionalAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { sanitizeText } = require('../middleware/validate');

const router = express.Router();

router.post('/', optionalAuth, (req, res) => {
  const validCategories = ['Suspicious Campaign', 'Inaccurate Information', 'Fund Misuse Concern', 'Beneficiary/Volunteer Issue', 'Platform Issue'];
  const category = sanitizeText(req.body.category, 60);
  const subject = sanitizeText(req.body.subject, 180);
  const description = sanitizeText(req.body.description, 2500);
  const targetNgoId = Number(req.body.target_ngo_id) || null;
  const targetCampaignId = Number(req.body.target_campaign_id) || null;

  if (!validCategories.includes(category) || !subject || !description) {
    return res.status(400).json({ error: 'Valid category, subject, and description are required.' });
  }

  const ticketCode = `CMP-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
  const initialEscalation = category === 'Fund Misuse Concern' || category === 'Suspicious Campaign'
    ? 'Tier 2 - Compliance Review'
    : 'Tier 1 - Initial Triage';

  const info = db.run(
    `INSERT INTO complaints (ticket_code, reporter_user_id, target_ngo_id, target_campaign_id, category, subject, description, escalation_level, status)
     VALUES (?,?,?,?,?,?,?,?,'Open')`,
    [ticketCode, req.user?.id || null, targetNgoId, targetCampaignId, category, subject, description, initialEscalation]
  );

  const created = db.get('SELECT * FROM complaints WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'COMPLAINT_SUBMITTED', 'complaint', created.id, { ticketCode, category });
  res.status(201).json({ complaint: created });
});

router.get('/my', requireAuth, (req, res) => {
  const complaints = db.all(`
    SELECT c.*, n.name AS target_ngo_name, camp.title AS target_campaign_title
    FROM complaints c
    LEFT JOIN ngos n ON n.id = c.target_ngo_id
    LEFT JOIN campaigns camp ON camp.id = c.target_campaign_id
    WHERE c.reporter_user_id = ?
    ORDER BY c.created_at DESC
  `, [req.user.id]);
  res.json({ complaints });
});

router.get('/track/:code', (req, res) => {
  const code = sanitizeText(req.params.code, 40).toUpperCase();
  const c = db.get(`
    SELECT c.ticket_code, c.category, c.subject, c.escalation_level, c.status, c.admin_response, c.created_at, c.updated_at,
           n.name AS target_ngo_name
    FROM complaints c LEFT JOIN ngos n ON n.id = c.target_ngo_id
    WHERE UPPER(c.ticket_code) = ?
  `, [code]);
  if (!c) return res.status(404).json({ error: 'Complaint ticket not found.' });
  res.json({ complaint: c });
});

router.get('/admin', requireAuth, requireRole('super_admin'), (_req, res) => {
  const complaints = db.all(`
    SELECT c.*, u.name AS reporter_name, u.email AS reporter_email,
           n.name AS target_ngo_name, camp.title AS target_campaign_title
    FROM complaints c
    LEFT JOIN users u ON u.id = c.reporter_user_id
    LEFT JOIN ngos n ON n.id = c.target_ngo_id
    LEFT JOIN campaigns camp ON camp.id = c.target_campaign_id
    ORDER BY c.created_at DESC
  `);
  res.json({ complaints });
});

router.put('/:id', requireAuth, requireRole('super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.get('SELECT * FROM complaints WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: 'Complaint not found.' });

  const status = ['Open', 'Under Investigation', 'Action Taken', 'Dismissed', 'Closed'].includes(req.body.status)
    ? req.body.status
    : row.status;
  const escalation = ['Tier 1 - Initial Triage', 'Tier 2 - Compliance Review', 'Tier 3 - Senior Admin Escalation', 'Resolved'].includes(req.body.escalation_level)
    ? req.body.escalation_level
    : row.escalation_level;
  const adminResponse = sanitizeText(req.body.admin_response ?? row.admin_response, 1500);

  db.run(
    `UPDATE complaints SET status=?, escalation_level=?, admin_response=?, handled_by=?, updated_at=datetime('now') WHERE id=?`,
    [status, escalation, adminResponse, req.user.id, id]
  );

  if (row.reporter_user_id) {
    db.run(
      'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
      [row.reporter_user_id, `Complaint ${row.ticket_code}: ${status}`, adminResponse || `Escalation: ${escalation}`, 'complaint', '/pages/complaints.html']
    );
  }
  recordAuditLog(req, 'COMPLAINT_UPDATED', 'complaint', id, { status, escalation });
  res.json({ complaint: db.get('SELECT * FROM complaints WHERE id = ?', [id]) });
});

module.exports = router;
