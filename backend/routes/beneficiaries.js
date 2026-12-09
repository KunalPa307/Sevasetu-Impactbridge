const express = require('express');
const crypto = require('crypto');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { handlePrivateUpload } = require('../middleware/upload');
const { sanitizeText } = require('../middleware/validate');

const router = express.Router();

const CATEGORY_TO_CAUSE = {
  'Education': 'Education',
  'Medical assistance': 'Healthcare',
  'Food': 'Food distribution',
  'Shelter': 'Disaster relief',
  'Financial support': 'Women empowerment',
  'Disaster relief': 'Disaster relief',
  'Other support': ''
};

// Beneficiary submits an assistance request (consent required, supporting doc stored privately)
router.post('/', requireAuth, requireRole('beneficiary', 'super_admin'), handlePrivateUpload('document'), (req, res) => {
  const category = sanitizeText(req.body.category, 60);
  const title = sanitizeText(req.body.title, 180);
  const description = sanitizeText(req.body.description, 2500);
  const city = sanitizeText(req.body.city, 80);
  const state = sanitizeText(req.body.state, 80);
  const urgency = ['Normal', 'High', 'Urgent'].includes(req.body.urgency) ? req.body.urgency : 'Normal';
  const consentGiven = req.body.consent_given === true || req.body.consent_given === 'true' || req.body.consent_given === '1' || req.body.consent_given === 1;
  const preferredNgoId = Number(req.body.ngo_id) || null;

  if (!consentGiven) {
    return res.status(400).json({ error: 'Explicit privacy consent is required before storing an assistance request.' });
  }
  if (!category || !title || !description || !city || !state) {
    return res.status(400).json({ error: 'Category, title, description, city, and state are required.' });
  }

  // Auto-suggest/match with a verified NGO in matching cause/city if none explicitly chosen
  let matchedNgo = null;
  if (preferredNgoId) {
    matchedNgo = db.get("SELECT id, owner_user_id, name FROM ngos WHERE id = ? AND verification_status = 'Verified'", [preferredNgoId]);
  }
  if (!matchedNgo) {
    const mappedCause = CATEGORY_TO_CAUSE[category] || category;
    matchedNgo = db.get(
      `SELECT id, owner_user_id, name FROM ngos
       WHERE verification_status = 'Verified'
       ORDER BY (CASE WHEN LOWER(city) = LOWER(?) THEN 0 ELSE 1 END),
                (CASE WHEN LOWER(cause_category) = LOWER(?) THEN 0 ELSE 1 END)
       LIMIT 1`,
      [city, mappedCause]
    );
  }

  const requestCode = `HELP-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
  const initialStatus = matchedNgo ? 'Matched with NGO' : 'Submitted';
  const docPath = req.file ? `/api/private-uploads/${req.file.filename}` : null;

  const info = db.run(
    `INSERT INTO beneficiary_requests (request_code, beneficiary_user_id, matched_ngo_id, category, title, description, city, state, urgency, consent_given, supporting_doc_path, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [requestCode, req.user.id, matchedNgo?.id || null, category, title, description, city, state, urgency, 1, docPath, initialStatus]
  );

  if (matchedNgo) {
    db.run(
      'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
      [matchedNgo.owner_user_id, `Assistance Request ${requestCode}`, `New ${category} request in ${city}, ${state}.`, 'assistance', '/pages/dashboard-ngo.html']
    );
  }

  const created = db.get('SELECT * FROM beneficiary_requests WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'ASSISTANCE_REQUEST_CREATED', 'beneficiary_request', created.id, { category, urgency });
  res.status(201).json({ request: created, matched_ngo_name: matchedNgo?.name || null });
});

// Beneficiary views ONLY their own requests
router.get('/my', requireAuth, requireRole('beneficiary', 'super_admin'), (req, res) => {
  const requests = db.all(`
    SELECT br.*, n.name AS matched_ngo_name, n.contact_email AS matched_ngo_email, n.verification_status AS matched_ngo_verification
    FROM beneficiary_requests br
    LEFT JOIN ngos n ON n.id = br.matched_ngo_id
    WHERE br.beneficiary_user_id = ?
    ORDER BY br.created_at DESC
  `, [req.user.id]);
  res.json({ requests });
});

// NGO Admin / Super Admin inbox (strictly restricted to authorized roles)
router.get('/inbox', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  let sql = `
    SELECT br.id, br.request_code, br.category, br.title, br.description, br.city, br.state,
           br.urgency, br.status, br.ngo_response, br.matched_ngo_id, br.created_at, br.updated_at,
           u.name AS beneficiary_name, n.name AS matched_ngo_name
    FROM beneficiary_requests br
    JOIN users u ON u.id = br.beneficiary_user_id
    LEFT JOIN ngos n ON n.id = br.matched_ngo_id
  `;
  const params = [];
  if (req.user.role !== 'super_admin') {
    sql += ' WHERE n.owner_user_id = ? OR br.matched_ngo_id IS NULL';
    params.push(req.user.id);
  }
  sql += ' ORDER BY br.created_at DESC';
  res.json({ requests: db.all(sql, params) });
});

router.put('/:id', requireAuth, requireRole('ngo_admin', 'super_admin', 'beneficiary'), (req, res) => {
  const id = Number(req.params.id);
  const br = db.get(`
    SELECT br.*, n.owner_user_id AS ngo_owner_id
    FROM beneficiary_requests br LEFT JOIN ngos n ON n.id = br.matched_ngo_id
    WHERE br.id = ?
  `, [id]);
  if (!br) return res.status(404).json({ error: 'Assistance request not found.' });

  if (req.user.role === 'beneficiary') {
    if (br.beneficiary_user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden.' });
    // Beneficiary can only close their own request
    if (req.body.status === 'Closed') {
      db.run("UPDATE beneficiary_requests SET status = 'Closed', updated_at = datetime('now') WHERE id = ?", [id]);
    }
    return res.json({ request: db.get('SELECT * FROM beneficiary_requests WHERE id = ?', [id]) });
  }

  if (req.user.role === 'ngo_admin' && br.matched_ngo_id && br.ngo_owner_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only update requests matched to your NGO.' });
  }

  const allowedStatuses = ['Submitted', 'Under Review', 'Matched with NGO', 'Assistance Approved', 'Assistance Provided', 'Rejected', 'Closed'];
  const status = allowedStatuses.includes(req.body.status) ? req.body.status : br.status;
  const ngoResponse = sanitizeText(req.body.ngo_response ?? br.ngo_response, 1200);
  const matchedNgoId = req.body.matched_ngo_id ? Number(req.body.matched_ngo_id) : br.matched_ngo_id;

  db.run(
    `UPDATE beneficiary_requests SET status=?, ngo_response=?, matched_ngo_id=?, updated_at=datetime('now') WHERE id=?`,
    [status, ngoResponse, matchedNgoId, id]
  );

  db.run(
    'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
    [br.beneficiary_user_id, `Request ${br.request_code}: ${status}`, ngoResponse || `Status updated to ${status}.`, 'assistance', '/pages/dashboard-beneficiary.html']
  );

  recordAuditLog(req, 'ASSISTANCE_REQUEST_UPDATED', 'beneficiary_request', id, { status });
  res.json({ request: db.get('SELECT * FROM beneficiary_requests WHERE id = ?', [id]) });
});

module.exports = router;
