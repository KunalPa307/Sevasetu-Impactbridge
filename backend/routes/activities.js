const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { handleSingleUpload } = require('../middleware/upload');
const { sanitizeText, parseNonNegativeNumber } = require('../middleware/validate');

const router = express.Router();

router.get('/', (req, res) => {
  const ngoId = Number(req.query.ngo_id) || null;
  const campaignId = Number(req.query.campaign_id) || null;
  const reviewStatus = sanitizeText(req.query.review_status || '', 40);

  let sql = `
    SELECT a.*, n.name AS ngo_name, c.title AS campaign_title
    FROM activities a
    JOIN ngos n ON n.id = a.ngo_id
    LEFT JOIN campaigns c ON c.id = a.campaign_id
    WHERE 1=1
  `;
  const params = [];

  if (ngoId) { sql += ' AND a.ngo_id = ?'; params.push(ngoId); }
  if (campaignId) { sql += ' AND a.campaign_id = ?'; params.push(campaignId); }
  if (reviewStatus && reviewStatus !== 'All') { sql += ' AND a.review_status = ?'; params.push(reviewStatus); }

  sql += ' ORDER BY a.activity_date DESC, a.id DESC';
  const rows = db.all(sql, params).map((a) => ({
    ...a,
    evidence: db.all('SELECT * FROM evidence_records WHERE activity_id = ?', [a.id])
  }));

  res.json({ activities: rows });
});

router.post('/', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('evidence'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const campaignId = Number(req.body.campaign_id) || null;
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const title = sanitizeText(req.body.title, 180);
  const description = sanitizeText(req.body.description, 2500);
  const activityDate = sanitizeText(req.body.activity_date || new Date().toISOString().slice(0, 10), 20);
  const location = sanitizeText(req.body.location || ngo.city, 160);
  const reportedBeneficiaries = parseNonNegativeNumber(req.body.reported_beneficiaries, 0);
  const reportedExpenses = parseNonNegativeNumber(req.body.reported_expenses, 0);
  const evidenceType = sanitizeText(req.body.evidence_type || 'Photograph', 40);
  const evidenceTitle = sanitizeText(req.body.evidence_title || `${title} Supporting Evidence`, 160);

  if (!title || !description || !location) {
    return res.status(400).json({ error: 'Title, description, and location are required.' });
  }

  const created = db.transaction(() => {
    const actRes = db.run(
      `INSERT INTO activities (ngo_id, campaign_id, title, description, activity_date, location, reported_beneficiaries, reported_expenses, review_status)
       VALUES (?,?,?,?,?,?,?,?,'Pending Review')`,
      [ngoId, campaignId, title, description, activityDate, location, reportedBeneficiaries, reportedExpenses]
    );

    if (req.file) {
      db.run(
        `INSERT INTO evidence_records (activity_id, ngo_id, evidence_type, title, file_path, disclosure_level, verification_status)
         VALUES (?,?,?,?,?,'Documents Submitted','Pending Review')`,
        [actRes.lastInsertRowid, ngoId, evidenceType, evidenceTitle, `/uploads/${req.file.filename}`]
      );
    }

    if (campaignId && reportedBeneficiaries > 0) {
      db.run(
        'UPDATE campaigns SET reported_beneficiaries = reported_beneficiaries + ? WHERE id = ?',
        [reportedBeneficiaries, campaignId]
      );
    }

    return db.get('SELECT * FROM activities WHERE id = ?', [actRes.lastInsertRowid]);
  });

  recordAuditLog(req, 'ACTIVITY_SUBMITTED', 'activity', created.id, { ngo_id: ngoId, title });
  res.status(201).json({
    activity: created,
    notice: 'Activity submitted with status Pending Review. Uploaded photos/files are not treated as automatic proof until reviewed by an administrator.'
  });
});

router.post('/:id/evidence', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('file'), (req, res) => {
  const activityId = Number(req.params.id);
  const activity = db.get('SELECT a.*, n.owner_user_id FROM activities a JOIN ngos n ON n.id = a.ngo_id WHERE a.id = ?', [activityId]);
  if (!activity) return res.status(404).json({ error: 'Activity not found.' });
  if (req.user.role !== 'super_admin' && activity.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  if (!req.file) return res.status(400).json({ error: 'Please attach a valid JPG, PNG, WEBP, or PDF evidence file.' });

  const evidenceType = sanitizeText(req.body.evidence_type || 'Photograph', 40);
  const title = sanitizeText(req.body.title || req.file.originalname, 160);

  const info = db.run(
    `INSERT INTO evidence_records (activity_id, ngo_id, evidence_type, title, file_path, disclosure_level, verification_status)
     VALUES (?,?,?,?,?,'Documents Submitted','Pending Review')`,
    [activityId, activity.ngo_id, evidenceType, title, `/uploads/${req.file.filename}`]
  );

  const rec = db.get('SELECT * FROM evidence_records WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'EVIDENCE_UPLOADED', 'evidence', rec.id, { activity_id: activityId });
  res.status(201).json({ evidence: rec });
});

router.put('/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const activity = db.get('SELECT a.*, n.owner_user_id FROM activities a JOIN ngos n ON n.id = a.ngo_id WHERE a.id = ?', [id]);
  if (!activity) return res.status(404).json({ error: 'Activity not found.' });

  // Only super_admin can approve/reject/request corrections
  if (req.body.review_status && req.user.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only Super Admin can change activity review status.' });
  }

  if (req.user.role === 'super_admin' && req.body.review_status) {
    const reviewStatus = sanitizeText(req.body.review_status, 40);
    const reviewNotes = sanitizeText(req.body.review_notes, 1000);
    if (!['Pending Review', 'Approved', 'Corrections Requested', 'Rejected'].includes(reviewStatus)) {
      return res.status(400).json({ error: 'Invalid review status.' });
    }
    db.run(
      `UPDATE activities SET review_status = ?, review_notes = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?`,
      [reviewStatus, reviewNotes, req.user.id, id]
    );
    if (reviewStatus === 'Approved') {
      db.run(
        `UPDATE evidence_records SET verification_status = 'Approved', disclosure_level = 'Admin Reviewed' WHERE activity_id = ? AND verification_status = 'Pending Review'`,
        [id]
      );
    }
    db.run(
      'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
      [activity.owner_user_id, `Activity Review: ${reviewStatus}`, `Admin reviewed "${activity.title}": ${reviewNotes || reviewStatus}`, 'review', '/pages/dashboard-ngo.html']
    );
    recordAuditLog(req, 'ACTIVITY_REVIEWED', 'activity', id, { reviewStatus, reviewNotes });
  } else {
    if (activity.owner_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const title = sanitizeText(req.body.title || activity.title, 180);
    const description = sanitizeText(req.body.description || activity.description, 2500);
    const location = sanitizeText(req.body.location || activity.location, 160);
    db.run('UPDATE activities SET title=?, description=?, location=?, review_status=? WHERE id=?', [title, description, location, 'Pending Review', id]);
  }

  const updated = db.get('SELECT * FROM activities WHERE id = ?', [id]);
  res.json({ activity: updated });
});

module.exports = router;
