const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { handleSingleUpload } = require('../middleware/upload');
const { sanitizeText, parsePositiveNumber, parseNonNegativeNumber } = require('../middleware/validate');

const router = express.Router();

router.get('/', (req, res) => {
  const q = sanitizeText(req.query.q || '', 120).toLowerCase();
  const category = sanitizeText(req.query.category || '', 80);
  const ngoId = Number(req.query.ngo_id) || null;
  const status = sanitizeText(req.query.status || '', 40);

  let sql = `
    SELECT c.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status,
           n.city AS ngo_city, n.state AS ngo_state, n.upi_id AS ngo_upi_id,
           COALESCE((SELECT SUM(u.spent_amount) FROM fund_utilisation_reports u WHERE u.campaign_id = c.id), 0) AS reported_spent
    FROM campaigns c
    JOIN ngos n ON n.id = c.ngo_id
    WHERE c.status != 'Removed'
  `;
  const params = [];

  if (q) {
    sql += ` AND (LOWER(c.title) LIKE ? OR LOWER(c.description) LIKE ? OR LOWER(n.name) LIKE ?)`;
    const pat = `%${q}%`;
    params.push(pat, pat, pat);
  }
  if (category && category !== 'All') {
    sql += ' AND LOWER(c.category) = LOWER(?)';
    params.push(category);
  }
  if (ngoId) {
    sql += ' AND c.ngo_id = ?';
    params.push(ngoId);
  }
  if (status && status !== 'All') {
    sql += ' AND c.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY c.is_featured DESC, c.created_at DESC';

  const campaigns = db.all(sql, params).map((c) => ({
    ...c,
    remaining_funds: Math.max(0, Number(c.amount_collected || 0) - Number(c.reported_spent || 0)),
    progress_percent: Math.min(100, Math.round((Number(c.amount_collected || 0) / Number(c.target_amount || 1)) * 100))
  }));

  res.json({ campaigns });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const campaign = db.get(`
    SELECT c.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status,
           n.city AS ngo_city, n.state AS ngo_state, n.upi_id AS ngo_upi_id, n.registration_number
    FROM campaigns c
    JOIN ngos n ON n.id = c.ngo_id
    WHERE c.id = ? AND c.status != 'Removed'
  `, [id]);

  if (!campaign) return res.status(404).json({ error: 'Campaign not found.' });

  const utilisation = db.all('SELECT * FROM fund_utilisation_reports WHERE campaign_id = ? ORDER BY expense_date DESC', [id]);
  const activities = db.all('SELECT * FROM activities WHERE campaign_id = ? ORDER BY activity_date DESC', [id]);
  const recentDonations = db.all(`
    SELECT id, reference_id, CASE WHEN anonymous = 1 THEN 'Anonymous Donor' ELSE donor_name END AS donor_name,
           amount, payment_method, payment_status, is_simulated, created_at
    FROM donations WHERE campaign_id = ? ORDER BY created_at DESC LIMIT 15
  `, [id]);

  const totalSpent = utilisation.reduce((s, u) => s + Number(u.spent_amount || 0), 0);

  res.json({
    campaign: {
      ...campaign,
      reported_spent: totalSpent,
      remaining_funds: Math.max(0, Number(campaign.amount_collected || 0) - totalSpent),
      progress_percent: Math.min(100, Math.round((Number(campaign.amount_collected || 0) / Number(campaign.target_amount || 1)) * 100))
    },
    utilisation_reports: utilisation,
    activities,
    recent_donations: recentDonations
  });
});

router.post('/', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('photo'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'Target NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only launch campaigns for your own NGO.' });
  }

  const title = sanitizeText(req.body.title, 180);
  const description = sanitizeText(req.body.description, 3000);
  const category = sanitizeText(req.body.category, 80);
  const targetAmount = parsePositiveNumber(req.body.target_amount);
  const plannedBeneficiaries = parseNonNegativeNumber(req.body.planned_beneficiaries, 0);
  const plannedActivities = parseNonNegativeNumber(req.body.planned_activities, 1);
  const startDate = sanitizeText(req.body.start_date || new Date().toISOString().slice(0, 10), 20);
  const endDate = sanitizeText(req.body.end_date, 20);
  const beneficiaryInfo = sanitizeText(req.body.beneficiary_info, 600);
  const locationCity = sanitizeText(req.body.location_city || ngo.city, 80);
  const locationState = sanitizeText(req.body.location_state || ngo.state, 80);
  const photoUrl = req.file ? `/uploads/${req.file.filename}` : sanitizeText(req.body.photo_url, 300);

  if (!title || !description || !category || !targetAmount || !endDate) {
    return res.status(400).json({ error: 'Title, description, category, positive target amount, and end date are required.' });
  }

  const info = db.run(
    `INSERT INTO campaigns (ngo_id, title, description, category, target_amount, planned_beneficiaries, planned_activities,
      start_date, end_date, beneficiary_info, photo_url, location_city, location_state, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'Active')`,
    [ngoId, title, description, category, targetAmount, plannedBeneficiaries, plannedActivities, startDate, endDate, beneficiaryInfo, photoUrl, locationCity, locationState]
  );

  const created = db.get('SELECT * FROM campaigns WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'CAMPAIGN_CREATED', 'campaign', created.id, { ngo_id: ngoId, title });
  res.status(201).json({ campaign: created });
});

router.put('/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const campaign = db.get('SELECT c.*, n.owner_user_id FROM campaigns c JOIN ngos n ON n.id = c.ngo_id WHERE c.id = ?', [id]);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found.' });
  if (req.user.role !== 'super_admin' && campaign.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const title = sanitizeText(req.body.title || campaign.title, 180);
  const description = sanitizeText(req.body.description || campaign.description, 3000);
  const status = sanitizeText(req.body.status || campaign.status, 30);
  const reportedBeneficiaries = parseNonNegativeNumber(req.body.reported_beneficiaries, campaign.reported_beneficiaries);

  db.run(
    `UPDATE campaigns SET title = ?, description = ?, status = ?, reported_beneficiaries = ?, updated_at = datetime('now') WHERE id = ?`,
    [title, description, status, reportedBeneficiaries, id]
  );

  const updated = db.get('SELECT * FROM campaigns WHERE id = ?', [id]);
  recordAuditLog(req, 'CAMPAIGN_UPDATED', 'campaign', id, { status });
  res.json({ campaign: updated });
});

router.delete('/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const campaign = db.get('SELECT c.*, n.owner_user_id FROM campaigns c JOIN ngos n ON n.id = c.ngo_id WHERE c.id = ?', [id]);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found.' });
  if (req.user.role !== 'super_admin' && campaign.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  db.run("UPDATE campaigns SET status = 'Removed', updated_at = datetime('now') WHERE id = ?", [id]);
  recordAuditLog(req, 'CAMPAIGN_REMOVED', 'campaign', id, { title: campaign.title });
  res.json({ message: 'Campaign removed.' });
});

module.exports = router;
