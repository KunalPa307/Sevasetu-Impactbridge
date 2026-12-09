(function () {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(num) {
    const n = Number(num || 0);
    return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  function formatDate(dt) {
    if (!dt) return '—';
    const d = new Date(dt);
    if (Number.isNaN(d.getTime())) return String(dt);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function verificationBadge(status) {
    const map = {
      'Verified': 'badge-verified',
      'Pending Review': 'badge-pending',
      'Additional Information Required': 'badge-info',
      'Verification Expired / Renewal Required': 'badge-pending',
      'Rejected': 'badge-danger',
      'Suspended': 'badge-danger',
      'Not Submitted': 'badge-neutral'
    };
    const cls = map[status] || 'badge-neutral';
    if (status === 'Verified') {
      return `<span class="badge ${cls} badge-crest-inline"><img class="crest-mini-logo" src="/assets/logo.svg?v=24" alt="" /><span>✓ Verified</span><span class="crest-inline-star" title="SevaSetu Verified Crest">★</span></span>`;
    }
    const icon = status === 'Rejected' || status === 'Suspended' ? '!' : '•';
    return `<span class="badge ${cls}">${icon} ${esc(status || 'Not Submitted')}</span>`;
  }

  function sevaCrestBadge({ title = 'SevaSetu Recognition Crest', subtitle = '', stars = 5, tier = 'GOOD WORK HONOUR' } = {}) {
    const clamped = Math.max(1, Math.min(5, Math.round(Number(stars) || 1)));
    const starsHtml = Array.from({ length: 5 }, (_, i) => (
      `<span class="${i < clamped ? 'crest-star-on' : 'crest-star-off'}">${i < clamped ? '★' : '☆'}</span>`
    )).join('');

    return `
      <div class="seva-crest-badge" title="${esc(title)} (${clamped}/5 Stars)">
        <div class="seva-crest-medallion">
          <div class="seva-crest-ring">
            <img src="/assets/logo.svg?v=24" alt="SevaSetu Crest Logo" />
          </div>
          <div class="crest-stars-row" aria-label="${clamped} out of 5 stars">${starsHtml}</div>
        </div>
        <div class="seva-crest-meta">
          <span class="seva-crest-tier">${esc(tier)}</span>
          <strong class="seva-crest-title">${esc(title)}</strong>
          ${subtitle ? `<span class="seva-crest-sub">${esc(subtitle)}</span>` : ''}
        </div>
      </div>
    `;
  }

  function disclosureBadge(level) {
    const map = {
      'Independently Audited': 'badge-verified',
      'Admin Reviewed': 'badge-info',
      'Documents Submitted': 'badge-pending',
      'Self-Reported': 'badge-neutral'
    };
    return `<span class="badge ${map[level] || 'badge-neutral'}">${esc(level || 'Self-Reported')}</span>`;
  }

  function toast(message, type = 'success') {
    let container = document.getElementById('seva-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'seva-toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const item = document.createElement('div');
    item.className = `toast ${type}`;
    item.textContent = message;
    container.appendChild(item);
    setTimeout(() => item.remove(), 4200);
  }

  function animateCounter(el, targetValue, prefix = '', suffix = '') {
    const end = Number(targetValue || 0);
    const duration = 650;
    const startTime = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const val = Math.round(end * progress);
      el.textContent = `${prefix}${val.toLocaleString('en-IN')}${suffix}`;
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function openSosModal() {
    let existing = document.getElementById('seva-sos-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'seva-sos-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="sos-modal-title">
        <div class="flex-between mb-2">
          <h3 id="sos-modal-title" style="color:var(--danger);margin:0;">🚨 Emergency SOS & Immediate Assistance</h3>
          <button type="button" class="btn btn-sm btn-outline" id="sos-close-btn">Close</button>
        </div>
        <div class="alert alert-danger">
          <strong>Life-Threatening Emergency? Dial Official Services Immediately:</strong><br/>
          National Emergency: <strong>112</strong> · Ambulance: <strong>108</strong> · Women Helpline: <strong>181 / 1091</strong> · Childline: <strong>1098</strong> · Disaster: <strong>1078</strong>.<br/>
          <span class="text-xs">SevaSetu SOS alerts nearby verified NGOs on this platform and is NOT a 24/7 government emergency dispatch service.</span>
        </div>
        <form id="seva-quick-sos-form">
          <div class="grid grid-2">
            <div class="form-group">
              <label for="sos-cat">Emergency Category *</label>
              <select id="sos-cat" class="form-control" required>
                <option value="Medical Emergency">Medical Emergency</option>
                <option value="Food Emergency">Food Emergency</option>
                <option value="Shelter">Shelter</option>
                <option value="Women Safety">Women Safety</option>
                <option value="Child Protection">Child Protection</option>
                <option value="Disaster Assistance">Disaster Assistance</option>
              </select>
            </div>
            <div class="form-group">
              <label for="sos-phone">Contact Phone *</label>
              <input id="sos-phone" class="form-control" type="tel" placeholder="+91 98XXXXXXXX" required />
            </div>
          </div>
          <div class="grid grid-2">
            <div class="form-group">
              <label for="sos-name">Your Name</label>
              <input id="sos-name" class="form-control" type="text" placeholder="Your name or reporter name" />
            </div>
            <div class="form-group">
              <label for="sos-city">City / District *</label>
              <input id="sos-city" class="form-control" type="text" placeholder="e.g., Pune, Nashik, Bengaluru" required />
            </div>
          </div>
          <div class="form-group">
            <label for="sos-area">Area / Landmark</label>
            <input id="sos-area" class="form-control" type="text" placeholder="Ward, locality or nearest landmark" />
          </div>
          <div class="form-group">
            <label for="sos-desc">Brief Situation Description *</label>
            <textarea id="sos-desc" class="form-control" rows="3" required placeholder="Describe urgent need clearly..."></textarea>
          </div>
          <div class="form-group">
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:500;">
              <input type="checkbox" id="sos-geo-consent" />
              <span>Share my current GPS location (with explicit permission) to match nearby verified NGOs</span>
            </label>
            <div id="sos-geo-status" class="form-hint">Location is masked from public view and only shared with assigned NGO/admin.</div>
          </div>
          <div class="form-group">
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:500;">
              <input type="checkbox" id="sos-disclaimer-ack" required />
              <span>I understand SevaSetu is not an official 112/108 dispatch service and will call 112 in life-threatening emergencies.</span>
            </label>
          </div>
          <div class="flex-between">
            <a href="/pages/i-need-help.html" class="text-sm">Open Full Help & Tracking Portal →</a>
            <button type="submit" class="btn btn-sos">Submit SOS Alert</button>
          </div>
        </form>
        <div id="sos-modal-result" class="mt-2 hidden"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const user = window.SevaAPI.getStoredUser();
    if (user) {
      modal.querySelector('#sos-name').value = user.name || '';
      modal.querySelector('#sos-phone').value = user.phone || '';
      modal.querySelector('#sos-city').value = user.city || '';
    }

    let coords = { lat: null, lng: null };
    modal.querySelector('#sos-geo-consent').addEventListener('change', (e) => {
      const statusEl = modal.querySelector('#sos-geo-status');
      if (e.target.checked && navigator.geolocation) {
        statusEl.textContent = 'Requesting browser location permission...';
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            coords.lat = Number(pos.coords.latitude.toFixed(5));
            coords.lng = Number(pos.coords.longitude.toFixed(5));
            statusEl.textContent = `Coordinates captured (${coords.lat}, ${coords.lng}) — visible only to assigned NGO/Admin.`;
          },
          () => {
            e.target.checked = false;
            statusEl.textContent = 'Location permission declined; using city/area text only.';
          }
        );
      } else {
        coords = { lat: null, lng: null };
      }
    });

    modal.querySelector('#sos-close-btn').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });

    modal.querySelector('#seva-quick-sos-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await window.SevaAPI.post('/api/sos', {
          category: modal.querySelector('#sos-cat').value,
          contact_phone: modal.querySelector('#sos-phone').value,
          reporter_name: modal.querySelector('#sos-name').value,
          city: modal.querySelector('#sos-city').value,
          area: modal.querySelector('#sos-area').value,
          description: modal.querySelector('#sos-desc').value,
          location_consent: modal.querySelector('#sos-geo-consent').checked,
          latitude: coords.lat,
          longitude: coords.lng,
          disclaimer_acknowledged: modal.querySelector('#sos-disclaimer-ack').checked
        });
        const box = modal.querySelector('#sos-modal-result');
        box.classList.remove('hidden');
        box.innerHTML = `
          <div class="alert alert-success">
            <strong>SOS Ticket Created: <span class="mono">${esc(res.sos.sos_code)}</span></strong><br/>
            Status: ${esc(res.sos.status)} ${res.assigned_ngo_name ? `• Matched NGO: <strong>${esc(res.assigned_ngo_name)}</strong>` : ''}<br/>
            <span class="text-xs">${esc(res.safety_notice)}</span>
          </div>
        `;
        toast(`SOS ticket ${res.sos.sos_code} recorded.`);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function renderHeader() {
    const host = document.getElementById('site-header-host');
    if (!host) return;
    const user = window.SevaAPI.getStoredUser();
    const lang = window.SevaI18n.getLang();
    const path = window.location.pathname;

    const dashUrl = user ? window.SevaAuth.getDashboardPath(user.role) : '/pages/login.html';

    host.innerHTML = `
      <div id="offline-banner" class="offline-banner hidden">
        Offline Mode: Viewing cached public pages. Non-sensitive drafts will sync when back online.
      </div>
      <header class="site-header">
        <div class="container nav-inner">
          <a href="/index.html" class="brand" aria-label="SevaSetu ImpactBridge Home">
            <img src="/assets/logo.svg?v=24" alt="SevaSetu Logo" width="38" height="38" />
            <span>
              <span class="brand-seva">Seva</span><span class="brand-setu">Setu</span>
              <span class="brand-sub">ImpactBridge</span>
            </span>
          </a>

          <ul class="nav-links" id="primary-nav-links">
            <span class="nav-magic-pill" id="nav-magic-pill" aria-hidden="true"></span>
            <li>
              <a href="/pages/explore-ngos.html" class="${path.includes('explore-ngos') ? 'active' : ''}">
                <svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36z"/></svg>
                <span data-i18n="nav_explore">Explore NGOs</span>
              </a>
            </li>
            <li>
              <a href="/pages/campaigns.html" class="${path.includes('campaigns') ? 'active' : ''}">
                <svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
                <span data-i18n="nav_campaigns">Campaigns</span>
              </a>
            </li>
            <li>
              <a href="/pages/stories.html" class="${path.includes('stories') || path.includes('blog-details') ? 'active' : ''}">
                <svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>
                <span>Stories</span>
                <span class="nav-live-dot" title="Verified Stories"></span>
              </a>
            </li>
            <li>
              <a href="/pages/impact-tracker.html" class="${path.includes('impact-tracker') ? 'active' : ''}">
                <svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                <span data-i18n="nav_tracker">Impact Tracker</span>
              </a>
            </li>
            <li>
              <a href="/pages/volunteer-opportunities.html" class="${path.includes('volunteer') ? 'active' : ''}">
                <svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
                <span data-i18n="nav_volunteer">Volunteer</span>
              </a>
            </li>
            <li>
              <a href="/pages/i-need-help.html" class="${path.includes('i-need-help') ? 'active' : ''}">
                <svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M9.17 9.17L5.64 5.64M14.83 9.17l3.53-3.53M14.83 14.83l3.53 3.53M9.17 14.83l-3.53 3.53"/></svg>
                <span data-i18n="nav_help">I Need Help</span>
              </a>
            </li>
            <li>
              <a href="/pages/impact-reports.html" class="${path.includes('impact-reports') ? 'active' : ''}">
                <svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>
                <span data-i18n="nav_reports">Reports</span>
              </a>
            </li>
          </ul>

          <div class="nav-actions">
            <select id="global-lang-select" class="form-control" style="width:auto;padding:0.32rem 0.42rem;font-size:0.76rem;" aria-label="Language Selector">
              <option value="en" ${lang === 'en' ? 'selected' : ''}>EN</option>
              <option value="hi" ${lang === 'hi' ? 'selected' : ''}>हिन्दी</option>
              <option value="mr" ${lang === 'mr' ? 'selected' : ''}>मराठी</option>
            </select>
            <button type="button" class="btn-sos btn-sos-beacon" id="header-sos-btn" aria-label="Emergency SOS">
              <span class="sos-beacon-core" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#FFFFFF" stroke-width="2.6"><path d="M12 5v14M5 12h14"/></svg>
              </span>
              <span data-i18n="nav_sos">Emergency SOS</span>
              <span class="sos-badge-247">112</span>
            </button>
            ${user ? `
              <a href="${dashUrl}" class="btn btn-sm btn-primary" data-i18n="nav_dashboard">Dashboard</a>
              <button type="button" class="btn btn-sm btn-outline" id="header-logout-btn">Logout</button>
            ` : `
              <a href="/pages/login.html" class="btn btn-sm btn-outline" data-i18n="nav_login">Login</a>
              <a href="/pages/register.html" class="btn btn-sm btn-emerald" data-i18n="nav_register">Register</a>
            `}
            <button type="button" class="nav-toggle" id="nav-mobile-toggle" aria-label="Toggle menu">☰</button>
          </div>
        </div>
      </header>
    `;

    // Sliding highlight pill inside the capsule navigation dock
    const dock = host.querySelector('#primary-nav-links');
    const magicPill = host.querySelector('#nav-magic-pill');
    if (dock && magicPill) {
      const dockLinks = Array.from(dock.querySelectorAll('a'));
      const activeLink = dock.querySelector('a.active');
      const movePillTo = (target) => {
        if (!target || window.innerWidth <= 1180) {
          magicPill.style.opacity = '0';
          return;
        }
        const dockRect = dock.getBoundingClientRect();
        const linkRect = target.getBoundingClientRect();
        magicPill.style.width = `${linkRect.width}px`;
        magicPill.style.transform = `translateX(${linkRect.left - dockRect.left}px)`;
        magicPill.style.opacity = '1';
      };

      requestAnimationFrame(() => movePillTo(activeLink));
      dockLinks.forEach((a) => {
        a.addEventListener('mouseenter', () => movePillTo(a));
        a.addEventListener('focus', () => movePillTo(a));
      });
      dock.addEventListener('mouseleave', () => movePillTo(activeLink));
      window.addEventListener('resize', () => movePillTo(activeLink));
    }

    host.querySelector('#nav-mobile-toggle')?.addEventListener('click', () => {
      host.querySelector('#primary-nav-links')?.classList.toggle('open');
    });
    host.querySelector('#global-lang-select')?.addEventListener('change', (e) => {
      window.SevaI18n.setLang(e.target.value);
    });
    host.querySelector('#header-sos-btn')?.addEventListener('click', openSosModal);
    host.querySelector('#header-logout-btn')?.addEventListener('click', () => window.SevaAuth.logout());
    window.SevaI18n.applyTranslations();
  }

  function renderFooter() {
    const host = document.getElementById('site-footer-host');
    if (!host) return;
    host.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="grid grid-4">
            <div>
              <div class="flex gap-sm mb-1" style="align-items:center;">
                <img src="/assets/logo.svg?v=24" alt="SevaSetu" width="40" height="40" style="border-radius:50%;" />
                <div>
                  <strong style="color:#fff;font-size:1.1rem;">Seva<span style="color:#2ECC71;">Setu</span> · ImpactBridge</strong>
                  <div class="text-xs" style="color:#CBD5E1;">Serve • Support • Empower</div>
                </div>
              </div>
              <p class="text-sm">Connecting donors, verified NGOs, volunteers, and beneficiaries with transparent reporting and accountable social impact.</p>
              <p class="text-xs" style="color:#94A3B8;">Simulated UPI payments in dev mode. Verification badges reflect SevaSetu admin review, not government endorsement.</p>
            </div>
            <div>
              <h4>Platform</h4>
              <div class="flex" style="flex-direction:column;gap:0.4rem;">
                <a href="/pages/explore-ngos.html">Explore NGOs (Public)</a>
                <a href="/pages/campaigns.html">Fundraising Campaigns</a>
                <a href="/pages/stories.html">Stories of Change (Blogs)</a>
                <a href="/pages/impact-tracker.html">Donation Transparency Tracker</a>
                <a href="/pages/impact-reports.html">Impact Comparison & Reports</a>
                <a href="/pages/ngo-register.html">Register an NGO</a>
              </div>
            </div>
            <div>
              <h4>Community & Safety</h4>
              <div class="flex" style="flex-direction:column;gap:0.4rem;">
                <a href="/pages/volunteer-opportunities.html">Volunteer Opportunities</a>
                <a href="/pages/volunteer-register.html">Volunteer Profile</a>
                <a href="/pages/i-need-help.html">I Need Help & Emergency SOS</a>
                <a href="/pages/complaints.html">Complaints & Accountability</a>
                <a href="/pages/about.html">About ImpactBridge</a>
              </div>
            </div>
            <div>
              <h4>Governance & Official Links</h4>
              <div class="flex" style="flex-direction:column;gap:0.4rem;">
                <a href="/pages/privacy.html">Privacy Policy</a>
                <a href="/pages/terms.html">Terms & Conditions</a>
                <a href="/pages/contact.html">Contact Us</a>
                <a href="https://ngodarpan.gov.in/" target="_blank" rel="noopener noreferrer">NGO Darpan (Official) ↗</a>
                <a href="https://www.myscheme.gov.in/" target="_blank" rel="noopener noreferrer">myScheme Portal (Official) ↗</a>
              </div>
            </div>
          </div>
          <div style="border-top:1px solid rgba(255,255,255,0.12);margin-top:2rem;padding-top:1rem;" class="flex-between text-xs">
            <span>© ${new Date().getFullYear()} SevaSetu (ImpactBridge). Civic-Tech Social Impact Platform.</span>
            <div class="flex gap-sm" style="align-items:center;flex-wrap:wrap;">
              <button type="button" id="footer-mobile-qr-btn" class="btn btn-sm btn-emerald">📱 Open on Phone (QR)</button>
              <span>Emergency Helplines: 112 (National) · 108 (Ambulance) · 1091 (Women) · 1098 (Childline)</span>
            </div>
          </div>
        </div>
      </footer>
    `;

    host.querySelector('#footer-mobile-qr-btn')?.addEventListener('click', async () => {
      let existing = document.getElementById('seva-mobile-qr-modal');
      if (existing) existing.remove();
      let scanUrl = window.location.href;
      try {
        const net = await window.SevaAPI.get('/api/network-info');
        if (net.scan_origin) scanUrl = `${net.scan_origin}${window.location.pathname}${window.location.search}`;
      } catch {}
      const modal = document.createElement('div');
      modal.id = 'seva-mobile-qr-modal';
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-dialog" style="max-width:410px;text-align:center;" role="dialog" aria-modal="true">
          <div class="flex-between mb-1">
            <h3 style="margin:0;">📱 Open SevaSetu on Mobile</h3>
            <button type="button" class="btn btn-sm btn-outline" id="mob-qr-close">Close</button>
          </div>
          <p class="text-xs text-muted mb-2">Connect your phone to the same Wi-Fi and scan this QR code with your camera to browse the mobile site.</p>
          <div style="display:inline-block;padding:0.75rem;background:#fff;border:1px solid var(--border);border-radius:12px;">
            <img src="/api/qr?text=${encodeURIComponent(scanUrl)}" alt="Mobile QR Code" width="210" height="210" />
          </div>
          <div class="mono text-xs mt-2" style="word-break:break-all;background:var(--bg);padding:0.55rem;border-radius:8px;border:1px solid var(--border);">${esc(scanUrl)}</div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#mob-qr-close').addEventListener('click', () => modal.remove());
      modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    });
  }

  function initAmbientBackground() {
    if (document.getElementById('seva-ambient-bg')) return;
    const bg = document.createElement('div');
    bg.id = 'seva-ambient-bg';
    bg.className = 'seva-ambient-bg';
    bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = `
      <div class="ambient-orb orb-emerald"></div>
      <div class="ambient-orb orb-gold"></div>
      <div class="ambient-orb orb-navy"></div>
    `;
    document.body.prepend(bg);

    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (reduced || !finePointer) return;

    const spotlight = document.createElement('div');
    spotlight.className = 'seva-cursor-spotlight';
    spotlight.setAttribute('aria-hidden', 'true');
    document.body.prepend(spotlight);

    let pendingX = -999;
    let pendingY = -999;
    let spotRaf = 0;

    window.addEventListener('mousemove', (e) => {
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (spotRaf) return;
      spotRaf = requestAnimationFrame(() => {
        spotRaf = 0;
        spotlight.style.opacity = '1';
        spotlight.style.transform = `translate3d(${pendingX}px, ${pendingY}px, 0) translate(-50%, -50%)`;
      });
    }, { passive: true });

    window.addEventListener('mouseleave', () => {
      spotlight.style.opacity = '0';
    }, { passive: true });
  }

  function initLiveEventStream() {
    if (!('EventSource' in window) || window.__sevaSseBound) return;
    window.__sevaSseBound = true;
    try {
      const es = new EventSource('/api/events/stream');
      es.onmessage = (msg) => {
        try {
          const evt = JSON.parse(msg.data);
          if (!evt || evt.type === 'connected') return;
          window.dispatchEvent(new CustomEvent('sevasetu:live', { detail: evt }));
        } catch {}
      };
    } catch {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    initAmbientBackground();
    renderHeader();
    renderFooter();
    initLiveEventStream();
  });

  window.SevaUI = {
    esc,
    formatINR,
    formatDate,
    verificationBadge,
    sevaCrestBadge,
    disclosureBadge,
    toast,
    animateCounter,
    openSosModal,
    renderHeader,
    renderFooter
  };
})();
