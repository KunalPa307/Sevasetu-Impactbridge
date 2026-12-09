const express = require('express');
const crypto = require('crypto');
const db = require('../config/db');
const { requireAuth, optionalAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { handlePrivateUpload } = require('../middleware/upload');
const { sanitizeText, maskPhone } = require('../middleware/validate');
const { emitLiveEvent } = require('../services/liveEvents');

const router = express.Router();

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const OFFICIAL_HELPLINES = [
  { service: 'National Emergency Response (Police / Fire / Rescue)', number: '112', availability: '24x7 Official Government Helpline' },
  { service: 'Ambulance / Medical Emergency', number: '108', availability: '24x7 Official State Emergency Medical Service' },
  { service: 'Women Helpline (Domestic & Public Safety)', number: '181 / 1091', availability: '24x7 Official Helpline' },
  { service: 'Childline India (Child Protection)', number: '1098', availability: '24x7 Official Helpline' },
  { service: 'Disaster Management Helpline (NDMA)', number: '1078', availability: 'Official Disaster Support' },
  { service: 'Mental Health Helpline (Tele-MANAS)', number: '14416', availability: '24x7 Ministry of Health Helpline' }
];

router.get('/helplines', (_req, res) => {
  res.json({
    helplines: OFFICIAL_HELPLINES,
    safety_notice: 'SevaSetu SOS connects you to local verified NGOs on the platform and is NOT a 24/7 statutory emergency dispatch service. In life-threatening situations, call 112 or 108 immediately.'
  });
});

// Submit Emergency SOS (strictly requires disclaimer acknowledgement & explicit location consent for GPS coords)
router.post('/', optionalAuth, handlePrivateUpload('photo'), (req, res) => {
  const category = sanitizeText(req.body.category, 60);
  const validCategories = ['Medical Emergency', 'Food Emergency', 'Shelter', 'Women Safety', 'Child Protection', 'Disaster Assistance'];
  if (!validCategories.includes(category)) {
    return res.status(400).json({ error: 'Please select a valid emergency category.' });
  }

  const disclaimerAck = req.body.disclaimer_acknowledged === true || req.body.disclaimer_acknowledged === 'true' || req.body.disclaimer_acknowledged === '1' || req.body.disclaimer_acknowledged === 1;
  if (!disclaimerAck) {
    return res.status(400).json({ error: 'You must acknowledge the emergency services disclaimer before submitting.' });
  }

  const reporterName = sanitizeText(req.body.reporter_name || req.user?.name || 'Citizen Reporter', 100);
  const rawPhone = sanitizeText(req.body.contact_phone || req.user?.phone || '', 24);
  const description = sanitizeText(req.body.description, 1500);
  const city = sanitizeText(req.body.city, 80);
  const area = sanitizeText(req.body.area, 120);
  const locationConsent = req.body.location_consent === true || req.body.location_consent === 'true' || req.body.location_consent === '1' || req.body.location_consent === 1;
  const latitude = locationConsent && Number.isFinite(Number(req.body.latitude)) ? Number(req.body.latitude) : null;
  const longitude = locationConsent && Number.isFinite(Number(req.body.longitude)) ? Number(req.body.longitude) : null;

  if (!rawPhone || rawPhone.length < 6 || !description || !city) {
    return res.status(400).json({ error: 'Contact number, city, and emergency description are required.' });
  }

  // Find nearby verified NGO using Haversine GPS distance when coordinates are provided, else city match
  const verifiedNgos = db.all("SELECT id, owner_user_id, name, contact_phone, city, latitude, longitude FROM ngos WHERE verification_status = 'Verified'");
  let assignedNgo = null;
  let distanceKm = null;

  if (latitude !== null && longitude !== null && verifiedNgos.length) {
    const ranked = verifiedNgos
      .filter((n) => Number.isFinite(Number(n.latitude)) && Number.isFinite(Number(n.longitude)))
      .map((n) => ({ ngo: n, dist: haversineKm(latitude, longitude, Number(n.latitude), Number(n.longitude)) }))
      .sort((a, b) => a.dist - b.dist);
    if (ranked.length) {
      assignedNgo = ranked[0].ngo;
      distanceKm = Number(ranked[0].dist.toFixed(1));
    }
  }
  if (!assignedNgo) {
    assignedNgo = verifiedNgos.find((n) => (n.city || '').toLowerCase() === city.toLowerCase()) || verifiedNgos[0] || null;
  }

  const sosCode = `SOS-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
  const photoPath = req.file ? `/api/private-uploads/${req.file.filename}` : null;
  const initialStatus = assignedNgo ? 'Assigned' : 'Submitted';

  const info = db.run(
    `INSERT INTO sos_emergencies (
      sos_code, reporter_user_id, reporter_name, contact_phone_masked, category, description, city, area,
      location_consent, latitude, longitude, photo_path, assigned_ngo_id, status, disclaimer_acknowledged
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
    [
      sosCode, req.user?.id || null, reporterName, maskPhone(rawPhone), category, description, city, area,
      locationConsent ? 1 : 0, latitude, longitude, photoPath, assignedNgo?.id || null, initialStatus
    ]
  );

  if (assignedNgo) {
    db.run(
      'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
      [assignedNgo.owner_user_id, `URGENT SOS ${sosCode}: ${category}`, `Reported in ${city}${area ? ' (' + area + ')' : ''}. Check NGO Dashboard immediately.`, 'sos', '/pages/dashboard-ngo.html']
    );
  }

  const created = db.get('SELECT id, sos_code, category, city, area, status, assigned_ngo_id, created_at FROM sos_emergencies WHERE id = ?', [info.lastInsertRowid]);
  recordAuditLog(req, 'SOS_SUBMITTED', 'sos_emergency', created.id, { sosCode, category, city });
  emitLiveEvent('sos_submitted', { sos_code: sosCode, category, city, assigned_ngo_name: assignedNgo?.name || null });

  res.status(201).json({
    sos: created,
    assigned_ngo_name: assignedNgo?.name || null,
    distance_km: distanceKm,
    helplines: OFFICIAL_HELPLINES,
    safety_notice: 'Your SOS code is saved. Remember: for immediate life-threatening emergencies, please dial 112 or 108 directly.'
  });
});

// Track by SOS code (returns only non-sensitive status metadata)
router.get('/track/:code', (req, res) => {
  const code = sanitizeText(req.params.code, 40).toUpperCase();
  const sos = db.get(`
    SELECT s.sos_code, s.category, s.city, s.area, s.status, s.response_notes, s.created_at, s.updated_at,
           n.name AS assigned_ngo_name, n.contact_phone AS assigned_ngo_phone
    FROM sos_emergencies s
    LEFT JOIN ngos n ON n.id = s.assigned_ngo_id
    WHERE UPPER(s.sos_code) = ?
  `, [code]);

  if (!sos) return res.status(404).json({ error: 'SOS ticket code not found.' });
  res.json({ sos });
});

router.get('/my', requireAuth, (req, res) => {
  const list = db.all(`
    SELECT s.*, n.name AS assigned_ngo_name
    FROM sos_emergencies s LEFT JOIN ngos n ON n.id = s.assigned_ngo_id
    WHERE s.reporter_user_id = ? ORDER BY s.created_at DESC
  `, [req.user.id]);
  res.json({ emergencies: list });
});

router.get('/manage', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  let sql = `
    SELECT s.*, n.name AS assigned_ngo_name
    FROM sos_emergencies s LEFT JOIN ngos n ON n.id = s.assigned_ngo_id
  `;
  const params = [];
  if (req.user.role !== 'super_admin') {
    sql += ' WHERE n.owner_user_id = ?';
    params.push(req.user.id);
  }
  sql += ' ORDER BY s.created_at DESC';
  res.json({ emergencies: db.all(sql, params) });
});

router.put('/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const sos = db.get('SELECT s.*, n.owner_user_id FROM sos_emergencies s LEFT JOIN ngos n ON n.id = s.assigned_ngo_id WHERE s.id = ?', [id]);
  if (!sos) return res.status(404).json({ error: 'SOS record not found.' });
  if (req.user.role !== 'super_admin' && sos.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const validStatuses = ['Submitted', 'Assigned', 'In Progress', 'Resolved', 'Unable to Assist'];
  const status = validStatuses.includes(req.body.status) ? req.body.status : sos.status;
  const responseNotes = sanitizeText(req.body.response_notes ?? sos.response_notes, 1000);

  db.run(
    `UPDATE sos_emergencies SET status = ?, response_notes = ?, updated_at = datetime('now') WHERE id = ?`,
    [status, responseNotes, id]
  );

  if (sos.reporter_user_id) {
    db.run(
      'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
      [sos.reporter_user_id, `SOS ${sos.sos_code}: ${status}`, responseNotes || `Status updated to ${status}`, 'sos', '/pages/i-need-help.html']
    );
  }
  recordAuditLog(req, 'SOS_UPDATED', 'sos_emergency', id, { status });
  res.json({ sos: db.get('SELECT * FROM sos_emergencies WHERE id = ?', [id]) });
});

module.exports = router;
