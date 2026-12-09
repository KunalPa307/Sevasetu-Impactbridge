const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');

const PRIVATE_UPLOAD_DIR = path.join(env.UPLOAD_DIR, 'private');
if (!fs.existsSync(env.UPLOAD_DIR)) fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(PRIVATE_UPLOAD_DIR)) fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

function makeStorage(destDir) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, destDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
      const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
      cb(null, unique);
    }
  });
}

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(new Error('Only JPG, PNG, WEBP, and PDF files are permitted.'));
  }
  cb(null, true);
}

function hasValidMagicBytes(filePath, ext) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;

    if (ext === '.pdf') {
      return buf.slice(0, 5).toString('ascii') === '%PDF-';
    }
    if (ext === '.jpg' || ext === '.jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (ext === '.png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (ext === '.webp') {
      return bytesRead >= 12
        && buf.slice(0, 4).toString('ascii') === 'RIFF'
        && buf.slice(8, 12).toString('ascii') === 'WEBP';
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Strips JPEG APP1 (EXIF GPS/camera) and COM metadata segments to protect beneficiary/reporter privacy.
 */
function stripJpegExif(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return;
    const chunks = [buf.slice(0, 2)]; // SOI
    let offset = 2;
    while (offset + 3 < buf.length) {
      if (buf[offset] !== 0xff) {
        chunks.push(buf.slice(offset));
        break;
      }
      const marker = buf[offset + 1];
      if (marker === 0xda || marker === 0xd9) {
        chunks.push(buf.slice(offset));
        break;
      }
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2 || offset + 2 + segLen > buf.length) {
        chunks.push(buf.slice(offset));
        break;
      }
      // Drop APP1 (0xE1 EXIF) and COM (0xFE)
      if (marker !== 0xe1 && marker !== 0xfe) {
        chunks.push(buf.slice(offset, offset + 2 + segLen));
      }
      offset += 2 + segLen;
    }
    fs.writeFileSync(filePath, Buffer.concat(chunks));
  } catch {}
}

function buildUploadMiddleware(destDir, fieldName) {
  const instance = multer({
    storage: makeStorage(destDir),
    fileFilter,
    limits: { fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024 }
  });

  return (req, res, next) => {
    instance.single(fieldName)(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'File upload failed.' });
      }
      if (req.file) {
        const ext = path.extname(req.file.filename).toLowerCase();
        if (!hasValidMagicBytes(req.file.path, ext)) {
          try { fs.unlinkSync(req.file.path); } catch {}
          return res.status(400).json({ error: 'Uploaded file content does not match its declared PDF/image signature.' });
        }
        if (ext === '.jpg' || ext === '.jpeg') {
          stripJpegExif(req.file.path);
        }
      }
      next();
    });
  };
}

function handleSingleUpload(fieldName) {
  return buildUploadMiddleware(env.UPLOAD_DIR, fieldName);
}

function handlePrivateUpload(fieldName) {
  return buildUploadMiddleware(PRIVATE_UPLOAD_DIR, fieldName);
}

module.exports = {
  PRIVATE_UPLOAD_DIR,
  handleSingleUpload,
  handlePrivateUpload,
  hasValidMagicBytes,
  stripJpegExif
};
