const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');

const testDbPath = path.resolve(__dirname, '../../data/test-sevasetu.db');
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
process.env.SQLITE_PATH = testDbPath;

const app = require('../server');

test.after(() => {
  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {}
});

function dispatch(method, urlPath, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = urlPath;
    req.headers = { host: 'localhost:5050' };

    if (token) req.headers.authorization = `Bearer ${token}`;

    let rawBody = '';
    if (body !== undefined) {
      rawBody = typeof body === 'string' ? body : JSON.stringify(body);
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(Buffer.byteLength(rawBody));
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    res.assignSocket(socket);
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const fullBuf = Buffer.concat(chunks);
      const sepIdx = fullBuf.indexOf('\r\n\r\n');
      const headerStr = sepIdx !== -1 ? fullBuf.slice(0, sepIdx).toString('utf8') : '';
      const payloadBuf = sepIdx !== -1 ? fullBuf.slice(sepIdx + 4) : fullBuf;
      const payloadStr = payloadBuf.toString('utf8');
      let parsed = payloadStr;
      try {
        parsed = JSON.parse(payloadStr);
      } catch {}
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        raw: payloadBuf,
        data: parsed
      });
      return res;
    };

    res.on('error', reject);
    app(req, res);

    process.nextTick(() => {
      if (rawBody) req.push(rawBody);
      req.push(null);
    });
  });
}

async function loginWithOtp(email, password) {
  const step1 = await dispatch('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(step1.status, 200);
  assert.equal(step1.data.otp_required, true);
  assert.equal(step1.data.token, undefined);
  assert.ok(step1.data.dev_otp);

  const step2 = await dispatch('POST', '/api/auth/verify-otp', {
    body: { challenge_id: step1.data.challenge_id, otp: step1.data.dev_otp }
  });
  assert.equal(step2.status, 200);
  assert.ok(step2.data.token);
  return step2;
}

async function registerWithEmailOtp(body) {
  const step1 = await dispatch('POST', '/api/auth/register', { body });
  assert.equal(step1.status, 202);
  assert.equal(step1.data.email_verification_required, true);
  assert.ok(step1.data.challenge_id);
  assert.ok(step1.data.dev_otp);

  const step2 = await dispatch('POST', '/api/auth/verify-registration-email', {
    body: { challenge_id: step1.data.challenge_id, otp: step1.data.dev_otp }
  });
  assert.equal(step2.status, 201);
  assert.equal(step2.data.email_verified, true);
  assert.ok(step2.data.token);
  return step2;
}

test('Health, API docs, and public NGO directory work without login', async () => {
  const health = await dispatch('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.payment_mode, 'simulated');
  assert.equal(health.data.database.active_driver, 'sqlite');

  const ngoDetail = await dispatch('GET', '/api/ngos/1');
  assert.equal(ngoDetail.status, 200);
  assert.ok(Array.isArray(ngoDetail.data.ngo.leadership));
  assert.ok(ngoDetail.data.ngo.financial_breakdown.program_allocation_pct > 0);

  const docs = await dispatch('GET', '/api/docs');
  assert.equal(docs.status, 200);
  assert.ok(docs.data.endpoints);

  const ngos = await dispatch('GET', '/api/ngos');
  assert.equal(ngos.status, 200);
  assert.ok(ngos.data.ngos.length >= 6);
});

test('Public registration blocks super_admin role escalation', async () => {
  const res = await dispatch('POST', '/api/auth/register', {
    body: {
      name: 'Attacker',
      email: `attacker_${Date.now()}@test.org`,
      password: 'Password123',
      role: 'super_admin'
    }
  });
  assert.equal(res.status, 403);
});

test('RBAC prevents Donor from accessing Super Admin verifications or Beneficiary private requests', async () => {
  const login = await loginWithOtp('donor@sevasetu.org', 'SevaSetu@2026');
  const donorToken = login.data.token;

  const adminCheck = await dispatch('GET', '/api/admin/verifications', { token: donorToken });
  assert.equal(adminCheck.status, 403);

  const benCheck = await dispatch('GET', '/api/assistance-requests/inbox', { token: donorToken });
  assert.equal(benCheck.status, 403);
});

test('Donations block raw UPI PINs and create simulated UPI records with 6-step tracker', async () => {
  const blocked = await dispatch('POST', '/api/donations', {
    body: { campaign_id: 1, amount: 500, upi_pin: '1234' }
  });
  assert.equal(blocked.status, 400);

  const created = await dispatch('POST', '/api/donations', {
    body: { campaign_id: 1, amount: 1200, donor_name: 'Test Supporter', payment_method: 'UPI', upi_vpa: 'test@okicici' }
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.donation.is_simulated, 1);

  const tracker = await dispatch('GET', `/api/donations/lookup/${created.data.donation.reference_id}`);
  assert.equal(tracker.status, 200);
  assert.equal(tracker.data.journey.steps.length, 6);
  assert.ok(tracker.data.journey.donation.ngo_registration_number);
  assert.ok(tracker.data.journey.donation.ngo_upi_id);

  const net = await dispatch('GET', '/api/network-info');
  assert.equal(net.status, 200);
  assert.ok(net.data.scan_origin);

  const receipt = await dispatch('GET', `/api/donations/${created.data.donation.id}/receipt`);
  assert.equal(receipt.status, 200);
  assert.equal(receipt.data.receipt.is_simulated, true);
  assert.equal(receipt.data.receipt.digital_signature.algorithm, 'HMAC-SHA256');

  const pdfRes = await dispatch('GET', `/api/donations/${created.data.donation.id}/receipt.pdf`);
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers['content-type'], 'application/pdf');
  const pdfText = pdfRes.raw.toString('utf8');
  assert.ok(pdfText.startsWith('%PDF-1.4'));
  assert.ok(pdfText.includes('DIGITALLY SIGNED RECEIPT CERTIFICATE'));
  assert.ok(pdfText.includes('HMAC-SHA256'));
  assert.ok(pdfText.includes('Scan to Verify Receipt'));

  const qrRes = await dispatch('GET', `/api/qr?text=${encodeURIComponent('upi://pay?pa=vidyasetu.edu@okicici&am=1000&cu=INR')}`);
  assert.equal(qrRes.status, 200);
  assert.ok(String(qrRes.headers['content-type']).startsWith('image/svg+xml'));
  assert.ok(qrRes.raw.toString('utf8').includes('<svg'));
});

test('NGO creation never auto-verifies and requires Super Admin review', async () => {
  const ngoLogin = await loginWithOtp('ngo.vidya@sevasetu.org', 'SevaSetu@2026');
  const ngoToken = ngoLogin.data.token;

  const newNgo = await dispatch('POST', '/api/ngos', {
    token: ngoToken,
    body: {
      name: `Test Civic Trust ${Date.now()}`,
      mission: 'Testing non-auto-verification workflow.',
      cause_category: 'Education',
      city: 'Nagpur',
      state: 'Maharashtra'
    }
  });
  assert.equal(newNgo.status, 201);
  assert.equal(newNgo.data.ngo.verification_status, 'Not Submitted');

  const adminLogin = await loginWithOtp('admin@sevasetu.org', 'SevaSetu@2026');
  const reviewed = await dispatch('PUT', `/api/admin/verifications/${newNgo.data.ngo.id}`, {
    token: adminLogin.data.token,
    body: { verification_status: 'Verified', review_notes: 'Verified in automated test.' }
  });
  assert.equal(reviewed.status, 200);
  assert.equal(reviewed.data.ngo.verification_status, 'Verified');
});

test('Beneficiary request requires consent and SOS requires disclaimer acknowledgement', async () => {
  const benLogin = await loginWithOtp('beneficiary@sevasetu.org', 'SevaSetu@2026');
  const benToken = benLogin.data.token;

  const noConsent = await dispatch('POST', '/api/assistance-requests', {
    token: benToken,
    body: { category: 'Food', title: 'Ration Help', description: 'Need food', city: 'Pune', state: 'Maharashtra', consent_given: false }
  });
  assert.equal(noConsent.status, 400);

  const sosNoAck = await dispatch('POST', '/api/sos', {
    body: { category: 'Food Emergency', contact_phone: '+919800001111', city: 'Pune', description: 'Urgent ration needed', disclaimer_acknowledged: false }
  });
  assert.equal(sosNoAck.status, 400);

  const sosOk = await dispatch('POST', '/api/sos', {
    body: { category: 'Food Emergency', contact_phone: '+919800001111', city: 'Pune', description: 'Urgent ration needed', disclaimer_acknowledged: true }
  });
  assert.equal(sosOk.status, 201);
  assert.ok(sosOk.data.sos.sos_code.startsWith('SOS-'));
});

test('Multilingual assistant responds in Hindi and returns official portal links', async () => {
  const res = await dispatch('POST', '/api/assistant/query', {
    body: { language: 'hi', query: 'government scheme yojana' }
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.language, 'hi');
  assert.ok(res.data.links.length >= 1);
});

test('Impact scorecard exposes formula methodologies and analytics works', async () => {
  const sc = await dispatch('GET', '/api/ngos/1/scorecard');
  assert.equal(sc.status, 200);
  assert.equal(sc.data.scorecard.indicators.length, 5);
  assert.ok(sc.data.scorecard.indicators[0].methodology);

  const analytics = await dispatch('GET', '/api/impact-reports/analytics');
  assert.equal(analytics.status, 200);
  assert.ok(analytics.data.totals.total_ngos >= 10);
  assert.ok(analytics.data.totals.total_volunteers_enrolled >= 3);
  assert.ok(analytics.data.all_ngos_ledger.length >= 10);

  const tnNgos = await dispatch('GET', '/api/ngos?state=Tamil%20Nadu');
  assert.equal(tnNgos.status, 200);
  assert.ok(tnNgos.data.ngos.some((n) => n.state === 'Tamil Nadu'));
  assert.ok(tnNgos.data.platform_summary.total_enrolled_ngos >= 10);
});

test('Google sign-in endpoint works in dev mode and never grants super_admin', async () => {
  const cfg = await dispatch('GET', '/api/auth/google-config');
  assert.equal(cfg.status, 200);

  const gLogin = await dispatch('POST', '/api/auth/google', {
    body: {
      email: `google.test.${Date.now()}@gmail.com`,
      name: 'Google Test User',
      role: 'super_admin',
      state: 'Kerala'
    }
  });
  assert.equal(gLogin.status, 200);
  assert.ok(gLogin.data.token);
  assert.equal(gLogin.data.user.role, 'donor');
});

test('Dynamic counters increment immediately when a new NGO, volunteer, or donation is added', async () => {
  const before = await dispatch('GET', '/api/impact-reports/analytics');
  const beforeNgos = before.data.totals.total_ngos;
  const beforeVols = before.data.totals.total_volunteers_enrolled;

  const volReg = await registerWithEmailOtp({
    name: 'New Volunteer',
    email: `vol_${Date.now()}@test.org`,
    password: 'Password123',
    role: 'volunteer',
    state: 'Kerala'
  });
  assert.equal(volReg.status, 201);

  const ngoLogin = await loginWithOtp('ngo.vidya@sevasetu.org', 'SevaSetu@2026');
  const ngoCreate = await dispatch('POST', '/api/ngos', {
    token: ngoLogin.data.token,
    body: {
      name: `Live Counter Trust ${Date.now()}`,
      mission: 'Verify dynamic counter increment.',
      cause_category: 'Education',
      city: 'Kochi',
      state: 'Kerala'
    }
  });
  assert.equal(ngoCreate.status, 201);

  const after = await dispatch('GET', '/api/impact-reports/analytics');
  assert.equal(after.data.totals.total_ngos, beforeNgos + 1);
  assert.equal(after.data.totals.total_volunteers_enrolled, beforeVols + 1);
  assert.equal(after.data.all_ngos_ledger.length, beforeNgos + 1);
});

test('Haversine SOS matching, password reset, private upload RBAC, and magic-byte guard work', async () => {
  const sosGeo = await dispatch('POST', '/api/sos', {
    body: {
      category: 'Medical Emergency',
      contact_phone: '+919800002222',
      city: 'Chennai',
      location_consent: true,
      latitude: 13.08,
      longitude: 80.27,
      description: 'Near Besant Nagar',
      disclaimer_acknowledged: true
    }
  });
  assert.equal(sosGeo.status, 201);
  assert.equal(sosGeo.data.assigned_ngo_name, 'Kaveri Coastal Child Welfare Society');
  assert.ok(sosGeo.data.distance_km < 5);

  // Magic-byte validation blocks fake PDF
  const { hasValidMagicBytes, stripJpegExif } = require('../middleware/upload');
  const fakeFile = path.resolve(__dirname, '../../data/fake-test.pdf');
  fs.writeFileSync(fakeFile, '<html>not a pdf</html>');
  assert.equal(hasValidMagicBytes(fakeFile, '.pdf'), false);
  fs.unlinkSync(fakeFile);

  // EXIF stripping removes APP1 (0xFF 0xE1) metadata segment from JPEG
  const fakeJpg = path.resolve(__dirname, '../../data/exif-test.jpg');
  const jpgWithExif = Buffer.from([
    0xff, 0xd8,             // SOI
    0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66, // APP1 EXIF segment
    0xff, 0xda, 0x00, 0x02, 0xff, 0xd9              // SOS + EOI
  ]);
  fs.writeFileSync(fakeJpg, jpgWithExif);
  stripJpegExif(fakeJpg);
  const stripped = fs.readFileSync(fakeJpg);
  assert.equal(stripped.includes(Buffer.from('Exif')), false);
  fs.unlinkSync(fakeJpg);

  // Cookie auth + logout test (via OTP verification)
  const loginRes = await loginWithOtp('donor@sevasetu.org', 'SevaSetu@2026');
  const setCookie = String(loginRes.headers['set-cookie'] || '');
  assert.ok(setCookie.includes('sevasetu_token='));
  assert.ok(setCookie.toLowerCase().includes('httponly'));
  assert.equal(setCookie.toLowerCase().includes('max-age='), false);

  // Private uploads require auth
  const unauthPriv = await dispatch('GET', '/api/private-uploads/secret.pdf');
  assert.equal(unauthPriv.status, 401);

  // Password reset flow
  const forgot = await dispatch('POST', '/api/auth/forgot-password', {
    body: { email: 'donor@sevasetu.org' }
  });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.data.dev_reset_token);

  const reset = await dispatch('POST', '/api/auth/reset-password', {
    body: { token: forgot.data.dev_reset_token, new_password: 'SevaSetu@2026' }
  });
  assert.equal(reset.status, 200);
});

test('Stories of Change blogs enforce Verified-NGO-only publishing, CRUD, and category filters', async () => {
  const pubRes = await dispatch('GET', '/api/blogs');
  assert.equal(pubRes.status, 200);
  assert.ok(pubRes.data.blogs.length >= 6);
  assert.ok(pubRes.data.blogs.every((b) => b.ngo_verification_status === 'Verified'));

  // Unverified NGO (HaritGram id 3 owned by ngo.harit) cannot publish
  const unverifiedLogin = await loginWithOtp('ngo.harit@sevasetu.org', 'SevaSetu@2026');
  const unverifiedAttempt = await dispatch('POST', '/api/blogs', {
    token: unverifiedLogin.data.token,
    body: {
      ngo_id: 3,
      title: 'Unverified Story Attempt',
      category: 'Environment',
      summary: 'Should be blocked.',
      content: 'Unverified NGO must not publish.'
    }
  });
  assert.equal(unverifiedAttempt.status, 403);

  // Verified NGO (VidyaSetu id 1 owned by ngo.vidya) creates, edits, filters & deletes
  const verifiedLogin = await loginWithOtp('ngo.vidya@sevasetu.org', 'SevaSetu@2026');
  const created = await dispatch('POST', '/api/blogs', {
    token: verifiedLogin.data.token,
    body: {
      ngo_id: 1,
      title: 'Velhe Village Solar Night Library Launch',
      category: 'Education',
      summary: '50 students joined our new solar study hub.',
      content: 'Full ground report with actual community photos.',
      image_url: '/assets/images/cause-education.jpg',
      status: 'Published'
    }
  });
  assert.equal(created.status, 201);
  const blogId = created.data.blog.id;

  const catRes = await dispatch('GET', '/api/blogs?category=Education');
  assert.equal(catRes.status, 200);
  assert.ok(catRes.data.blogs.some((b) => b.id === blogId));

  // Another NGO cannot modify VidyaSetu's blog
  const forbiddenEdit = await dispatch('PUT', `/api/blogs/${blogId}`, {
    token: unverifiedLogin.data.token,
    body: { title: 'Tamper attempt' }
  });
  assert.equal(forbiddenEdit.status, 403);

  const updated = await dispatch('PUT', `/api/blogs/${blogId}`, {
    token: verifiedLogin.data.token,
    body: { title: 'Velhe Solar Night Library — Updated', status: 'Published' }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.blog.title, 'Velhe Solar Night Library — Updated');

  const del = await dispatch('DELETE', `/api/blogs/${blogId}`, {
    token: verifiedLogin.data.token
  });
  assert.equal(del.status, 200);
});

test('Two-step OTP login rejects bad codes, locks after 5 tries, and login.html has no demo buttons', async () => {
  const step1 = await dispatch('POST', '/api/auth/login', {
    body: { email: 'donor@sevasetu.org', password: 'SevaSetu@2026' }
  });
  assert.equal(step1.status, 200);
  assert.equal(step1.data.otp_required, true);
  assert.equal(step1.data.token, undefined);

  const wrongOtp = step1.data.dev_otp === '000000' ? '999999' : '000000';
  for (let i = 0; i < 4; i += 1) {
    const failRes = await dispatch('POST', '/api/auth/verify-otp', {
      body: { challenge_id: step1.data.challenge_id, otp: wrongOtp }
    });
    assert.equal(failRes.status, 401);
  }
  const lockRes = await dispatch('POST', '/api/auth/verify-otp', {
    body: { challenge_id: step1.data.challenge_id, otp: wrongOtp }
  });
  assert.equal(lockRes.status, 429);

  // Valid OTP should be rejected once challenge is locked
  const afterLock = await dispatch('POST', '/api/auth/verify-otp', {
    body: { challenge_id: step1.data.challenge_id, otp: step1.data.dev_otp }
  });
  assert.equal(afterLock.status, 400);

  // Verify demo login UI was completely removed from login.html
  const loginHtml = fs.readFileSync(path.resolve(__dirname, '../../frontend/pages/login.html'), 'utf8');
  assert.equal(loginHtml.includes('demo-btn'), false);
  assert.equal(loginHtml.includes('SevaSetu@2026'), false);
});

test('All 27 frontend HTML pages exist and local asset references resolve cleanly', () => {
  const feDir = path.resolve(__dirname, '../../frontend');
  const pageFiles = fs.readdirSync(path.join(feDir, 'pages')).filter((f) => f.endsWith('.html'));
  const allHtml = [path.join(feDir, 'index.html'), ...pageFiles.map((f) => path.join(feDir, 'pages', f))];
  assert.equal(allHtml.length, 27);

  const missing = [];
  for (const file of allHtml) {
    const html = fs.readFileSync(file, 'utf8');
    for (const match of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
      const cleanPath = match[1].split('?')[0].split('#')[0];
      if (cleanPath.startsWith('/api/') || cleanPath.includes('${')) continue;
      const diskPath = path.join(feDir, cleanPath);
      if (!fs.existsSync(diskPath)) {
        missing.push(`${path.basename(file)} -> ${cleanPath}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('Email verification OTP on registration, Razorpay gateway config, and official receipt stamp', async () => {
  const email = `verify.reg.${Date.now()}@test.org`;
  const step1 = await dispatch('POST', '/api/auth/register', {
    body: {
      name: 'Verified Registrant',
      email,
      password: 'Password123',
      role: 'donor',
      state: 'Karnataka'
    }
  });
  assert.equal(step1.status, 202);
  assert.equal(step1.data.email_verification_required, true);
  assert.ok(step1.data.challenge_id);
  assert.ok(step1.data.dev_otp);

  const badOtp = step1.data.dev_otp === '000000' ? '999999' : '000000';
  const rejected = await dispatch('POST', '/api/auth/verify-registration-email', {
    body: { challenge_id: step1.data.challenge_id, otp: badOtp }
  });
  assert.equal(rejected.status, 401);

  const verified = await dispatch('POST', '/api/auth/verify-registration-email', {
    body: { challenge_id: step1.data.challenge_id, otp: step1.data.dev_otp }
  });
  assert.equal(verified.status, 201);
  assert.equal(verified.data.email_verified, true);
  assert.equal(verified.data.user.email, email);
  assert.ok(verified.data.token);

  const gwCfg = await dispatch('GET', '/api/donations/gateway-config');
  assert.equal(gwCfg.status, 200);
  assert.equal(typeof gwCfg.data.razorpay_enabled, 'boolean');

  if (!gwCfg.data.razorpay_enabled) {
    const orderFail = await dispatch('POST', '/api/donations/create-order', {
      body: { campaign_id: 1, amount: 500 }
    });
    assert.equal(orderFail.status, 400);
  }

  const pdfRes = await dispatch('GET', '/api/donations/1/receipt.pdf');
  assert.equal(pdfRes.status, 200);
  const pdfText = pdfRes.raw.toString('utf8');
  assert.ok(pdfText.includes('SEVASETU NGO'));
  assert.ok(pdfText.includes('VERIFIED RCPT'));
  assert.ok(pdfText.includes('TEST STAMPED') || pdfText.includes('OFFICIAL SEAL'));

  const donateHtml = fs.readFileSync(path.resolve(__dirname, '../../frontend/pages/donate.html'), 'utf8');
  assert.ok(donateHtml.includes('receipt-stamp-host'));
  assert.ok(donateHtml.includes('gateway-mode-banner'));

  // Session-only user storage & zero visible "3D" UI text
  const apiJs = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/api.js'), 'utf8');
  assert.ok(apiJs.includes('sessionStorage.getItem(TOKEN_KEY)'));
  assert.equal(apiJs.includes('localStorage.setItem(TOKEN_KEY'), false);

  const globeJs = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/impact-globe-3d.js'), 'utf8');
  const expJs = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/3d-experience.js'), 'utf8');
  const mapJs = fs.readFileSync(path.resolve(__dirname, '../../frontend/js/map.js'), 'utf8');
  assert.equal(globeJs.includes('Interactive 3D Humanitarian Ecosystem'), false);
  assert.equal(expJs.includes('3D Story'), false);
  assert.equal(mapJs.includes('3D View'), false);
});
