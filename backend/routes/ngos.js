const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { sanitizeText, parseNonNegativeNumber, slugify } = require('../middleware/validate');
const { computeNgoScorecard } = require('../utils/scorecard');
const { emitLiveEvent } = require('../services/liveEvents');

const router = express.Router();

const INDIA_LOCATION_COORDS = {
  mumbai: [19.076, 72.8777],
  pune: [18.5204, 73.8567],
  nagpur: [21.1458, 79.0882],
  nashik: [19.9975, 73.7898],
  delhi: [28.6139, 77.209],
  'new delhi': [28.6139, 77.209],
  bengaluru: [12.9716, 77.5946],
  bangalore: [12.9716, 77.5946],
  mysuru: [12.2958, 76.6394],
  chennai: [13.0827, 80.2707],
  coimbatore: [11.0168, 76.9558],
  madurai: [9.9252, 78.1198],
  hyderabad: [17.385, 78.4867],
  warangal: [17.9689, 79.5941],
  visakhapatnam: [17.6868, 83.2185],
  vijayawada: [16.5062, 80.648],
  kolkata: [22.5726, 88.3639],
  siliguri: [26.7271, 88.3953],
  ahmedabad: [23.0225, 72.5714],
  surat: [21.1702, 72.8311],
  vadodara: [22.3072, 73.1812],
  jaipur: [26.9124, 75.7873],
  udaipur: [24.5854, 73.7125],
  jodhpur: [26.2389, 73.0243],
  lucknow: [26.8467, 80.9462],
  varanasi: [25.3176, 82.9739],
  kanpur: [26.4499, 80.3319],
  agra: [27.1767, 78.0081],
  patna: [25.5941, 85.1376],
  bhopal: [23.2599, 77.4126],
  indore: [22.7196, 75.8577],
  raipur: [21.2514, 81.6296],
  ranchi: [23.3441, 85.3096],
  bhubaneswar: [20.2961, 85.8245],
  guwahati: [26.1445, 91.7362],
  kochi: [9.9312, 76.2673],
  thiruvananthapuram: [8.5241, 76.9366],
  chandigarh: [30.7333, 76.7794],
  ludhiana: [30.901, 75.8573],
  amritsar: [31.634, 74.8723],
  dehradun: [30.3165, 78.0322],
  shimla: [31.1048, 77.1734],
  srinagar: [34.0837, 74.7973],
  jammu: [32.7266, 74.857],
  panaji: [15.4909, 73.8278],
  imphal: [24.817, 93.9368],
  shillong: [25.5788, 91.8933],
  aizawl: [23.7271, 92.7176],
  kohima: [25.6751, 94.1086],
  gangtok: [27.3389, 88.6065],
  agartala: [23.8315, 91.2868],
  itanagar: [27.0844, 93.6053],
  // State centroids
  maharashtra: [19.6633, 75.3],
  karnataka: [15.3173, 75.7139],
  'tamil nadu': [11.1271, 78.6569],
  telangana: [18.1124, 79.0193],
  'andhra pradesh': [15.9129, 79.74],
  'west bengal': [22.9868, 87.855],
  gujarat: [22.2587, 71.1924],
  rajasthan: [27.0238, 74.2179],
  'uttar pradesh': [26.8467, 80.9462],
  bihar: [25.0961, 85.3131],
  'madhya pradesh': [22.9734, 78.6569],
  chhattisgarh: [21.2787, 81.8661],
  jharkhand: [23.6102, 85.2799],
  odisha: [20.9517, 85.0985],
  assam: [26.2006, 92.9376],
  kerala: [10.8505, 76.2711],
  punjab: [31.1471, 75.3412],
  haryana: [29.0588, 76.0856],
  uttarakhand: [30.0668, 79.0193],
  'himachal pradesh': [31.1048, 77.1734],
  'jammu and kashmir': [33.7782, 76.5762],
  goa: [15.2993, 74.124],
  manipur: [24.6637, 93.9063],
  meghalaya: [25.467, 91.3662],
  mizoram: [23.1645, 92.9376],
  nagaland: [26.1584, 94.5624],
  sikkim: [27.533, 88.5122],
  tripura: [23.9408, 91.9882],
  'arunachal pradesh': [28.218, 94.7278],
};

function resolveIndianCoordinates(city, state, rawLat, rawLng) {
  const hasExplicit = rawLat !== undefined && rawLat !== null && String(rawLat).trim() !== ''
    && rawLng !== undefined && rawLng !== null && String(rawLng).trim() !== '';
  if (hasExplicit) {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 38 && lng >= 67 && lng <= 98) {
      return { latitude: lat, longitude: lng };
    }
  }
  const cityKey = String(city || '').trim().toLowerCase();
  const stateKey = String(state || '').trim().toLowerCase();
  const hit = INDIA_LOCATION_COORDS[cityKey] || INDIA_LOCATION_COORDS[stateKey];
  if (hit) return { latitude: hit[0], longitude: hit[1] };
  return { latitude: 21.1458, longitude: 79.0882 };
}

// Public NGO directory (no login required)
router.get('/', (req, res) => {
  const q = sanitizeText(req.query.q || '', 120).toLowerCase();
  const category = sanitizeText(req.query.category || '', 60);
  const city = sanitizeText(req.query.city || '', 60);
  const state = sanitizeText(req.query.state || '', 80);
  const status = sanitizeText(req.query.status || '', 60);

  let sql = `
    SELECT n.*,
      (SELECT COUNT(*) FROM campaigns c WHERE c.ngo_id = n.id AND c.status = 'Active') AS active_campaigns_count,
      (SELECT COALESCE(SUM(c.amount_collected), 0) FROM campaigns c WHERE c.ngo_id = n.id) AS total_funds_collected,
      (SELECT COALESCE(SUM(u.spent_amount), 0) FROM fund_utilisation_reports u WHERE u.ngo_id = n.id) AS total_reported_spent,
      (SELECT COUNT(*) FROM activities a WHERE a.ngo_id = n.id AND a.review_status = 'Approved') AS approved_activities_count,
      (SELECT COUNT(*) FROM evidence_records e WHERE e.ngo_id = n.id) AS evidence_count,
      (SELECT COUNT(*) FROM impact_reports ir WHERE ir.ngo_id = n.id) AS impact_reports_count
    FROM ngos n
    WHERE 1=1
  `;
  const params = [];

  if (q) {
    sql += ` AND (LOWER(n.name) LIKE ? OR LOWER(n.mission) LIKE ? OR LOWER(n.city) LIKE ? OR LOWER(n.state) LIKE ? OR LOWER(n.cause_category) LIKE ?)`;
    const pat = `%${q}%`;
    params.push(pat, pat, pat, pat, pat);
  }
  if (category && category !== 'All') {
    sql += ' AND LOWER(n.cause_category) = LOWER(?)';
    params.push(category);
  }
  if (city && city !== 'All') {
    sql += ' AND LOWER(n.city) LIKE LOWER(?)';
    params.push(`%${city}%`);
  }
  if (state && state !== 'All') {
    sql += ' AND LOWER(n.state) = LOWER(?)';
    params.push(state);
  }
  if (status && status !== 'All') {
    sql += ' AND n.verification_status = ?';
    params.push(status);
  }

  sql += ` ORDER BY CASE WHEN n.verification_status = 'Verified' THEN 0 ELSE 1 END, n.created_at DESC`;

  const ngos = db.all(sql, params).map((n) => ({
    ...n,
    remaining_funds: Math.max(0, Number(n.total_funds_collected || 0) - Number(n.total_reported_spent || 0)),
    is_verified: n.verification_status === 'Verified',
    verification_badge_note: n.verification_status === 'Verified'
      ? 'Reviewed by SevaSetu Admin (Not a government endorsement)'
      : 'Unverified / Under Review — Exercise due diligence'
  }));

  const summary = db.get(`
    SELECT
      (SELECT COUNT(*) FROM ngos) AS total_enrolled_ngos,
      (SELECT COUNT(*) FROM ngos WHERE verification_status = 'Verified') AS verified_ngos,
      (SELECT COUNT(DISTINCT state) FROM ngos) AS states_covered,
      (SELECT COUNT(*) FROM users WHERE role = 'volunteer') AS total_volunteers,
      (SELECT COUNT(*) FROM users WHERE role = 'donor') AS total_donors,
      (SELECT COUNT(*) FROM users WHERE role = 'beneficiary') AS total_beneficiaries,
      (SELECT COUNT(*) FROM campaigns WHERE status = 'Active') AS active_campaigns
  `);

  res.json({ ngos, total: ngos.length, platform_summary: summary });
});

// NGOs owned by current ngo_admin
router.get('/mine', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const ngos = req.user.role === 'super_admin'
    ? db.all('SELECT * FROM ngos ORDER BY created_at DESC')
    : db.all('SELECT * FROM ngos WHERE owner_user_id = ? ORDER BY created_at DESC', [req.user.id]);
  res.json({ ngos });
});

// Register a new NGO (never auto-verifies!)
router.post('/', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const name = sanitizeText(req.body.name, 160);
  const tagline = sanitizeText(req.body.tagline, 200);
  const mission = sanitizeText(req.body.mission, 2000);
  const causeCategory = sanitizeText(req.body.cause_category, 80);
  const registrationNumber = sanitizeText(req.body.registration_number, 100);
  const darpanId = sanitizeText(req.body.darpan_id, 100);
  const mcaCin = sanitizeText(req.body.mca_cin, 100);
  const pan80gStatus = sanitizeText(req.body.pan_80g_status || 'Not Provided', 100);
  const city = sanitizeText(req.body.city, 80);
  const state = sanitizeText(req.body.state, 80);
  const address = sanitizeText(req.body.address, 240);
  const foundedYear = Number(req.body.founded_year) || null;
  const website = sanitizeText(req.body.website, 200);
  const contactEmail = sanitizeText(req.body.contact_email || req.user.email, 160);
  const contactPhone = sanitizeText(req.body.contact_phone || req.user.phone, 24);
  const upiId = sanitizeText(req.body.upi_id, 100);
  const annualBudget = parseNonNegativeNumber(req.body.annual_budget_inr, 0);
  const { latitude, longitude } = resolveIndianCoordinates(city, state, req.body.latitude, req.body.longitude);

  if (!name || !mission || !causeCategory || !city || !state) {
    return res.status(400).json({ error: 'Name, mission, cause category, city, and state are required.' });
  }
  if (annualBudget === null) {
    return res.status(400).json({ error: 'Annual budget must be a non-negative number.' });
  }

  let slug = slugify(name) || `ngo-${Date.now()}`;
  const slugConflict = db.get('SELECT id FROM ngos WHERE slug = ?', [slug]);
  if (slugConflict) slug = `${slug}-${Date.now().toString().slice(-4)}`;

  const info = db.run(
    `INSERT INTO ngos (
      owner_user_id, name, slug, tagline, mission, cause_category, registration_number, darpan_id, mca_cin,
      pan_80g_status, verification_status, city, state, address, latitude, longitude, founded_year,
      website, contact_email, contact_phone, upi_id, annual_budget_inr
    ) VALUES (?,?,?,?,?,?,?,?,?,?,'Not Submitted',?,?,?,?,?,?,?,?,?,?,?)`,
    [
      req.user.id, name, slug, tagline, mission, causeCategory, registrationNumber, darpanId, mcaCin,
      pan80gStatus, city, state, address, latitude, longitude, foundedYear,
      website, contactEmail, contactPhone, upiId, annualBudget
    ]
  );

  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'NGO_CREATED', 'ngo', ngo.id, { name: ngo.name });
  emitLiveEvent('ngo_registered', { ngo_id: ngo.id, name: ngo.name, state: ngo.state });
  res.status(201).json({ ngo });
});

router.get('/:id/scorecard', (req, res) => {
  const scorecard = computeNgoScorecard(Number(req.params.id));
  if (!scorecard) return res.status(404).json({ error: 'NGO not found.' });
  res.json({ scorecard });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [id]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });

  const campaigns = db.all('SELECT * FROM campaigns WHERE ngo_id = ? ORDER BY created_at DESC', [id]);
  const activities = db.all('SELECT * FROM activities WHERE ngo_id = ? ORDER BY activity_date DESC', [id]);
  const documents = db.all('SELECT id, doc_type, title, review_status, reviewer_notes, created_at FROM ngo_documents WHERE ngo_id = ? ORDER BY created_at DESC', [id]);
  const impactReports = db.all('SELECT * FROM impact_reports WHERE ngo_id = ? ORDER BY published_at DESC', [id]);
  const verificationHistory = db.all('SELECT previous_status, new_status, notes, created_at FROM verification_history WHERE ngo_id = ? ORDER BY created_at DESC', [id]);
  const feedback = db.all("SELECT id, author_name, author_role, rating, comment, created_at FROM feedback WHERE ngo_id = ? AND moderation_status = 'Published' ORDER BY created_at DESC", [id]);
  const scorecard = computeNgoScorecard(id);
  let leadership = [];
  try { leadership = JSON.parse(ngo.leadership_json || '[]'); } catch { leadership = []; }
  if (!leadership.length) {
    leadership = [{ name: 'Authorised Governing Trustee', role: 'Trustee / Managing Secretary', note: 'Disclosed during NGO onboarding' }];
  }

  res.json({
    ngo: {
      ...ngo,
      is_verified: ngo.verification_status === 'Verified',
      leadership,
      financial_breakdown: {
        program_allocation_pct: Number(ngo.program_allocation_pct ?? 85),
        admin_overhead_pct: Number(ngo.admin_overhead_pct ?? 10),
        fundraising_pct: Number(ngo.fundraising_pct ?? 5)
      }
    },
    campaigns,
    activities,
    documents,
    impact_reports: impactReports,
    verification_history: verificationHistory,
    feedback,
    scorecard
  });
});

router.put('/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [id]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });

  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only update your own organisation profile.' });
  }

  const name = sanitizeText(req.body.name || ngo.name, 160);
  const tagline = sanitizeText(req.body.tagline ?? ngo.tagline, 200);
  const mission = sanitizeText(req.body.mission || ngo.mission, 2000);
  const causeCategory = sanitizeText(req.body.cause_category || ngo.cause_category, 80);
  const registrationNumber = sanitizeText(req.body.registration_number ?? ngo.registration_number, 100);
  const darpanId = sanitizeText(req.body.darpan_id ?? ngo.darpan_id, 100);
  const mcaCin = sanitizeText(req.body.mca_cin ?? ngo.mca_cin, 100);
  const pan80gStatus = sanitizeText(req.body.pan_80g_status ?? ngo.pan_80g_status, 100);
  const city = sanitizeText(req.body.city || ngo.city, 80);
  const state = sanitizeText(req.body.state || ngo.state, 80);
  const address = sanitizeText(req.body.address ?? ngo.address, 240);
  const website = sanitizeText(req.body.website ?? ngo.website, 200);
  const contactEmail = sanitizeText(req.body.contact_email ?? ngo.contact_email, 160);
  const contactPhone = sanitizeText(req.body.contact_phone ?? ngo.contact_phone, 24);
  const upiId = sanitizeText(req.body.upi_id ?? ngo.upi_id, 100);

  db.run(
    `UPDATE ngos SET name=?, tagline=?, mission=?, cause_category=?, registration_number=?, darpan_id=?, mca_cin=?,
      pan_80g_status=?, city=?, state=?, address=?, website=?, contact_email=?, contact_phone=?, upi_id=?,
      updated_at=datetime('now') WHERE id=?`,
    [name, tagline, mission, causeCategory, registrationNumber, darpanId, mcaCin, pan80gStatus, city, state, address, website, contactEmail, contactPhone, upiId, id]
  );

  const updated = db.get('SELECT * FROM ngos WHERE id = ?', [id]);
  recordAuditLog(req, 'NGO_UPDATED', 'ngo', id, { name: updated.name });
  res.json({ ngo: updated });
});

module.exports = router;
