const express = require('express');
const os = require('os');
const QRCode = require('qrcode');
const db = require('../config/db');
const env = require('../config/env');
const { requireAuth, optionalAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { sanitizeText } = require('../middleware/validate');

const router = express.Router();

function getLanIpv4() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

router.get('/network-info', (req, res) => {
  const lanIp = getLanIpv4();
  const reqHost = req.headers.host || `localhost:${env.PORT}`;
  const isLocal = reqHost.startsWith('localhost') || reqHost.startsWith('127.0.0.1');
  const scanOrigin = (isLocal && lanIp) ? `http://${lanIp}:${env.PORT}` : `${req.protocol}://${reqHost}`;
  res.json({
    lan_ip: lanIp,
    port: env.PORT,
    scan_origin: scanOrigin
  });
});

// Standard ISO/IEC 18004 scannable QR SVG generator
router.get('/qr', async (req, res) => {
  const text = sanitizeText(req.query.text || '', 800);
  if (!text) return res.status(400).json({ error: 'Query parameter text is required.' });
  try {
    const svg = await QRCode.toString(text, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 210,
      color: { dark: '#14213D', light: '#FFFFFF' }
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(svg);
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

// 1. Events Calendar
router.get('/events', (req, res) => {
  const city = sanitizeText(req.query.city || '', 80);
  const type = sanitizeText(req.query.type || '', 60);
  let sql = `SELECT e.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status FROM events e JOIN ngos n ON n.id = e.ngo_id WHERE 1=1`;
  const params = [];
  if (city && city !== 'All') { sql += ' AND LOWER(e.city) LIKE LOWER(?)'; params.push(`%${city}%`); }
  if (type && type !== 'All') { sql += ' AND e.event_type = ?'; params.push(type); }
  sql += ' ORDER BY e.event_date ASC';
  res.json({ events: db.all(sql, params) });
});

router.post('/events', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const title = sanitizeText(req.body.title, 180);
  const description = sanitizeText(req.body.description, 1500);
  const eventType = ['NGO Activity', 'Volunteer Drive', 'Fundraising Event', 'Community Programme'].includes(req.body.event_type)
    ? req.body.event_type
    : 'Community Programme';
  const eventDate = sanitizeText(req.body.event_date, 30);
  const city = sanitizeText(req.body.city || ngo.city, 80);
  const venue = sanitizeText(req.body.venue, 200);

  if (!title || !description || !eventDate) {
    return res.status(400).json({ error: 'Title, description, and event date are required.' });
  }
  const info = db.run(
    `INSERT INTO events (ngo_id, title, description, event_type, event_date, city, venue) VALUES (?,?,?,?,?,?,?)`,
    [ngoId, title, description, eventType, eventDate, city, venue]
  );
  res.status(201).json({ event: db.get('SELECT * FROM events WHERE id = ?', [info.lastInsertRowid]) });
});

// 2. NGO Collaboration Portal
router.get('/collaborations', (_req, res) => {
  const items = db.all(`
    SELECT cl.*, n.name AS ngo_name, n.city AS ngo_city, n.verification_status
    FROM collaborations cl JOIN ngos n ON n.id = cl.ngo_id
    ORDER BY cl.created_at DESC
  `).map((row) => {
    let interested = [];
    try { interested = JSON.parse(row.interested_ngo_ids || '[]'); } catch { interested = []; }
    return { ...row, interested_ngo_ids_list: interested };
  });
  res.json({ collaborations: items });
});

router.post('/collaborations', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden.' });

  const title = sanitizeText(req.body.title, 180);
  const causeCategory = sanitizeText(req.body.cause_category || ngo.cause_category, 80);
  const collaborationType = ['Joint Activity', 'Shared Volunteers', 'Resource Sharing', 'Disaster Coordination'].includes(req.body.collaboration_type)
    ? req.body.collaboration_type
    : 'Joint Activity';
  const description = sanitizeText(req.body.description, 2000);
  const city = sanitizeText(req.body.city || ngo.city, 80);

  if (!title || !description) return res.status(400).json({ error: 'Title and description required.' });

  const info = db.run(
    `INSERT INTO collaborations (ngo_id, title, cause_category, collaboration_type, description, city) VALUES (?,?,?,?,?,?)`,
    [ngoId, title, causeCategory, collaborationType, description, city]
  );
  res.status(201).json({ collaboration: db.get('SELECT * FROM collaborations WHERE id = ?', [info.lastInsertRowid]) });
});

router.post('/collaborations/:id/express-interest', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const partnerNgoId = Number(req.body.ngo_id);
  const collab = db.get('SELECT cl.*, n.owner_user_id FROM collaborations cl JOIN ngos n ON n.id = cl.ngo_id WHERE cl.id = ?', [id]);
  if (!collab) return res.status(404).json({ error: 'Collaboration post not found.' });
  const partner = db.get('SELECT * FROM ngos WHERE id = ?', [partnerNgoId]);
  if (!partner) return res.status(404).json({ error: 'Partner NGO not found.' });
  if (req.user.role !== 'super_admin' && partner.owner_user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden.' });

  let interested = [];
  try { interested = JSON.parse(collab.interested_ngo_ids || '[]'); } catch { interested = []; }
  if (!interested.includes(partnerNgoId)) interested.push(partnerNgoId);

  db.run('UPDATE collaborations SET interested_ngo_ids = ? WHERE id = ?', [JSON.stringify(interested), id]);
  db.run(
    'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)',
    [collab.owner_user_id, 'NGO Collaboration Interest', `${partner.name} expressed interest in "${collab.title}".`, 'collaboration', '/pages/dashboard-ngo.html']
  );
  res.json({ interested_ngo_ids: interested });
});

// 3. Notifications
router.get('/notifications', requireAuth, (req, res) => {
  const items = db.all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30', [req.user.id]);
  const unreadCount = items.filter((n) => !n.is_read).length;
  res.json({ notifications: items, unread_count: unreadCount });
});

router.put('/notifications/read-all', requireAuth, (req, res) => {
  db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ message: 'All notifications marked read.' });
});

// 4. Community Feedback
router.get('/feedback', (req, res) => {
  const ngoId = Number(req.query.ngo_id) || null;
  let sql = `SELECT f.*, n.name AS ngo_name FROM feedback f JOIN ngos n ON n.id = f.ngo_id WHERE f.moderation_status = 'Published'`;
  const params = [];
  if (ngoId) { sql += ' AND f.ngo_id = ?'; params.push(ngoId); }
  sql += ' ORDER BY f.created_at DESC';
  res.json({ feedback: db.all(sql, params) });
});

router.post('/feedback', requireAuth, (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const rating = Number(req.body.rating);
  const comment = sanitizeText(req.body.comment, 1000);
  const isAnonymous = req.body.is_anonymous ? 1 : 0;

  if (!ngoId || !Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) {
    return res.status(400).json({ error: 'Valid NGO, rating (1-5), and comment are required.' });
  }
  const ngo = db.get('SELECT id FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });

  const roleLabels = { donor: 'Donor', volunteer: 'Volunteer', beneficiary: 'Beneficiary', ngo_admin: 'NGO Partner', super_admin: 'Admin' };
  const authorName = isAnonymous ? 'Anonymous Community Member' : req.user.name;

  const info = db.run(
    `INSERT INTO feedback (ngo_id, user_id, author_name, author_role, rating, comment, is_anonymous, moderation_status)
     VALUES (?,?,?,?,?,?,?,'Published')`,
    [ngoId, req.user.id, authorName, roleLabels[req.user.role] || 'Citizen', rating, comment, isAnonymous]
  );
  recordAuditLog(req, 'FEEDBACK_SUBMITTED', 'feedback', info.lastInsertRowid, { ngo_id: ngoId, rating });
  res.status(201).json({ feedback: db.get('SELECT * FROM feedback WHERE id = ?', [info.lastInsertRowid]) });
});

// 5. Saved Favourites (Donors / Users)
router.get('/saved', requireAuth, (req, res) => {
  const savedNgos = db.all(`
    SELECT n.*, s.created_at AS saved_at FROM saved_items s
    JOIN ngos n ON n.id = s.item_id
    WHERE s.user_id = ? AND s.item_type = 'ngo'
    ORDER BY s.created_at DESC
  `, [req.user.id]);

  const savedCampaigns = db.all(`
    SELECT c.*, n.name AS ngo_name, s.created_at AS saved_at FROM saved_items s
    JOIN campaigns c ON c.id = s.item_id
    JOIN ngos n ON n.id = c.ngo_id
    WHERE s.user_id = ? AND s.item_type = 'campaign'
    ORDER BY s.created_at DESC
  `, [req.user.id]);

  res.json({ saved_ngos: savedNgos, saved_campaigns: savedCampaigns });
});

router.post('/saved/toggle', requireAuth, (req, res) => {
  const itemType = ['ngo', 'campaign'].includes(req.body.item_type) ? req.body.item_type : null;
  const itemId = Number(req.body.item_id);
  if (!itemType || !itemId) return res.status(400).json({ error: 'Valid item_type and item_id required.' });

  const existing = db.get('SELECT id FROM saved_items WHERE user_id = ? AND item_type = ? AND item_id = ?', [req.user.id, itemType, itemId]);
  if (existing) {
    db.run('DELETE FROM saved_items WHERE id = ?', [existing.id]);
    return res.json({ saved: false });
  }
  db.run('INSERT INTO saved_items (user_id, item_type, item_id) VALUES (?,?,?)', [req.user.id, itemType, itemId]);
  res.json({ saved: true });
});

// 6. Government Schemes & Public Connectivity
router.get('/schemes', (req, res) => {
  const audience = sanitizeText(req.query.audience || '', 40);
  const category = sanitizeText(req.query.category || '', 60);
  let sql = 'SELECT * FROM government_schemes WHERE 1=1';
  const params = [];
  if (audience && audience !== 'All') {
    sql += " AND (audience = ? OR audience = 'Both')";
    params.push(audience);
  }
  if (category && category !== 'All') {
    sql += ' AND LOWER(category) LIKE LOWER(?)';
    params.push(`%${category}%`);
  }
  res.json({
    schemes: db.all(sql, params),
    disclaimer: 'Official scheme information links directly to Government of India portals. SevaSetu is an independent platform and does not certify scheme eligibility or claim official government endorsement.'
  });
});

// 7. Multilingual Assistant Query Endpoint (8 languages, grounded in live DB + official portals)
router.get('/assistant/config', (_req, res) => {
  res.json({ languages: db.all('SELECT * FROM assistant_configs ORDER BY id ASC') });
});

const LANG_INTENT_TEXT = {
  en: {
    sos: 'You can also open the "I Need Help / Emergency SOS" portal to alert nearby verified NGOs.',
    schemes: 'Here are official Government of India portals. Verify eligibility directly on each official portal (SevaSetu never certifies eligibility):',
    donate: 'To donate: open Campaigns or Donate, choose UPI or QR code (simulated test mode), and download your signed PDF receipt. Use Impact Tracker to track all 6 transparency stages.',
    volunteer: 'Open Volunteer Opportunities for skill-based NGO matching and attendance tracking.',
    ngo: 'Explore all connected NGOs without logging in on our Public Directory or All-NGO Transparency Ledger.'
  },
  hi: {
    sos: 'आप नजदीकी सत्यापित एनजीओ को सूचित करने के लिए "I Need Help / Emergency SOS" पोर्टल भी खोल सकते हैं।',
    schemes: 'यहाँ भारत सरकार के आधिकारिक पोर्टल हैं। कृपया पात्रता की जांच सीधे आधिकारिक वेबसाइट पर करें:',
    donate: 'दान करने के लिए Campaigns या Donate पेज खोलें, यूपीआई/QR चुनें और हस्ताक्षरित PDF रसीद डाउनलोड करें। Impact Tracker से 6 चरणों में उपयोग ट्रैक करें।',
    volunteer: 'कौशल-आधारित एनजीओ मिलान के लिए Volunteer Opportunities पेज देखें।',
    ngo: 'आप बिना लॉगिन किए Explore NGOs और Impact Tracker पर सभी जुड़े एनजीओ देख सकते हैं।'
  },
  mr: {
    sos: 'जवळच्या सत्यापित एनजीओना कळवण्यासाठी तुम्ही "I Need Help / Emergency SOS" पोर्टल उघडू शकता.',
    schemes: 'येथे भारत सरकारचे अधिकृत पोर्टल आहेत. कृपया अधिकृत पोर्टलवर पात्रता तपासा:',
    donate: 'देणगी देण्यासाठी Campaigns किंवा Donate उघडा, UPI/QR निवडा आणि स्वाक्षरी केलेली PDF पावती डाउनलोड करा. Impact Tracker वर सर्व टप्पे तपासा.',
    volunteer: 'कौशल्यानुसार स्वयंसेवा संधी पाहण्यासाठी Volunteer Opportunities उघडा.',
    ngo: 'लॉगिन न करता Explore NGOs आणि Impact Tracker वर सर्व नोंदणीकृत एनजीओ पहा.'
  },
  gu: {
    sos: 'નજીકના ચકાસાયેલ NGO ને જાણ કરવા માટે તમે "I Need Help / Emergency SOS" પોર્ટલ ખોલી શકો છો.',
    schemes: 'અહીં ભારત સરકારના સત્તાવાર પોર્ટલ છે. કૃપા કરીને સત્તાવાર સાઇટ પર પાત્રતા તપાસો:',
    donate: 'દાન કરવા માટે Campaigns અથવા Donate ખોલો, UPI/QR પસંદ કરો અને સહી કરેલી PDF રસીદ ડાઉનલોડ કરો.',
    volunteer: 'કૌશલ્ય આધારિત સ્વયંસેવા માટે Volunteer Opportunities જુઓ.',
    ngo: 'લોગિન વિના Explore NGOs પર તમામ જોડાયેલ NGOs જુઓ.'
  },
  ta: {
    sos: 'அருகிலுள்ள சரிபார்க்கப்பட்ட NGO-களை அணுக "I Need Help / Emergency SOS" பக்கத்தைத் திறக்கவும்.',
    schemes: 'அதிகாரப்பூர்வ இந்திய அரசு இணையதளங்கள் கீழே உள்ளன. தகுதியை நேரடியாகச் சரிபார்க்கவும்:',
    donate: 'நன்கொடை அளிக்க Campaigns அல்லது Donate பக்கத்தைத் திறந்து UPI/QR மூலம் கையொப்பமிட்ட PDF ரசீதைப் பெறவும்.',
    volunteer: 'திறன் அடிப்படையிலான தன்னார்வ வாய்ப்புகளுக்கு Volunteer Opportunities பார்க்கவும்.',
    ngo: 'உள்நுழையாமல் Explore NGOs பக்கத்தில் அனைத்து NGO-களையும் காணலாம்.'
  },
  te: {
    sos: 'సమీపంలోని ధృవీకరించబడిన NGOలను అప్రమత్తం చేయడానికి "I Need Help / Emergency SOS" పోర్టల్ తెరవండి.',
    schemes: 'అధికారిక భారత ప్రభుత్వ పోర్టల్స్ ఇక్కడ ఉన్నాయి. అర్హతను నేరుగా అధికారిక పోర్టల్‌లో తనిఖీ చేయండి:',
    donate: 'విరాళం ఇవ్వడానికి Campaigns లేదా Donate తెరిచి UPI/QR ద్వారా సంతకం చేసిన PDF రసీదును డౌన్‌లోడ్ చేయండి.',
    volunteer: 'నైపుణ్య ఆధారిత సేవ కోసం Volunteer Opportunities చూడండి.',
    ngo: 'లాగిన్ లేకుండా Explore NGOs వద్ద అన్ని NGOలను చూడవచ్చు.'
  },
  bn: {
    sos: 'নিকটবর্তী যাচাইকৃত এনজিওকে জানাতে "I Need Help / Emergency SOS" পোর্টাল খুলুন।',
    schemes: 'এখানে ভারত সরকারের অফিসিয়াল পোর্টাল রয়েছে। সরাসরি অফিসিয়াল সাইটে যোগ্যতা যাচাই করুন:',
    donate: 'অনুদান দিতে Campaigns বা Donate খুলুন, UPI/QR বেছে নিন এবং স্বাক্ষরিত PDF রসিদ ডাউনলোড করুন।',
    volunteer: 'দক্ষতাভিত্তিক স্বেচ্ছাসেবার জন্য Volunteer Opportunities দেখুন।',
    ngo: 'লগইন ছাড়াই Explore NGOs-এ সব এনজিও দেখুন।'
  },
  kn: {
    sos: 'ಹತ್ತಿರದ ಪರಿಶೀಲಿತ NGO ಗಳಿಗೆ ತಿಳಿಸಲು "I Need Help / Emergency SOS" ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ.',
    schemes: 'ಅಧಿಕೃತ ಭಾರತ ಸರ್ಕಾರದ ಪೋರ್ಟಲ್‌ಗಳು ಇಲ್ಲಿವೆ. ದಯವಿಟ್ಟು ಅಧಿಕೃತ ತಾಣದಲ್ಲಿ ಅರ್ಹತೆ ಪರಿಶೀಲಿಸಿ:',
    donate: 'ದೇಣಿಗೆ ನೀಡಲು Campaigns ಅಥವಾ Donate ತೆರೆದು UPI/QR ಮೂಲಕ ಸಹಿ ಮಾಡಿದ PDF ರಸೀದಿಯನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.',
    volunteer: 'ಕೌಶಲ್ಯ ಆಧಾರಿತ ಸ್ವಯಂಸೇವೆಗೆ Volunteer Opportunities ನೋಡಿ.',
    ngo: 'ಲಾಗಿನ್ ಇಲ್ಲದೆ Explore NGOs ನಲ್ಲಿ ಎಲ್ಲಾ NGO ಗಳನ್ನು ವೀಕ್ಷಿಸಿ.'
  }
};

router.post('/assistant/query', optionalAuth, (req, res) => {
  const query = sanitizeText(req.body.query || '', 500).toLowerCase();
  const lang = sanitizeText(req.body.language || 'en', 10);
  const config = db.get('SELECT * FROM assistant_configs WHERE language_code = ?', [lang])
    || db.get("SELECT * FROM assistant_configs WHERE language_code = 'en'");
  const i18n = LANG_INTENT_TEXT[config.language_code] || LANG_INTENT_TEXT.en;

  let reply = config.welcome_message;
  let links = [];
  let ngosFound = [];

  if (/emergency|sos|help|ambulance|police|danger|urgent|आपात|मदत|मदद|कટોકટી|அவசர|అత్యవసర|জরুরি|ತುರ್ತು/.test(query)) {
    reply = `${config.emergency_notice} ${i18n.sos}`;
    links = [
      { label: 'Open Emergency SOS Portal', url: '/pages/i-need-help.html' },
      { label: 'National Emergency 112 (Official)', url: 'https://ndma.gov.in/', external: true }
    ];
  } else if (/scheme|government|yojana|darpan|scholarship|ayushman|सरकारी|योजना|શિષ્યવૃત્તિ|திட்டம்|పథకం|প্রকল্প|ಯೋಜನೆ/.test(query)) {
    const schemes = db.all('SELECT name, official_portal_url, helpline FROM government_schemes LIMIT 4');
    reply = i18n.schemes;
    links = schemes.map((s) => ({ label: `${s.name} (Helpline: ${s.helpline || 'Portal'})`, url: s.official_portal_url, external: true }));
  } else if (/donat|upi|qr|track|receipt|दान|देणगी|દાન|நன்கொடை|విరాళం|অনুদান|ದೇಣಿಗೆ/.test(query)) {
    reply = i18n.donate;
    links = [
      { label: 'Explore Campaigns', url: '/pages/campaigns.html' },
      { label: 'Open Impact Tracker', url: '/pages/impact-tracker.html' }
    ];
  } else if (/volunteer|skill|opportunity|स्वयंसेवा|स्वयंसेवक|தன்னார்வ|వాలంటీర్|স্বেচ্ছাসেবক|ಸ್ವಯಂಸೇವಕ/.test(query)) {
    const opps = db.all('SELECT id, title, city FROM volunteer_opportunities WHERE status = "Open" LIMIT 3');
    reply = `${i18n.volunteer} (${opps.map((o) => `${o.title} - ${o.city}`).join('; ')})`;
    links = [
      { label: 'Browse Volunteer Opportunities', url: '/pages/volunteer-opportunities.html' },
      { label: 'Register as Volunteer', url: '/pages/volunteer-register.html' }
    ];
  } else if (/ngo|verify|trust|pune|mumbai|bengaluru|delhi|jaipur|ahmedabad|chennai|guwahati|varanasi|education|health|food|animal|women/.test(query)) {
    const cityMatch = ['pune', 'mumbai', 'bengaluru', 'delhi', 'jaipur', 'ahmedabad', 'chennai', 'guwahati', 'bhubaneswar', 'varanasi'].find((c) => query.includes(c));
    ngosFound = cityMatch
      ? db.all("SELECT id, name, city, cause_category, verification_status FROM ngos WHERE LOWER(city) LIKE ? LIMIT 5", [`%${cityMatch}%`])
      : db.all("SELECT id, name, city, cause_category, verification_status FROM ngos WHERE verification_status = 'Verified' LIMIT 5");
    reply = ngosFound.length
      ? `${i18n.ngo} (${ngosFound.map((n) => `${n.name} - ${n.city}`).join(', ')})`
      : i18n.ngo;
    links = ngosFound.map((n) => ({ label: `${n.name} (${n.verification_status})`, url: `/pages/ngo-details.html?id=${n.id}` }));
  } else {
    links = [
      { label: 'Explore NGOs', url: '/pages/explore-ngos.html' },
      { label: 'I Need Help / SOS', url: '/pages/i-need-help.html' },
      { label: 'Donation & All-NGO Tracker', url: '/pages/impact-tracker.html' },
      { label: 'Volunteer Portal', url: '/pages/volunteer-opportunities.html' }
    ];
  }

  res.json({
    language: config.language_code,
    language_name: config.language_name,
    reply,
    emergency_notice: config.emergency_notice,
    links,
    ngos: ngosFound
  });
});

module.exports = router;
