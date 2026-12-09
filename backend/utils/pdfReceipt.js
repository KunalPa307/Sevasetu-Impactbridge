const crypto = require('crypto');
const os = require('os');
const QRCode = require('qrcode');
const env = require('../config/env');

function getScanBaseOrigin() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return `http://${net.address}:${env.PORT}`;
      }
    }
  }
  return `http://localhost:${env.PORT}`;
}

/**
 * Generates an HMAC-SHA256 cryptographic signature block for a donation receipt
 * so any downloaded PDF receipt can be verified against tampering.
 */
function signReceiptPayload(receipt) {
  const canonical = [
    receipt.receipt_number,
    receipt.reference_id,
    receipt.ngo_name,
    receipt.campaign_title,
    String(receipt.amount_inr),
    receipt.payment_status,
    receipt.issued_at
  ].join('|');

  const signature = crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(canonical)
    .digest('hex');

  return {
    algorithm: 'HMAC-SHA256',
    key_id: 'SEVASETU-RCPT-KEY-2026',
    signature_hex: signature,
    short_fingerprint: signature.slice(0, 24).toUpperCase()
  };
}

function escapePdfText(str) {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function numberToIndianWords(num) {
  const n = Math.floor(Number(num || 0));
  if (n <= 0) return 'Zero Rupees Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function twoDigits(v) {
    if (v < 20) return ones[v];
    return `${tens[Math.floor(v / 10)]}${v % 10 ? ' ' + ones[v % 10] : ''}`;
  }
  function threeDigits(v) {
    if (v < 100) return twoDigits(v);
    return `${ones[Math.floor(v / 100)]} Hundred${v % 100 ? ' ' + twoDigits(v % 100) : ''}`;
  }

  let parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `${parts.join(' ')} Rupees Only`;
}

/**
 * Builds a valid single-page PDF 1.4 binary Buffer with vector styling,
 * donor/NGO/campaign details, and an embedded cryptographic signature block.
 */
function buildSignedReceiptPdf(receipt) {
  const sig = signReceiptPayload(receipt);
  const amountText = `INR ${Number(receipt.amount_inr || 0).toLocaleString('en-IN')}.00`;
  const wordsText = numberToIndianWords(receipt.amount_inr);
  const issuedDate = new Date(receipt.issued_at || Date.now()).toUTCString();

  const ops = [];
  // Top Navy Header Banner (#14213D -> 0.078 0.129 0.239)
  ops.push('0.078 0.129 0.239 rg 0 742 595 100 re f');
  // Emerald Accent Stripe (#2ECC71 -> 0.180 0.800 0.443)
  ops.push('0.180 0.800 0.443 rg 0 737 595 5 re f');

  // Header Text
  ops.push('BT /F2 20 Tf 1 1 1 rg 42 795 Td (SEVASETU | IMPACTBRIDGE) Tj ET');
  ops.push('BT /F1 10 Tf 0.80 0.85 0.92 rg 42 776 Td (OFFICIAL TRANSPARENCY DONATION RECEIPT) Tj ET');
  ops.push(`BT /F2 11 Tf 0.988 0.639 0.067 rg 400 795 Td (${escapePdfText(receipt.receipt_number)}) Tj ET`);
  ops.push(`BT /F1 9 Tf 0.80 0.85 0.92 rg 400 778 Td (Status: ${escapePdfText(receipt.payment_status)}) Tj ET`);

  // Simulated Mode Notice Box if applicable
  if (receipt.is_simulated) {
    ops.push('1 0.961 0.894 rg 42 686 511 36 re f');
    ops.push('0.988 0.639 0.067 RG 1 w 42 686 511 36 re S');
    ops.push('BT /F2 9 Tf 0.54 0.31 0 rg 52 707 Td (SIMULATED TEST GATEWAY RECEIPT - DEVELOPMENT MODE) Tj ET');
    ops.push('BT /F1 8 Tf 0.45 0.28 0 rg 52 694 Td (Generated via simulated UPI test flow. Not a live bank settlement or Section 80G tax claim.) Tj ET');
  }

  // Details Card Border
  ops.push('0.96 0.97 0.98 rg 42 430 511 238 re f');
  ops.push('0.88 0.91 0.94 RG 1 w 42 430 511 238 re S');

  const rows = [
    ['Receipt Number:', receipt.receipt_number],
    ['Transaction Ref ID:', receipt.reference_id],
    ['Issued Date (UTC):', issuedDate],
    ['Donor Name:', receipt.donor_name],
    ['Payment Method:', `${receipt.payment_method} (${receipt.upi_vpa_masked || 'UPI'})`],
    ['Recipient NGO:', receipt.ngo_name],
    ['NGO Reg. Number:', receipt.ngo_registration_number || 'Pending Disclosure'],
    ['NGO 12A / 80G:', receipt.ngo_80g_status || 'See NGO Profile'],
    ['Campaign Title:', String(receipt.campaign_title || '').slice(0, 62)],
    ['Amount Paid:', `${amountText} (${wordsText})`]
  ];

  let y = 644;
  for (const [label, val] of rows) {
    ops.push(`BT /F2 10 Tf 0.078 0.129 0.239 rg 56 ${y} Td (${escapePdfText(label)}) Tj ET`);
    ops.push(`BT /F1 10 Tf 0.20 0.20 0.20 rg 195 ${y} Td (${escapePdfText(val)}) Tj ET`);
    y -= 21;
  }

  // Digital Signature & Real Scannable Verification QR Box
  ops.push('0.914 0.976 0.941 rg 42 230 511 175 re f');
  ops.push('0.118 0.620 0.333 RG 1.2 w 42 230 511 175 re S');
  ops.push('BT /F2 11 Tf 0.078 0.424 0.231 rg 56 383 Td (DIGITALLY SIGNED RECEIPT CERTIFICATE) Tj ET');
  ops.push(`BT /F1 9 Tf 0.15 0.20 0.25 rg 56 364 Td (Signed By: SevaSetu ImpactBridge Automated Receipt Authority (${sig.key_id})) Tj ET`);
  ops.push(`BT /F1 9 Tf 0.15 0.20 0.25 rg 56 348 Td (Algorithm: ${sig.algorithm}   |   Verification Fingerprint: ${sig.short_fingerprint}) Tj ET`);
  ops.push(`BT /F3 7.5 Tf 0.15 0.20 0.25 rg 56 330 Td (Digest: ${sig.signature_hex}) Tj ET`);

  // Real ISO/IEC 18004 Scannable QR Code inside PDF (encodes Tracker verification URL with LAN origin)
  try {
    const trackerUrl = `${getScanBaseOrigin()}/pages/impact-tracker.html?ref=${encodeURIComponent(receipt.reference_id)}`;
    const qrObj = QRCode.create(trackerUrl, { errorCorrectionLevel: 'M' });
    const size = qrObj.modules.size;
    const qrDrawSize = 86;
    const cell = qrDrawSize / size;
    const qrX = 454;
    const qrY = 248;
    ops.push(`1 1 1 rg ${qrX - 4} ${qrY - 4} ${qrDrawSize + 8} ${qrDrawSize + 8} re f`);
    ops.push('0.078 0.129 0.239 rg');
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (qrObj.modules.get(r, c)) {
          const rx = (qrX + c * cell).toFixed(2);
          const ry = (qrY + (size - 1 - r) * cell).toFixed(2);
          ops.push(`${rx} ${ry} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
        }
      }
    }
    ops.push('BT /F1 7 Tf 0.078 0.129 0.239 rg 454 236 Td (Scan to Verify Receipt) Tj ET');
  } catch {}

  // Handwritten-style Vector Authorised Signatory + Circular Official Seal Stamp
  ops.push('0.078 0.129 0.239 RG 1.5 w 278 248 156 50 re S');
  ops.push('0.180 0.800 0.443 RG 1.6 w 296 274 m 312 288 l 328 266 l 346 286 l 366 268 l 388 280 l 412 272 l S');
  ops.push('BT /F2 8 Tf 0.078 0.129 0.239 rg 286 255 Td (AUTHORIZED PLATFORM SIGNATORY) Tj ET');

  // Circular Official Rubber Stamp (Vector Bezier Circles + Seal Text)
  const addStampCircle = (cx, cy, r, colorCmd, width) => {
    const k = 0.55228475 * r;
    const f = (n) => n.toFixed(2);
    ops.push(`${colorCmd} RG ${width} w`);
    ops.push(`${f(cx + r)} ${f(cy)} m`);
    ops.push(`${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c`);
    ops.push(`${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)} c`);
    ops.push(`${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c`);
    ops.push(`${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)} c S`);
  };
  addStampCircle(356, 174, 38, '0.078 0.129 0.45', '2');
  addStampCircle(356, 174, 31, '0.118 0.56 0.333', '1');
  ops.push('BT /F2 7 Tf 0.078 0.129 0.45 rg 327 187 Td (SEVASETU NGO) Tj ET');
  ops.push(`BT /F2 7.5 Tf 0.118 0.50 0.28 rg 323 172 Td (${escapePdfText(receipt.is_simulated ? 'TEST STAMPED' : 'OFFICIAL SEAL')}) Tj ET`);
  ops.push('BT /F2 6.5 Tf 0.078 0.129 0.45 rg 328 158 Td (VERIFIED RCPT) Tj ET');

  ops.push('BT /F1 8 Tf 0.20 0.25 0.30 rg 56 282 Td (Scan QR or visit /pages/impact-tracker.html) Tj ET');
  ops.push(`BT /F1 8 Tf 0.20 0.25 0.30 rg 56 267 Td (Reference ID: ${escapePdfText(receipt.reference_id)}) Tj ET`);

  // Footer
  ops.push('BT /F1 8 Tf 0.40 0.45 0.52 rg 42 120 Td (Transparency Notice: SevaSetu separates payment confirmation records from NGO-reported expenditure.) Tj ET');
  ops.push('BT /F1 8 Tf 0.40 0.45 0.52 rg 42 106 Td (Always check supporting bills and admin review status on the Impact Tracker.) Tj ET');

  const streamContent = ops.join('\n');

  const objects = [];
  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
  objects.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj');
  objects.push('3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >> endobj');
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  objects.push('5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj');
  objects.push('6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj');
  objects.push(`7 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj + '\n';
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return {
    buffer: Buffer.from(pdf, 'utf8'),
    signature: sig
  };
}

module.exports = {
  signReceiptPayload,
  buildSignedReceiptPdf
};
