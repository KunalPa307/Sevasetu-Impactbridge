const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { sanitizeText } = require('../middleware/validate');
const supabaseSync = require('../services/supabaseSync');

const router = express.Router();

// All routes in this file require Super Admin role
router.use(requireAuth, requireRole('super_admin'));

router.get('/overview', (_req, res) => {
  const stats = db.get(`
    SELECT
      (SELECT COUNT(*) FROM ngos) AS total_ngos,
      (SELECT COUNT(*) FROM ngos WHERE verification_status IN ('Pending Review','Additional Information Required')) AS pending_verifications,
      (SELECT COUNT(*) FROM users WHERE role = 'donor') AS total_donors,
      (SELECT COUNT(*) FROM users WHERE role = 'volunteer') AS total_volunteers,
      (SELECT COUNT(*) FROM users WHERE role = 'beneficiary') AS total_beneficiaries,
      (SELECT COUNT(*) FROM campaigns WHERE status = 'Active') AS active_campaigns,
      (SELECT COALESCE(SUM(amount), 0) FROM donations WHERE payment_status = 'Successful') AS total_donations_inr,
      (SELECT COUNT(*) FROM activities WHERE review_status = 'Pending Review') AS pending_evidence_reviews,
      (SELECT COUNT(*) FROM complaints WHERE status IN ('Open','Under Investigation')) AS open_complaints,
      (SELECT COUNT(*) FROM sos_emergencies WHERE status IN ('Submitted','Assigned','In Progress')) AS active_sos
  `);

  const pendingEvidence = db.all(`
    SELECT a.*, n.name AS ngo_name,
      (SELECT COUNT(*) FROM evidence_records e WHERE e.activity_id = a.id) AS evidence_count
    FROM activities a JOIN ngos n ON n.id = a.ngo_id
    ORDER BY CASE WHEN a.review_status = 'Pending Review' THEN 0 ELSE 1 END, a.created_at DESC
  `);

  const campaigns = db.all(`
    SELECT c.*, n.name AS ngo_name FROM campaigns c JOIN ngos n ON n.id = c.ngo_id
    WHERE c.status != 'Removed' ORDER BY c.created_at DESC
  `);

  res.json({ stats, pending_evidence: pendingEvidence, campaigns });
});

router.get('/users', (_req, res) => {
  const users = db.all('SELECT id, name, email, role, phone, city, state, preferred_language, is_active, created_at FROM users ORDER BY created_at DESC');
  res.json({ users });
});

router.put('/users/:id/status', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Cannot deactivate your own Super Admin account.' });
  const isActive = req.body.is_active ? 1 : 0;
  db.run("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?", [isActive, id]);
  recordAuditLog(req, 'USER_STATUS_UPDATED', 'user', id, { is_active: isActive });
  res.json({ user: db.get('SELECT id, name, email, role, is_active FROM users WHERE id = ?', [id]) });
});

router.put('/campaigns/:id/moderate', (req, res) => {
  const id = Number(req.params.id);
  const status = ['Active', 'Paused', 'Flagged', 'Completed', 'Removed'].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Invalid campaign moderation status.' });
  db.run("UPDATE campaigns SET status = ?, updated_at = datetime('now') WHERE id = ?", [status, id]);
  recordAuditLog(req, 'CAMPAIGN_MODERATED', 'campaign', id, { status });
  res.json({ campaign: db.get('SELECT * FROM campaigns WHERE id = ?', [id]) });
});

router.put('/evidence/:activityId', (req, res) => {
  const activityId = Number(req.params.activityId);
  const reviewStatus = ['Approved', 'Corrections Requested', 'Rejected', 'Pending Review'].includes(req.body.review_status)
    ? req.body.review_status
    : null;
  const notes = sanitizeText(req.body.review_notes, 1000);
  if (!reviewStatus) return res.status(400).json({ error: 'Invalid review status.' });

  const act = db.get('SELECT a.*, n.owner_user_id FROM activities a JOIN ngos n ON n.id = a.ngo_id WHERE a.id = ?', [activityId]);
  if (!act) return res.status(404).json({ error: 'Activity not found.' });

  db.run(
    `UPDATE activities SET review_status=?, review_notes=?, reviewed_by=?, reviewed_at=datetime('now') WHERE id=?`,
    [reviewStatus, notes, req.user.id, activityId]
  );
  db.run(
    `UPDATE evidence_records SET verification_status=?, reviewer_notes=?, disclosure_level=? WHERE activity_id=?`,
    [reviewStatus, notes, reviewStatus === 'Approved' ? 'Admin Reviewed' : 'Documents Submitted', activityId]
  );

  db.run(
    'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
    [act.owner_user_id, `Evidence Review: ${reviewStatus}`, `${act.title} — ${notes || reviewStatus}`, 'review', '/pages/dashboard-ngo.html']
  );

  recordAuditLog(req, 'EVIDENCE_REVIEWED', 'activity', activityId, { reviewStatus, notes });
  res.json({ activity: db.get('SELECT * FROM activities WHERE id = ?', [activityId]) });
});

router.get('/audit-logs', (_req, res) => {
  const logs = db.all(`
    SELECT al.*, u.name AS actor_name, u.email AS actor_email
    FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id
    ORDER BY al.created_at DESC, al.id DESC LIMIT 100
  `);
  res.json({ logs });
});

router.put('/assistant-config/:code', (req, res) => {
  const code = sanitizeText(req.params.code, 10);
  const welcome = sanitizeText(req.body.welcome_message, 800);
  const emergency = sanitizeText(req.body.emergency_notice, 800);
  if (!welcome || !emergency) return res.status(400).json({ error: 'Welcome message and emergency notice required.' });

  db.run(
    `UPDATE assistant_configs SET welcome_message=?, emergency_notice=?, updated_at=datetime('now') WHERE language_code=?`,
    [welcome, emergency, code]
  );
  recordAuditLog(req, 'ASSISTANT_CONFIG_UPDATED', 'assistant_config', null, { language_code: code });
  res.json({ config: db.get('SELECT * FROM assistant_configs WHERE language_code = ?', [code]) });
});

router.get('/supabase-status', (_req, res) => {
  res.json(supabaseSync.getSupabaseStatus());
});

router.post('/supabase-sync', async (req, res) => {
  try {
    const result = await supabaseSync.syncAllTables(db);
    if (!result.ok) return res.status(400).json(result);
    recordAuditLog(req, 'SUPABASE_SYNC_RUN', 'database', null, { rows_synced: result.rows_synced });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
