const express = require('express');
const db = require('../config/db');
const { requireAuth, requireRole, recordAuditLog } = require('../middleware/auth');
const { sanitizeText, slugify } = require('../middleware/validate');
const { handleSingleUpload } = require('../middleware/upload');
const { emitLiveEvent } = require('../services/liveEvents');

const router = express.Router();

const BLOG_CATEGORIES = [
  'Success Stories',
  'Education',
  'Environment',
  'Healthcare',
  'Events',
  'Fund Utilization'
];

function defaultImageForCategory(category) {
  const c = String(category || '').toLowerCase();
  if (c.includes('education')) return '/assets/images/cause-education.jpg';
  if (c.includes('environment')) return '/assets/images/cause-environment.jpg';
  if (c.includes('healthcare')) return '/assets/images/cause-healthcare.jpg';
  if (c.includes('events')) return '/assets/images/cause-relief.jpg';
  if (c.includes('fund')) return '/assets/images/cause-women.jpg';
  return '/assets/images/hero-impact.jpg';
}

function normalizeImageUrl(rawUrl, category) {
  const clean = sanitizeText(rawUrl || '', 500);
  if (!clean) return defaultImageForCategory(category);
  if (clean.startsWith('/uploads/') || clean.startsWith('/assets/') || /^https?:\/\//i.test(clean)) {
    return clean;
  }
  return defaultImageForCategory(category);
}

// Public: list published blogs (only from Verified NGOs)
router.get('/', (req, res) => {
  const category = sanitizeText(req.query.category || '', 60);
  const search = sanitizeText(req.query.search || '', 120).toLowerCase();
  const ngoId = req.query.ngo_id ? Number(req.query.ngo_id) : null;

  let sql = `
    SELECT b.*,
      n.name AS ngo_name,
      n.city AS ngo_city,
      n.state AS ngo_state,
      n.cause_category AS ngo_cause_category,
      n.verification_status AS ngo_verification_status,
      u.name AS author_name
    FROM blogs b
    JOIN ngos n ON n.id = b.ngo_id
    JOIN users u ON u.id = b.author_user_id
    WHERE b.status = 'Published' AND n.verification_status = 'Verified'
  `;
  const params = [];

  if (category && category !== 'All') {
    sql += ' AND b.category = ?';
    params.push(category);
  }
  if (ngoId) {
    sql += ' AND b.ngo_id = ?';
    params.push(ngoId);
  }
  sql += ' ORDER BY b.created_at DESC, b.id DESC';

  let blogs = db.all(sql, params);
  if (search) {
    blogs = blogs.filter((b) =>
      `${b.title} ${b.summary} ${b.content} ${b.category} ${b.ngo_name} ${b.ngo_city}`.toLowerCase().includes(search)
    );
  }

  res.json({ blogs, categories: BLOG_CATEGORIES, total: blogs.length });
});

// NGO Admin / Super Admin: list blogs owned by current NGO account (Draft + Published)
router.get('/mine', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const ngoId = req.query.ngo_id ? Number(req.query.ngo_id) : null;
  let sql = `
    SELECT b.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status
    FROM blogs b
    JOIN ngos n ON n.id = b.ngo_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role !== 'super_admin') {
    sql += ' AND n.owner_user_id = ?';
    params.push(req.user.id);
  }
  if (ngoId) {
    sql += ' AND b.ngo_id = ?';
    params.push(ngoId);
  }
  sql += ' ORDER BY b.updated_at DESC, b.id DESC';

  res.json({ blogs: db.all(sql, params), categories: BLOG_CATEGORIES });
});

// Public: single published blog reader (+ related NGO work photos & blogs)
router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const blog = db.get(
    `SELECT b.*,
      n.name AS ngo_name,
      n.city AS ngo_city,
      n.state AS ngo_state,
      n.tagline AS ngo_tagline,
      n.cause_category AS ngo_cause_category,
      n.verification_status AS ngo_verification_status,
      u.name AS author_name
     FROM blogs b
     JOIN ngos n ON n.id = b.ngo_id
     JOIN users u ON u.id = b.author_user_id
     WHERE b.id = ?`,
    [id]
  );

  if (!blog || blog.status !== 'Published' || blog.ngo_verification_status !== 'Verified') {
    return res.status(404).json({ error: 'Story not found or not yet published by a verified NGO.' });
  }

  const related = db.all(
    `SELECT b.id, b.title, b.category, b.image_url, b.summary, b.created_at, n.name AS ngo_name, n.verification_status AS ngo_verification_status
     FROM blogs b
     JOIN ngos n ON n.id = b.ngo_id
     WHERE b.status = 'Published' AND n.verification_status = 'Verified' AND b.id != ?
     ORDER BY CASE WHEN b.category = ? THEN 0 ELSE 1 END, b.created_at DESC
     LIMIT 3`,
    [id, blog.category]
  );

  res.json({ blog, related });
});

// Verified NGO only: create & publish/draft a Stories of Change blog
router.post('/', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('image'), (req, res) => {
  const ngoId = Number(req.body.ngo_id);
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });
  if (req.user.role !== 'super_admin' && Number(ngo.owner_user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Forbidden: you do not manage this NGO.' });
  }
  if (ngo.verification_status !== 'Verified') {
    return res.status(403).json({
      error: 'Only Verified NGOs can create and publish Stories of Change blogs. Complete Super Admin verification first.'
    });
  }

  const title = sanitizeText(req.body.title, 180);
  const category = BLOG_CATEGORIES.includes(req.body.category) ? req.body.category : null;
  const content = sanitizeText(req.body.content, 15000);
  const summary = sanitizeText(req.body.summary, 360) || content.slice(0, 180);
  const status = req.body.status === 'Draft' ? 'Draft' : 'Published';

  if (!title || !category || !content) {
    return res.status(400).json({ error: 'Title, valid category, and story content are required.' });
  }

  const imageUrl = req.file
    ? `/uploads/${req.file.filename}`
    : normalizeImageUrl(req.body.image_url, category);

  let gallery = [];
  try {
    if (req.body.gallery_images) {
      gallery = JSON.parse(req.body.gallery_images);
    }
  } catch {}
  if (!Array.isArray(gallery)) gallery = [];

  let slug = slugify(title) || `story-${Date.now()}`;
  if (db.get('SELECT id FROM blogs WHERE slug = ?', [slug])) {
    slug = `${slug}-${Date.now().toString().slice(-4)}`;
  }

  const info = db.run(
    `INSERT INTO blogs (ngo_id, author_user_id, title, slug, category, summary, content, image_url, gallery_images, status)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [ngo.id, req.user.id, title, slug, category, summary, content, imageUrl, JSON.stringify(gallery), status]
  );

  const blog = db.get(
    `SELECT b.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status
     FROM blogs b JOIN ngos n ON n.id = b.ngo_id WHERE b.id = ?`,
    [info.lastInsertRowid]
  );
  recordAuditLog(req, 'BLOG_CREATED', 'blog', blog.id, { ngo_id: ngo.id, category, status });
  if (status === 'Published') {
    emitLiveEvent('blog_published', { blog_id: blog.id, title: blog.title, ngo_name: ngo.name, category });
  }
  res.status(201).json({ blog });
});

// Verified NGO only: update blog
router.put('/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), handleSingleUpload('image'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.get(
    `SELECT b.*, n.owner_user_id, n.verification_status AS ngo_verification_status, n.name AS ngo_name
     FROM blogs b JOIN ngos n ON n.id = b.ngo_id WHERE b.id = ?`,
    [id]
  );
  if (!existing) return res.status(404).json({ error: 'Blog post not found.' });
  if (req.user.role !== 'super_admin' && Number(existing.owner_user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Forbidden: you can only edit blogs belonging to your NGO.' });
  }
  if (existing.ngo_verification_status !== 'Verified') {
    return res.status(403).json({ error: 'Only Verified NGOs can edit or publish Stories of Change blogs.' });
  }

  const title = sanitizeText(req.body.title ?? existing.title, 180);
  const category = req.body.category
    ? (BLOG_CATEGORIES.includes(req.body.category) ? req.body.category : null)
    : existing.category;
  const content = sanitizeText(req.body.content ?? existing.content, 15000);
  const summary = sanitizeText(req.body.summary ?? existing.summary, 360) || content.slice(0, 180);
  const status = req.body.status === 'Draft' ? 'Draft' : (req.body.status === 'Published' ? 'Published' : existing.status);

  if (!title || !category || !content) {
    return res.status(400).json({ error: 'Title, valid category, and story content are required.' });
  }

  const imageUrl = req.file
    ? `/uploads/${req.file.filename}`
    : (req.body.image_url !== undefined ? normalizeImageUrl(req.body.image_url, category) : existing.image_url);

  db.run(
    `UPDATE blogs
     SET title=?, category=?, summary=?, content=?, image_url=?, status=?, updated_at=datetime('now')
     WHERE id=?`,
    [title, category, summary, content, imageUrl, status, id]
  );

  const blog = db.get(
    `SELECT b.*, n.name AS ngo_name, n.verification_status AS ngo_verification_status
     FROM blogs b JOIN ngos n ON n.id = b.ngo_id WHERE b.id = ?`,
    [id]
  );
  recordAuditLog(req, 'BLOG_UPDATED', 'blog', id, { category, status });
  res.json({ blog });
});

// Verified NGO only: delete blog
router.delete('/:id', requireAuth, requireRole('ngo_admin', 'super_admin'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.get(
    `SELECT b.*, n.owner_user_id, n.verification_status AS ngo_verification_status
     FROM blogs b JOIN ngos n ON n.id = b.ngo_id WHERE b.id = ?`,
    [id]
  );
  if (!existing) return res.status(404).json({ error: 'Blog post not found.' });
  if (req.user.role !== 'super_admin' && Number(existing.owner_user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Forbidden: you can only delete blogs belonging to your NGO.' });
  }

  db.run('DELETE FROM blogs WHERE id = ?', [id]);
  recordAuditLog(req, 'BLOG_DELETED', 'blog', id, { title: existing.title });
  res.json({ deleted: true, id });
});

module.exports = router;
