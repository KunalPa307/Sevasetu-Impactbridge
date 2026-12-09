const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { handleSingleUpload } = require('../middleware/upload');
const { sanitizeText, parseNonNegativeNumber } = require('../middleware/validate');

const router = express.Router();

router.get('/', (req, res) => {
  const ngoId = Number(req.query.ngo_id) || null;
  const campaignId = Number(req.query.campaign_id) || null;

  let sql = `
    SELECT u.*, n.name AS ngo_name, c.title AS campaign_title
    FROM fund_utilisation_reports u
    JOIN ngos n ON n.id = u.ngo_id
    JOIN campaigns c ON c.id = u.campaign_id
    WHERE 1=1
  `;
  const params = [];
  if (ngoId) { sql += ' AND u.ngo_id = ?'; params.push(ngoId); }
  if (campaignId) { sql += ' AND u.campaign_id = ?'; params.push(campaignId); }
  sql += ' ORDER BY u.expense_date DESC, u.id DESC';

  res.json({ reports: db.all(sql, params) });
});

router.post('/', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('bill'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const campaignId = Number(req.body.campaign_id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const title = sanitizeText(req.body.title, 180);
  const category = sanitizeText(req.body.category || 'Programme Expense', 80);
  const allocatedAmount = parseNonNegativeNumber(req.body.allocated_amount, 0);
  const spentAmount = parseNonNegativeNumber(req.body.spent_amount, 0);
  const expenseDate = sanitizeText(req.body.expense_date || new Date().toISOString().slice(0, 10), 20);
  const vendor = sanitizeText(req.body.vendor_or_payee, 160);
  const description = sanitizeText(req.body.description, 1200);
  const billFilePath = req.file ? `/uploads/${req.file.filename}` : '';
  const disclosureLevel = billFilePath ? 'Documents Submitted' : 'Self-Reported';

  if (!campaignId || !title || allocatedAmount === null || spentAmount === null) {
    return res.status(400).json({ error: 'Campaign, title, allocated amount, and spent amount are required.' });
  }

  const info = db.run(
    `INSERT INTO fund_utilisation_reports (ngo_id, campaign_id, title, category, allocated_amount, spent_amount,
      expense_date, vendor_or_payee, description, bill_file_path, disclosure_level, admin_review_status, submitted_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,'Pending Review',?)`,
    [ngoId, campaignId, title, category, allocatedAmount, spentAmount, expenseDate, vendor, description, billFilePath, disclosureLevel, req.user.id]
  );

  const report = db.get('SELECT * FROM fund_utilisation_reports WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'UTILISATION_REPORTED', 'fund_utilisation', report.id, { ngo_id: ngoId, campaign_id: campaignId, spentAmount });
  res.status(201).json({ report });
});

router.put('/:id', requireAuth, requireRole('super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const report = db.get('SELECT * FROM fund_utilisation_reports WHERE id = ?', [id]);
  if (!report) return res.status(404).json({ error: 'Utilisation report not found.' });

  const adminReviewStatus = sanitizeText(req.body.admin_review_status || 'Approved', 40);
  const disclosureLevel = sanitizeText(req.body.disclosure_level || (adminReviewStatus === 'Approved' ? 'Admin Reviewed' : report.disclosure_level), 40);
  const adminNotes = sanitizeText(req.body.admin_notes, 800);

  db.run(
    `UPDATE fund_utilisation_reports SET admin_review_status = ?, disclosure_level = ?, admin_notes = ? WHERE id = ?`,
    [adminReviewStatus, disclosureLevel, adminNotes, id]
  );
  recordAuditLog(req, 'UTILISATION_REVIEWED', 'fund_utilisation', id, { adminReviewStatus, disclosureLevel });
  res.json({ report: db.get('SELECT * FROM fund_utilisation_reports WHERE id = ?', [id]) });
});

module.exports = router;
