const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { handleSingleUpload } = require('../middleware/upload');
const { sanitizeText } = require('../middleware/validate');
const { emitLiveEvent } = require('../services/liveEvents');

const router = express.Router();

// POST /api/verification/submit — NGO submits verification documents for admin review (NEVER auto-verifies)
router.post('/submit', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('document'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const docType = sanitizeText(req.body.doc_type || 'Registration Certificate', 80);
  const title = sanitizeText(req.body.title || docType, 160);
  const registrationNumber = sanitizeText(req.body.registration_number || ngo.registration_number, 100);
  const darpanId = sanitizeText(req.body.darpan_id ?? ngo.darpan_id, 100);

  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a valid PDF, JPG, PNG, or WEBP registration document.' });
  }

  const result = db.transaction(() => {
    const docInfo = db.run(
      `INSERT INTO ngo_documents (ngo_id, doc_type, title, file_path, original_name, mime_type, file_size, review_status, uploaded_by)
       VALUES (?,?,?,?,?,?,?,'Pending Review',?)`,
      [ngoId, docType, title, `/uploads/${req.file.filename}`, req.file.originalname, req.file.mimetype, req.file.size, req.user.id]
    );

    const prevStatus = ngo.verification_status;
    db.run(
      `UPDATE ngos SET registration_number = ?, darpan_id = ?, verification_status = 'Pending Review', updated_at = datetime('now') WHERE id = ?`,
      [registrationNumber, darpanId, ngoId]
    );

    db.run(
      `INSERT INTO verification_history (ngo_id, previous_status, new_status, notes, reviewed_by) VALUES (?,?,?,?,?)`,
      [ngoId, prevStatus, 'Pending Review', `Submitted ${docType}: ${title}`, req.user.id]
    );

    return db.get('SELECT * FROM ngo_documents WHERE id = ?', [docInfo.lastInsertRowid]);
  });

  recordAuditLog(req, 'VERIFICATION_SUBMITTED', 'ngo', ngoId, { doc_type: docType });
  res.status(201).json({
    document: result,
    verification_status: 'Pending Review',
    message: 'Documents submitted for administrative review. Verification is granted only after Super Admin inspection.'
  });
});

// GET /api/admin/verifications — Super Admin queue
router.get('/queue', requireAuth, requireRole('super_admin'), (req, res) => {
  const status = sanitizeText(req.query.status || '', 60);
  let sql = `
    SELECT n.*, u.name AS owner_name, u.email AS owner_email
    FROM ngos n
    JOIN users u ON u.id = n.owner_user_id
    WHERE 1=1
  `;
  const params = [];
  if (status && status !== 'All') {
    sql += ' AND n.verification_status = ?';
    params.push(status);
  }
  sql += ` ORDER BY CASE WHEN n.verification_status = 'Pending Review' THEN 0 ELSE 1 END, n.updated_at DESC`;

  const ngos = db.all(sql, params).map((n) => ({
    ...n,
    documents: db.all('SELECT * FROM ngo_documents WHERE ngo_id = ? ORDER BY created_at DESC', [n.id]),
    history: db.all('SELECT * FROM verification_history WHERE ngo_id = ? ORDER BY created_at DESC', [n.id])
  }));

  res.json({ verifications: ngos });
});

// PUT /api/admin/verifications/:id — Super Admin reviews NGO verification
router.put('/review/:id', requireAuth, requireRole('super_admin'), (req, res) => {
  const ngoId = Number(req.params.id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });

  const allowedStatuses = [
    'Pending Review',
    'Verified',
    'Rejected',
    'Additional Information Required',
    'Verification Expired / Renewal Required',
    'Suspended'
  ];
  const newStatus = sanitizeText(req.body.verification_status, 60);
  const notes = sanitizeText(req.body.review_notes, 1200);

  if (!allowedStatuses.includes(newStatus)) {
    return res.status(400).json({ error: 'Invalid verification status.' });
  }

  db.transaction(() => {
    db.run(
      `UPDATE ngos SET verification_status = ?, review_notes = ?, last_reviewed_at = datetime('now'), last_reviewed_by = ?, updated_at = datetime('now') WHERE id = ?`,
      [newStatus, notes, req.user.id, ngoId]
    );

    db.run(
      `INSERT INTO verification_history (ngo_id, previous_status, new_status, notes, reviewed_by) VALUES (?,?,?,?,?)`,
      [ngoId, ngo.verification_status, newStatus, notes || `Status updated to ${newStatus}`, req.user.id]
    );

    if (newStatus === 'Verified') {
      db.run("UPDATE ngo_documents SET review_status = 'Approved', reviewer_notes = ? WHERE ngo_id = ? AND review_status = 'Pending Review'", [notes || 'Verified by Admin', ngoId]);
    } else if (newStatus === 'Rejected') {
      db.run("UPDATE ngo_documents SET review_status = 'Rejected', reviewer_notes = ? WHERE ngo_id = ? AND review_status = 'Pending Review'", [notes || 'Rejected by Admin', ngoId]);
    }

    db.run(
      'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
      [ngo.owner_user_id, `NGO Verification: ${newStatus}`, `${ngo.name} status updated to "${newStatus}". ${notes}`, 'verification', '/pages/dashboard-ngo.html']
    );
  });

  recordAuditLog(req, 'NGO_VERIFICATION_REVIEWED', 'ngo', ngoId, {
    previous_status: ngo.verification_status,
    new_status: newStatus,
    notes
  });
  emitLiveEvent('ngo_verification_updated', { ngo_id: ngoId, name: ngo.name, new_status: newStatus });

  res.json({ ngo: db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]) });
});

module.exports = router;
