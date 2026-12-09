const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const db = require('./config/db');
const { seedIfEmpty, ensureStoriesSeeded } = require('./utils/seed');
const { requireAuth, requireRole } = require('./middleware/auth');
const { PRIVATE_UPLOAD_DIR } = require('./middleware/upload');
const { attachSseClient } = require('./services/liveEvents');
const supabaseSync = require('./services/supabaseSync');

const authRoutes = require('./routes/auth');
const ngoRoutes = require('./routes/ngos');
const campaignRoutes = require('./routes/campaigns');
const donationRoutes = require('./routes/donations');
const activityRoutes = require('./routes/activities');
const volunteerRoutes = require('./routes/volunteers');
const beneficiaryRoutes = require('./routes/beneficiaries');
const verificationRoutes = require('./routes/verification');
const impactRoutes = require('./routes/impact');
const blogRoutes = require('./routes/blogs');
const complaintRoutes = require('./routes/complaints');
const utilisationRoutes = require('./routes/utilisation');
const sosRoutes = require('./routes/sos');
const extrasRoutes = require('./routes/extras');
const adminRoutes = require('./routes/admin');

const app = express();

// Initialize DB & seed realistic data if empty
db.getDb();
seedIfEmpty();
ensureStoriesSeeded();

// Security headers (relaxed CSP for inline Chart/SVG & local assets)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com', 'https://checkout.razorpay.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://*.googleusercontent.com'],
      frameSrc: ["'self'", 'https://accounts.google.com', 'https://api.razorpay.com'],
      connectSrc: ["'self'", 'https://accounts.google.com', 'https://oauth2.googleapis.com', 'https://api.razorpay.com']
    }
  }
}));

app.use(cors({
  origin: process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(',') : true,
  credentials: true
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3000,
  standardHeaders: true,
  legacyHeaders: false
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { error: 'Too many authentication attempts. Please try again later.' }
});
const sosLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { error: 'SOS rate limit reached. For immediate emergencies dial 112 or 108.' }
});

app.use('/api', apiLimiter);
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/sos', (req, res, next) => (req.method === 'POST' ? sosLimiter(req, res, next) : next()));

// Static uploaded public documents & frontend (disable stale browser caching in dev)
app.use('/uploads', express.static(env.UPLOAD_DIR, { index: false }));
app.use(express.static(path.resolve(env.ROOT_DIR, 'frontend'), {
  etag: false,
  lastModified: false,
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }
}));

// Access-controlled download for private beneficiary & SOS attachments
app.get('/api/private-uploads/:filename', requireAuth, requireRole('super_admin', 'ngo_admin', 'beneficiary'), (req, res) => {
  const safeName = path.basename(req.params.filename || '');
  const fullPath = path.join(PRIVATE_UPLOAD_DIR, safeName);
  if (!fullPath.startsWith(PRIVATE_UPLOAD_DIR)) {
    return res.status(400).json({ error: 'Invalid filename.' });
  }
  if (req.user.role === 'beneficiary') {
    const ownsBen = db.get('SELECT id FROM beneficiary_requests WHERE beneficiary_user_id = ? AND supporting_doc_path LIKE ?', [req.user.id, `%${safeName}`]);
    const ownsSos = db.get('SELECT id FROM sos_emergencies WHERE reporter_user_id = ? AND photo_path LIKE ?', [req.user.id, `%${safeName}`]);
    if (!ownsBen && !ownsSos) return res.status(403).json({ error: 'Forbidden.' });
  }
  return res.sendFile(fullPath, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'File not found.' });
  });
});

// Real-time Server-Sent Events stream for live counters & notifications
app.get('/api/events/stream', attachSseClient);

// Health & API Docs
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    platform: 'SevaSetu (ImpactBridge)',
    payment_mode: env.PAYMENT_MODE,
    database: db.getDriverInfo(),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/docs', (_req, res) => {
  res.json({
    name: 'SevaSetu (ImpactBridge) REST API',
    version: '1.0.0',
    payment_mode: env.PAYMENT_MODE,
    endpoints: {
      auth: ['POST /api/auth/register', 'POST /api/auth/login', 'GET /api/auth/me', 'PUT /api/auth/me'],
      ngos: ['POST /api/ngos', 'GET /api/ngos', 'GET /api/ngos/:id', 'PUT /api/ngos/:id', 'GET /api/ngos/:id/scorecard'],
      campaigns: ['POST /api/campaigns', 'GET /api/campaigns', 'GET /api/campaigns/:id', 'PUT /api/campaigns/:id', 'DELETE /api/campaigns/:id', 'GET /api/campaigns/:id/donations'],
      donations: ['POST /api/donations', 'GET /api/donations/my', 'GET /api/donations/lookup/:ref', 'GET /api/donations/:id/tracker', 'GET /api/donations/:id/receipt'],
      utilisation: ['GET /api/utilisation', 'POST /api/utilisation', 'PUT /api/utilisation/:id'],
      activities: ['POST /api/activities', 'GET /api/activities', 'PUT /api/activities/:id', 'POST /api/activities/:id/evidence'],
      volunteers: ['GET /api/volunteers/opportunities', 'POST /api/volunteers/opportunities', 'POST /api/volunteers/apply', 'GET /api/volunteers/my-applications', 'PUT /api/volunteers/applications/:id'],
      beneficiaries: ['POST /api/assistance-requests', 'GET /api/assistance-requests/my', 'GET /api/assistance-requests/inbox', 'PUT /api/assistance-requests/:id'],
      verification: ['POST /api/verification/submit', 'GET /api/admin/verifications', 'PUT /api/admin/verifications/:id'],
      impact: ['POST /api/impact-reports', 'GET /api/impact-reports', 'GET /api/impact-reports/analytics'],
      complaints: ['POST /api/complaints', 'GET /api/complaints/my', 'GET /api/complaints/track/:code', 'GET /api/complaints/admin', 'PUT /api/complaints/:id'],
      sos: ['POST /api/sos', 'GET /api/sos/helplines', 'GET /api/sos/track/:code', 'GET /api/sos/manage', 'PUT /api/sos/:id'],
      ecosystem: ['GET /api/events', 'GET /api/collaborations', 'GET /api/schemes', 'GET /api/feedback', 'POST /api/assistant/query']
    }
  });
});

// Mount core REST endpoints
app.use('/api/auth', authRoutes);
app.use('/api/ngos', ngoRoutes);
app.use('/api/campaigns', campaignRoutes);
app.get('/api/campaigns/:id/donations', (req, res) => {
  const campaignId = Number(req.params.id);
  const donations = db.all(`
    SELECT id, reference_id, receipt_number,
           CASE WHEN anonymous = 1 THEN 'Anonymous Donor' ELSE donor_name END AS donor_name,
           amount, payment_method, payment_status, is_simulated, created_at
    FROM donations WHERE campaign_id = ? ORDER BY created_at DESC
  `, [campaignId]);
  res.json({ donations });
});
app.use('/api/donations', donationRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/volunteers', volunteerRoutes);
app.use('/api/assistance-requests', beneficiaryRoutes);
app.use('/api/verification', verificationRoutes);

// Exact required admin verification aliases
app.get('/api/admin/verifications', (req, res, next) => {
  req.url = '/queue';
  verificationRoutes(req, res, next);
});
app.put('/api/admin/verifications/:id', (req, res, next) => {
  req.url = `/review/${req.params.id}`;
  verificationRoutes(req, res, next);
});

app.use('/api/impact-reports', impactRoutes);
app.use('/api/blogs', blogRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/utilisation', utilisationRoutes);
app.use('/api/sos', sosRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', extrasRoutes);

// 404 handler for unknown /api routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[SevaSetu Error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

if (require.main === module) {
  app.listen(env.PORT, '0.0.0.0', () => {
    const sb = supabaseSync.getSupabaseStatus();
    console.log(`SevaSetu (ImpactBridge) running on http://localhost:${env.PORT} [sync: ${sb.sync_mode}]`);
    if (sb.supabase_configured) {
      supabaseSync.syncAllTables(db)
        .then((r) => console.log(`[Supabase] Initial sync completed: ${r.rows_synced} rows across ${r.tables_synced} tables.`))
        .catch((err) => console.warn('[Supabase Sync Warning]', err.message));
    }
  });
}

module.exports = app;
