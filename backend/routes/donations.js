const express = require('express');
const crypto = require('crypto');
const db = require('../config/db');
const env = require('../config/env');
const { requireAuth, optionalAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { sanitizeText, parsePositiveNumber, maskUpiVpa } = require('../middleware/validate');
const { buildDonationJourney } = require('../services/transparencyService');
const { signReceiptPayload, buildSignedReceiptPdf } = require('../utils/pdfReceipt');
const { emitLiveEvent } = require('../services/liveEvents');

const router = express.Router();

function isRazorpayLive() {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

router.get('/gateway-config', (_req, res) => {
  res.json({
    payment_mode: isRazorpayLive() ? 'razorpay' : 'simulated',
    razorpay_enabled: isRazorpayLive(),
    key_id: isRazorpayLive() ? env.RAZORPAY_KEY_ID : null
  });
});

// Create live Razorpay Order (requires RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in .env)
router.post('/create-order', optionalAuth, async (req, res) => {
  if (!isRazorpayLive()) {
    return res.status(400).json({
      error: 'Live Razorpay merchant keys (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured in .env. Add verified keys to process real payments.'
    });
  }
  const campaignId = Number(req.body.campaign_id);
  const amount = parsePositiveNumber(req.body.amount);
  if (!campaignId || !amount || amount > 10000000) {
    return res.status(400).json({ error: 'Valid campaign and positive amount are required.' });
  }
  const campaign = db.get("SELECT c.*, n.name AS ngo_name FROM campaigns c JOIN ngos n ON n.id = c.ngo_id WHERE c.id = ? AND c.status = 'Active'", [campaignId]);
  if (!campaign) return res.status(404).json({ error: 'Active campaign not found.' });

  try {
    const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: Math.round(amount * 100),
        currency: 'INR',
        receipt: `SEVA-${campaignId}-${Date.now()}`,
        notes: { campaign_id: String(campaignId), ngo_name: campaign.ngo_name }
      })
    });
    const order = await rzpRes.json();
    if (!rzpRes.ok) {
      return res.status(rzpRes.status).json({ error: order?.error?.description || 'Failed to create Razorpay order.' });
    }
    res.json({ order, key_id: env.RAZORPAY_KEY_ID, campaign_title: campaign.title, ngo_name: campaign.ngo_name });
  } catch (err) {
    res.status(502).json({ error: `Payment gateway communication error: ${err.message}` });
  }
});

// Verify Razorpay HMAC signature & store real verified donation
router.post('/verify-razorpay', optionalAuth, (req, res) => {
  if (!isRazorpayLive()) {
    return res.status(400).json({ error: 'Razorpay live keys are not configured.' });
  }
  const orderId = sanitizeText(req.body.razorpay_order_id, 100);
  const paymentId = sanitizeText(req.body.razorpay_payment_id, 100);
  const signature = sanitizeText(req.body.razorpay_signature, 200);
  const campaignId = Number(req.body.campaign_id);
  const amount = parsePositiveNumber(req.body.amount);
  const donorName = sanitizeText(req.body.donor_name || req.user?.name || 'Supporter', 120);
  const donorEmail = sanitizeText(req.body.donor_email || req.user?.email || '', 160);
  const anonymous = req.body.anonymous ? 1 : 0;

  if (!orderId || !paymentId || !signature || !campaignId || !amount) {
    return res.status(400).json({ error: 'Incomplete Razorpay payment verification payload.' });
  }

  const expectedSig = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const sigValid = expectedSig.length === signature.length
    && crypto.timingSafeEqual(Buffer.from(expectedSig, 'hex'), Buffer.from(signature, 'hex'));

  if (!sigValid) {
    return res.status(400).json({ error: 'Payment signature verification failed. Transaction rejected.' });
  }

  const campaign = db.get("SELECT c.*, n.owner_user_id, n.name AS ngo_name FROM campaigns c JOIN ngos n ON n.id = c.ngo_id WHERE c.id = ? AND c.status = 'Active'", [campaignId]);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found.' });

  const receiptNo = `RCPT-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
  const created = db.transaction(() => {
    const info = db.run(
      `INSERT INTO donations (
        reference_id, receipt_number, campaign_id, ngo_id, donor_user_id, donor_name, donor_email,
        amount, payment_method, upi_vpa_masked, payment_status, is_simulated, gateway_note, anonymous
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        paymentId, receiptNo, campaign.id, campaign.ngo_id, req.user?.id || null, donorName, donorEmail,
        amount, 'UPI', 'Razorpay Verified', 'Successful', 0,
        `Verified Razorpay Live Settlement (Order: ${orderId})`, anonymous
      ]
    );
    db.run(`UPDATE campaigns SET amount_collected = amount_collected + ?, updated_at = datetime('now') WHERE id = ?`, [amount, campaign.id]);
    return db.get('SELECT * FROM donations WHERE id = ?', [info.lastInsertRowid]);
  });

  recordAuditLog(req, 'LIVE_RAZORPAY_DONATION_VERIFIED', 'donation', created.id, { reference_id: paymentId, order_id: orderId, amount });
  emitLiveEvent('donation_recorded', { reference_id: paymentId, amount, campaign_title: campaign.title, ngo_name: campaign.ngo_name, payment_status: 'Successful' });
  res.status(201).json({ donation: created });
});

// Create a donation (Explicitly simulated during development; never stores UPI PINs or card details)
router.post('/', optionalAuth, (req, res) => {
  if (req.body.upi_pin || req.body.card_number || req.body.cvv) {
    return res.status(400).json({ error: 'Security violation: Never transmit UPI PINs or raw card credentials.' });
  }

  const campaignId = Number(req.body.campaign_id);
  const amount = parsePositiveNumber(req.body.amount);
  const paymentMethod = ['UPI', 'UPI_QR', 'Simulated_Card', 'Simulated_NetBanking'].includes(req.body.payment_method)
    ? req.body.payment_method
    : 'UPI';
  const donorName = sanitizeText(req.body.donor_name || req.user?.name || 'Supporter', 120);
  const donorEmail = sanitizeText(req.body.donor_email || req.user?.email || '', 160);
  const upiVpaMasked = maskUpiVpa(req.body.upi_vpa || 'supporter@upi');
  const anonymous = req.body.anonymous ? 1 : 0;
  const simulateStatus = ['Successful', 'Pending', 'Failed'].includes(req.body.simulate_status)
    ? req.body.simulate_status
    : 'Successful';

  if (!campaignId || !amount || amount > 10000000) {
    return res.status(400).json({ error: 'Valid campaign and positive donation amount are required.' });
  }

  const campaign = db.get(`
    SELECT c.*, n.owner_user_id, n.name AS ngo_name
    FROM campaigns c JOIN ngos n ON n.id = c.ngo_id
    WHERE c.id = ? AND c.status = 'Active'
  `, [campaignId]);

  if (!campaign) {
    return res.status(404).json({ error: 'Active campaign not found.' });
  }

  const refCode = `SEVA-UPI-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
  const receiptNo = `RCPT-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
  const isSimulated = env.PAYMENT_MODE === 'simulated' ? 1 : 0;

  const created = db.transaction(() => {
    const info = db.run(
      `INSERT INTO donations (
        reference_id, receipt_number, campaign_id, ngo_id, donor_user_id, donor_name, donor_email,
        amount, payment_method, upi_vpa_masked, payment_status, is_simulated, gateway_note, anonymous
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        refCode, receiptNo, campaign.id, campaign.ngo_id, req.user?.id || null, donorName, donorEmail,
        amount, paymentMethod, upiVpaMasked, simulateStatus, isSimulated,
        'Simulated Test Payment Gateway — Not a real bank settlement', anonymous
      ]
    );

    if (simulateStatus === 'Successful') {
      db.run(
        `UPDATE campaigns SET amount_collected = amount_collected + ?, updated_at = datetime('now') WHERE id = ?`,
        [amount, campaign.id]
      );
      db.run(
        `INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)`,
        [
          campaign.owner_user_id,
          `New ₹${amount.toLocaleString('en-IN')} Simulated Contribution`,
          `${anonymous ? 'An anonymous donor' : donorName} contributed to "${campaign.title}" (${refCode}).`,
          'donation',
          '/pages/dashboard-ngo.html'
        ]
      );
    }

    return db.get('SELECT * FROM donations WHERE id = ?', [info.lastInsertRowid]);
  });

  recordAuditLog(req, 'DONATION_RECORDED', 'donation', created.id, {
    reference_id: refCode,
    amount,
    payment_status: simulateStatus,
    is_simulated: isSimulated
  });
  emitLiveEvent('donation_recorded', {
    reference_id: refCode,
    amount,
    campaign_title: campaign.title,
    ngo_name: campaign.ngo_name,
    payment_status: simulateStatus
  });

  res.status(201).json({
    donation: created,
    notice: 'This is a simulated test transaction for development demonstration. No real funds were debited.'
  });
});

// Public recent donations feed for transparency explorer
router.get('/recent', (_req, res) => {
  const donations = db.all(`
    SELECT d.id, d.reference_id, d.receipt_number,
           CASE WHEN d.anonymous = 1 THEN 'Anonymous Donor' ELSE d.donor_name END AS donor_name,
           d.amount, d.payment_method, d.payment_status, d.is_simulated, d.created_at,
           c.title AS campaign_title, n.name AS ngo_name, n.id AS ngo_id
    FROM donations d
    JOIN campaigns c ON c.id = d.campaign_id
    JOIN ngos n ON n.id = d.ngo_id
    ORDER BY d.created_at DESC
    LIMIT 25
  `);
  res.json({ donations });
});

// Logged-in donor's donation history
router.get('/my', requireAuth, (req, res) => {
  const donations = db.all(`
    SELECT d.*, c.title AS campaign_title, c.category AS campaign_category,
           n.name AS ngo_name, n.verification_status AS ngo_verification_status
    FROM donations d
    JOIN campaigns c ON c.id = d.campaign_id
    JOIN ngos n ON n.id = d.ngo_id
    WHERE d.donor_user_id = ?
    ORDER BY d.created_at DESC
  `, [req.user.id]);

  res.json({ donations });
});

// Public or tracker lookup by reference ID or numeric ID
router.get('/lookup/:ref', (req, res) => {
  const ref = sanitizeText(req.params.ref, 60);
  const row = db.get('SELECT id FROM donations WHERE reference_id = ? OR receipt_number = ? OR id = ?', [ref, ref, Number(ref) || -1]);
  if (!row) return res.status(404).json({ error: 'Donation reference not found.' });
  const journey = buildDonationJourney(row.id);
  res.json({ journey });
});

router.get('/:id/tracker', (req, res) => {
  const journey = buildDonationJourney(Number(req.params.id));
  if (!journey) return res.status(404).json({ error: 'Donation not found.' });
  res.json({ journey });
});

function formatReceiptRecord(donation) {
  const receipt = {
    receipt_number: donation.receipt_number,
    reference_id: donation.reference_id,
    issued_at: donation.created_at,
    donor_name: donation.anonymous ? 'Anonymous Donor' : donation.donor_name,
    amount_inr: donation.amount,
    payment_method: donation.payment_method,
    upi_vpa_masked: donation.upi_vpa_masked,
    payment_status: donation.payment_status,
    is_simulated: Boolean(donation.is_simulated),
    campaign_title: donation.campaign_title,
    ngo_name: donation.ngo_name,
    ngo_registration_number: donation.registration_number,
    ngo_80g_status: donation.pan_80g_status,
    disclaimer: donation.is_simulated
      ? 'SIMULATED TEST RECEIPT — Generated in development mode. Not valid for tax deduction claims.'
      : 'Receipt reflects recorded platform transaction.'
  };
  receipt.digital_signature = signReceiptPayload(receipt);
  return receipt;
}

router.get('/:id/receipt', (req, res) => {
  const donation = db.get(`
    SELECT d.*, c.title AS campaign_title, n.name AS ngo_name, n.registration_number, n.pan_80g_status, n.city AS ngo_city, n.state AS ngo_state
    FROM donations d
    JOIN campaigns c ON c.id = d.campaign_id
    JOIN ngos n ON n.id = d.ngo_id
    WHERE d.id = ?
  `, [Number(req.params.id)]);
  if (!donation) return res.status(404).json({ error: 'Receipt not found.' });

  res.json({ receipt: formatReceiptRecord(donation) });
});

router.get('/:id/receipt.pdf', (req, res) => {
  const donation = db.get(`
    SELECT d.*, c.title AS campaign_title, n.name AS ngo_name, n.registration_number, n.pan_80g_status, n.city AS ngo_city, n.state AS ngo_state
    FROM donations d
    JOIN campaigns c ON c.id = d.campaign_id
    JOIN ngos n ON n.id = d.ngo_id
    WHERE d.id = ?
  `, [Number(req.params.id)]);
  if (!donation) return res.status(404).json({ error: 'Receipt not found.' });

  const receipt = formatReceiptRecord(donation);
  const { buffer } = buildSignedReceiptPdf(receipt);
  const safeFile = String(receipt.receipt_number || 'receipt').replace(/[^A-Za-z0-9-_]/g, '');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="SevaSetu-Signed-Receipt-${safeFile}.pdf"`);
  res.setHeader('Content-Length', buffer.length);
  res.send(buffer);
});

// NGO's UPI & donation ledger
router.get('/ngo/:ngoId', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const ngoId = Number(req.params.ngoId);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && ngo.owner_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const donations = db.all(`
    SELECT d.*, c.title AS campaign_title
    FROM donations d JOIN campaigns c ON c.id = d.campaign_id
    WHERE d.ngo_id = ? ORDER BY d.created_at DESC
  `, [ngoId]);

  const campaignSummary = db.all(`
    SELECT c.id, c.title, c.target_amount, c.amount_collected,
      COALESCE((SELECT SUM(u.spent_amount) FROM fund_utilisation_reports u WHERE u.campaign_id = c.id), 0) AS reported_spent
    FROM campaigns c WHERE c.ngo_id = ?
  `, [ngoId]).map((row) => ({
    ...row,
    remaining_balance: Math.max(0, Number(row.amount_collected) - Number(row.reported_spent))
  }));

  res.json({ donations, campaign_summary: campaignSummary });
});

module.exports = router;
