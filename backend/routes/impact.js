const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { handleSingleUpload } = require('../middleware/upload');
const { sanitizeText, parseNonNegativeNumber } = require('../middleware/validate');

const router = express.Router();

router.get('/', (req, res) => {
  const ngoId = Number(req.query.ngo_id) || null;
  let sql = `
    SELECT ir.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status, c.title AS campaign_title
    FROM impact_reports ir
    JOIN ngos n ON n.id = ir.ngo_id
    LEFT JOIN campaigns c ON c.id = ir.campaign_id
    WHERE 1=1
  `;
  const params = [];
  if (ngoId) { sql += ' AND ir.ngo_id = ?'; params.push(ngoId); }
  sql += ' ORDER BY ir.published_at DESC';

  const reports = db.all(sql, params).map((r) => {
    let outcomes = [];
    try { outcomes = JSON.parse(r.key_outcomes || '[]'); } catch { outcomes = []; }
    return { ...r, key_outcomes_list: outcomes };
  });

  res.json({ reports });
});

// Impact Comparison Dashboard analytics & All-NGOs live ledger
router.get('/analytics', (_req, res) => {
  const campaignComparison = db.all(`
    SELECT c.id, c.title, c.category, n.name AS ngo_name,
           c.target_amount, c.amount_collected,
           c.planned_beneficiaries, c.reported_beneficiaries,
           c.planned_activities,
           (SELECT COUNT(*) FROM activities a WHERE a.campaign_id = c.id AND a.review_status = 'Approved') AS completed_activities,
           COALESCE((SELECT SUM(u.allocated_amount) FROM fund_utilisation_reports u WHERE u.campaign_id = c.id), 0) AS budget_allocated,
           COALESCE((SELECT SUM(u.spent_amount) FROM fund_utilisation_reports u WHERE u.campaign_id = c.id), 0) AS reported_expenditure
    FROM campaigns c
    JOIN ngos n ON n.id = c.ngo_id
    WHERE c.status != 'Removed'
    ORDER BY c.amount_collected DESC
  `);

  const allNgosLedger = db.all(`
    SELECT n.id, n.name, n.cause_category, n.city, n.state, n.verification_status, n.registration_number, n.darpan_id, n.last_reviewed_at,
      (SELECT COUNT(*) FROM campaigns c WHERE c.ngo_id = n.id AND c.status != 'Removed') AS campaigns_count,
      (SELECT COALESCE(SUM(c.amount_collected), 0) FROM campaigns c WHERE c.ngo_id = n.id) AS funds_collected,
      (SELECT COALESCE(SUM(u.spent_amount), 0) FROM fund_utilisation_reports u WHERE u.ngo_id = n.id) AS reported_spent,
      (SELECT COUNT(*) FROM activities a WHERE a.ngo_id = n.id) AS activities_count,
      (SELECT COUNT(*) FROM activities a WHERE a.ngo_id = n.id AND a.review_status = 'Approved') AS approved_activities_count,
      (SELECT COUNT(*) FROM evidence_records e WHERE e.ngo_id = n.id) AS evidence_count,
      (SELECT COUNT(*) FROM impact_reports ir WHERE ir.ngo_id = n.id) AS impact_reports_count
    FROM ngos n
    ORDER BY CASE WHEN n.verification_status = 'Verified' THEN 0 ELSE 1 END, funds_collected DESC, n.id ASC
  `).map((n) => ({
    ...n,
    remaining_funds: Math.max(0, Number(n.funds_collected || 0) - Number(n.reported_spent || 0))
  }));

  const totals = db.get(`
    SELECT
      (SELECT COUNT(*) FROM ngos) AS total_ngos,
      (SELECT COUNT(*) FROM ngos WHERE verification_status = 'Verified') AS verified_ngos,
      (SELECT COUNT(DISTINCT state) FROM ngos) AS states_covered,
      (SELECT COUNT(*) FROM users) AS total_registered_users,
      (SELECT COUNT(*) FROM users WHERE role = 'volunteer') AS total_volunteers_enrolled,
      (SELECT COUNT(*) FROM users WHERE role = 'donor') AS total_donors_enrolled,
      (SELECT COUNT(*) FROM users WHERE role = 'beneficiary') AS total_beneficiaries_enrolled,
      (SELECT COUNT(*) FROM volunteer_opportunities WHERE status = 'Open') AS open_volunteer_opportunities,
      (SELECT COUNT(*) FROM donations WHERE payment_status = 'Successful') AS total_donations_count,
      (SELECT COUNT(*) FROM campaigns WHERE status = 'Active') AS active_campaigns,
      (SELECT COALESCE(SUM(amount_collected), 0) FROM campaigns) AS total_collected_inr,
      (SELECT COALESCE(SUM(spent_amount), 0) FROM fund_utilisation_reports) AS total_reported_spent_inr,
      (SELECT COALESCE(SUM(reported_beneficiaries), 0) FROM activities) AS total_reported_beneficiaries,
      (SELECT COUNT(*) FROM activities WHERE review_status = 'Approved') AS approved_activities,
      (SELECT COUNT(*) FROM impact_reports) AS published_impact_reports
  `);

  res.json({ totals, campaign_comparison: campaignComparison, all_ngos_ledger: allNgosLedger });
});

router.post('/', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('document'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const campaignId = Number(req.body.campaign_id) || null;
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const title = sanitizeText(req.body.title, 180);
  const reportingPeriod = sanitizeText(req.body.reporting_period, 80);
  const summary = sanitizeText(req.body.summary, 3000);
  const reportType = ['Impact Report', 'Annual Report', 'Financial Report'].includes(req.body.report_type)
    ? req.body.report_type
    : 'Impact Report';
  const plannedBeneficiaries = parseNonNegativeNumber(req.body.planned_beneficiaries, 0);
  const beneficiariesReached = parseNonNegativeNumber(req.body.beneficiaries_reached, 0);
  const plannedBudget = parseNonNegativeNumber(req.body.planned_budget, 0);
  const reportedSpent = parseNonNegativeNumber(req.body.reported_spent, 0);
  const outcomes = Array.isArray(req.body.key_outcomes)
    ? req.body.key_outcomes
    : String(req.body.key_outcomes || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const docPath = req.file ? `/uploads/${req.file.filename}` : null;
  const disclosureLevel = docPath ? 'Documents Submitted' : 'Self-Reported';

  if (!title || !reportingPeriod || !summary) {
    return res.status(400).json({ error: 'Title, reporting period, and summary are required.' });
  }

  const info = db.run(
    `INSERT INTO impact_reports (ngo_id, campaign_id, title, reporting_period, summary, report_type,
      planned_beneficiaries, beneficiaries_reached, planned_budget, reported_spent, key_outcomes, disclosure_level, document_path)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [ngoId, campaignId, title, reportingPeriod, summary, reportType, plannedBeneficiaries, beneficiariesReached, plannedBudget, reportedSpent, JSON.stringify(outcomes), disclosureLevel, docPath]
  );

  const created = db.get('SELECT * FROM impact_reports WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'IMPACT_REPORT_PUBLISHED', 'impact_report', created.id, { ngo_id: ngoId, title });
  res.status(201).json({ report: created });
});

module.exports = router;
