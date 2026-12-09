(function () {
  function fmtINR(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  /**
   * Generates a 3D spherical dot-matrix Earth with simplified continental clusters
   * (highlighting South Asia / India in gold-amber) plus per-dot radial explosion seeds.
   */
  function createEarthDots() {
    const dots = [];
    const regions = [
      { latMin: 8, latMax: 35, lngMin: 68, lngMax: 95, step: 3.3, india: true },
      { latMin: 20, latMax: 64, lngMin: -8, lngMax: 66, step: 6.2, india: false },
      { latMin: 22, latMax: 66, lngMin: 96, lngMax: 142, step: 6.2, india: false },
      { latMin: -32, latMax: 32, lngMin: -14, lngMax: 48, step: 6.0, india: false },
      { latMin: 18, latMax: 62, lngMin: -125, lngMax: -62, step: 6.8, india: false },
      { latMin: -46, latMax: 10, lngMin: -78, lngMax: -36, step: 6.6, india: false },
      { latMin: -38, latMax: -12, lngMin: 115, lngMax: 152, step: 6.4, india: false }
    ];

    let idx = 0;
    for (const r of regions) {
      for (let lat = r.latMin; lat <= r.latMax; lat += r.step) {
        for (let lng = r.lngMin; lng <= r.lngMax; lng += r.step) {
          if (((Math.abs(Math.sin(lat * 12.7 + lng * 4.3)) * 100) % 10) > 2.1) {
            idx += 1;
            const seed = Math.abs(Math.sin(idx * 19.31 + lat));
            dots.push({
              lat: (lat * Math.PI) / 180,
              lng: (lng * Math.PI) / 180,
              india: r.india,
              blastScale: 0.42 + seed * 0.95,
              swirlSpeed: (idx % 2 === 0 ? 1 : -1) * (0.25 + seed * 0.55),
              driftY: (Math.cos(idx * 7.1) * 0.24)
            });
          }
        }
      }
    }
    return dots;
  }

  /**
   * Extra 3D energy spark particles seeded inside the planet core for the hover burst.
   */
  function createBurstSparks(count) {
    const palette = ['#2ECC71', '#FCA311', '#38BDF8', '#F59E0B', '#34D399'];
    return Array.from({ length: count }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const seed = Math.abs(Math.sin(i * 43.17));
      return {
        nx: Math.sin(phi) * Math.cos(theta),
        ny: Math.cos(phi),
        nz: Math.sin(phi) * Math.sin(theta),
        dist: 0.45 + seed * 1.15,
        size: 1.4 + seed * 2.4,
        spin: (i % 2 === 0 ? 1 : -1) * (0.4 + seed * 0.9),
        color: palette[i % palette.length]
      };
    });
  }

  function causeVectorSvg(id) {
    switch (id) {
      case 'food':
        return `<svg viewBox="0 0 32 32" width="28" height="28" fill="none" aria-hidden="true">
          <path d="M5 17h22c0 5.5-4.8 9.5-11 9.5S5 22.5 5 17z" fill="#F59E0B" fill-opacity="0.22" stroke="#FBBF24" stroke-width="2" stroke-linejoin="round"/>
          <path d="M11 26.5h10" stroke="#FDE68A" stroke-width="2" stroke-linecap="round"/>
          <path d="M11 14c0-3.2 2-5.2 2-8M16 13.5c0-3.8 2-6 2-9M21 14c0-3.2 1.8-5 1.8-7.5" stroke="#FCD34D" stroke-width="2" stroke-linecap="round"/>
          <circle cx="13" cy="8" r="1.3" fill="#FDE68A"/><circle cx="18" cy="6.5" r="1.3" fill="#FDE68A"/>
        </svg>`;
      case 'edu':
        return `<svg viewBox="0 0 32 32" width="28" height="28" fill="none" aria-hidden="true">
          <path d="M16 5L3 11.5 16 18l13-6.5L16 5z" fill="#38BDF8" fill-opacity="0.28" stroke="#7DD3FC" stroke-width="2" stroke-linejoin="round"/>
          <path d="M8 14.5v6.2c0 2.3 3.6 4.3 8 4.3s8-2 8-4.3v-6.2" stroke="#38BDF8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M27 12.5v8.5" stroke="#FCA311" stroke-width="2" stroke-linecap="round"/>
          <circle cx="27" cy="22.5" r="1.6" fill="#FCA311"/>
        </svg>`;
      case 'relief':
        return `<svg viewBox="0 0 32 32" width="28" height="28" fill="none" aria-hidden="true">
          <path d="M16 3.5L6 7.8v7.6c0 6.5 4.3 11.7 10 13.4 5.7-1.7 10-6.9 10-13.4V7.8L16 3.5z" fill="#FCA311" fill-opacity="0.22" stroke="#FBBF24" stroke-width="2" stroke-linejoin="round"/>
          <path d="M16 10.5v9M11.5 15h9" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
        </svg>`;
      case 'health':
        return `<svg viewBox="0 0 32 32" width="28" height="28" fill="none" aria-hidden="true">
          <path d="M16 26.5s-9.5-5.6-9.5-12.5c0-3.2 2.4-5.7 5.5-5.7 1.8 0 3.3.9 4 2.3.7-1.4 2.2-2.3 4-2.3 3.1 0 5.5 2.5 5.5 5.7 0 6.9-9.5 12.5-9.5 12.5z" fill="#2ECC71" fill-opacity="0.26" stroke="#4ADE80" stroke-width="2" stroke-linejoin="round"/>
          <path d="M9.5 16h3.2l1.8-3.8 2.8 6.8 1.9-3h3.3" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;
      case 'env':
      default:
        return `<svg viewBox="0 0 32 32" width="28" height="28" fill="none" aria-hidden="true">
          <path d="M25.5 6.5C15.5 6.5 8.5 12 8.5 20.5c0 1.4.3 2.7.7 3.8 8.3-.2 16.3-5.8 16.3-17.8z" fill="#34D399" fill-opacity="0.28" stroke="#6EE7B7" stroke-width="2" stroke-linejoin="round"/>
          <path d="M7.5 26.5c3-5.2 7.5-9.5 13.5-13.5" stroke="#A7F3D0" stroke-width="2" stroke-linecap="round"/>
          <circle cx="10.5" cy="10.5" r="2.2" fill="#38BDF8" fill-opacity="0.85"/>
        </svg>`;
    }
  }

  function render3DImpactGlobe(containerId, analytics = {}) {
    const host = document.getElementById(containerId);
    if (!host) return;

    const t = analytics.totals || {};
    const camps = analytics.campaign_comparison || [];

    const byCause = (kw) => {
      const matched = camps.filter((c) => String(c.category || '').toLowerCase().includes(kw));
      const raised = matched.reduce((s, c) => s + Number(c.amount_collected || 0), 0);
      const ben = matched.reduce((s, c) => s + Number(c.reported_beneficiaries || 0), 0);
      return { count: matched.length, raised, ben };
    };

    const edu = byCause('edu');
    const hlth = byCause('health');
    const food = byCause('food');
    const env = byCause('env');
    const rel = byCause('relief');

    const floatingIcons = [
      {
        id: 'relief', label: 'Relief', x: 50, y: 10, stagger: 0,
        accent: '#FCA311', glow: 'rgba(252, 163, 17, 0.45)',
        title: 'Disaster Relief & Emergency SOS',
        stats: `${rel.count} active campaign(s) · ${fmtINR(rel.raised)} raised · 24x7 Helpline`,
        shards: ['🚨', '🤝', '₹', '✓']
      },
      {
        id: 'edu', label: 'Education', x: 15, y: 24, stagger: 55,
        accent: '#38BDF8', glow: 'rgba(56, 189, 248, 0.45)',
        title: 'Education & Digital Literacy',
        stats: `${edu.count} active campaign(s) · ${fmtINR(edu.raised)} raised · ${edu.ben} students reached`,
        shards: ['📚', '☀️', '₹', '✓']
      },
      {
        id: 'health', label: 'Healthcare', x: 85, y: 24, stagger: 95,
        accent: '#2ECC71', glow: 'rgba(46, 204, 113, 0.48)',
        title: 'Primary Healthcare & Mobile Clinics',
        stats: `${hlth.count} active campaign(s) · ${fmtINR(hlth.raised)} raised · ${hlth.ben} screened`,
        shards: ['❤️', '🚑', '₹', '✓']
      },
      {
        id: 'food', label: 'Food', x: 11, y: 60, stagger: 135,
        accent: '#F59E0B', glow: 'rgba(245, 158, 11, 0.45)',
        title: 'Food Security & Ration Kits',
        stats: `${food.count} active campaign(s) · ${fmtINR(food.raised)} raised · ${food.ben} served`,
        shards: ['🍲', '🌾', '₹', '✓']
      },
      {
        id: 'env', label: 'Environment', x: 89, y: 58, stagger: 175,
        accent: '#34D399', glow: 'rgba(52, 211, 153, 0.48)',
        title: 'Watershed & Green Livelihoods',
        stats: `${env.count} active campaign(s) · ${fmtINR(env.raised)} raised · ${env.ben} reached`,
        shards: ['🌳', '💧', '₹', '✓']
      }
    ];

    host.innerHTML = `
      <div class="globe-stage-section">
        <div class="container">
          <div class="flex-between mb-3">
            <div>
              <div class="flex gap-sm" style="align-items:center;">
                <span class="live-pulse-dot"></span>
                <span class="text-xs" style="color:#2ECC71;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">Interactive Humanitarian Ecosystem</span>
              </div>
              <h2 style="color:#FFFFFF;margin:0.25rem 0 0;">Connected Humanity & Verified Social Impact</h2>
              <p class="text-sm mb-0" style="color:#CBD5E1;">Hover your cursor onto the revolving Earth to burst open all 5 core humanitarian missions</p>
            </div>
            <a href="/pages/campaigns.html" class="btn btn-emerald btn-sm" data-motion="magnetic">Explore Causes →</a>
          </div>

          <div class="globe-stage-grid">
            <!-- Left Glassmorphism Stat Cards (Preserved Unchanged) -->
            <div class="flex" style="flex-direction:column;gap:0.9rem;">
              <div class="glass-stat-card">
                <div class="text-xs" style="color:#94A3B8;font-weight:700;">ENROLLED NGO NETWORK</div>
                <div style="font-size:1.75rem;font-weight:800;color:#2ECC71;">${t.verified_ngos || 0} <span style="font-size:1rem;color:#CBD5E1;">/ ${t.total_ngos || 0} Total</span></div>
                <div class="text-xs" style="color:#CBD5E1;">Spanning ${t.states_covered || 0} Indian States & UTs</div>
              </div>
              <div class="glass-stat-card">
                <div class="text-xs" style="color:#94A3B8;font-weight:700;">VOLUNTEERS & CITIZENS</div>
                <div style="font-size:1.75rem;font-weight:800;color:#FCA311;">${t.total_volunteers_enrolled || 0} <span style="font-size:1rem;color:#CBD5E1;">Volunteers</span></div>
                <div class="text-xs" style="color:#CBD5E1;">${t.total_donors_enrolled || 0} Donors · ${t.total_beneficiaries_enrolled || 0} Beneficiaries</div>
              </div>
            </div>

            <!-- Center Interactive 3D Revolving Earth -> Hover Explodes Into 5 Cause Symbols -->
            <div class="globe-viewport" id="${containerId}-viewport">
              <div class="globe-explode-hint">
                <span class="globe-explode-hint-dot"></span>
                <span>Hover Earth to Explode 5 Causes</span>
              </div>
              <div class="globe-ground-shadow"></div>
              <canvas class="globe-canvas" id="${containerId}-canvas"></canvas>

              <!-- 3D Sculpted Helping Hands Cradling the Globe -->
              <svg class="globe-hands-cradle" viewBox="0 0 320 130" aria-hidden="true">
                <defs>
                  <linearGradient id="hand-left-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#FCA311" stop-opacity="0.92"/>
                    <stop offset="55%" stop-color="#2ECC71" stop-opacity="0.88"/>
                    <stop offset="100%" stop-color="#14213D" stop-opacity="0.95"/>
                  </linearGradient>
                  <linearGradient id="hand-right-grad" x1="100%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.9"/>
                    <stop offset="55%" stop-color="#2ECC71" stop-opacity="0.88"/>
                    <stop offset="100%" stop-color="#14213D" stop-opacity="0.95"/>
                  </linearGradient>
                </defs>
                <path d="M18 82 C36 62, 60 66, 86 84 C112 102, 134 106, 154 106 C142 120, 108 124, 72 114 C44 106, 22 96, 18 82 Z" fill="url(#hand-left-grad)" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
                <path d="M52 70 C74 74, 106 90, 138 98" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2" stroke-linecap="round"/>
                <path d="M302 82 C284 62, 260 66, 234 84 C208 102, 186 106, 166 106 C178 120, 212 124, 248 114 C276 106, 298 96, 302 82 Z" fill="url(#hand-right-grad)" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
                <path d="M268 70 C246 74, 214 90, 182 98" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2" stroke-linecap="round"/>
                <path d="M126 108 Q160 122 194 108" fill="none" stroke="#FCA311" stroke-width="3" stroke-linecap="round"/>
              </svg>

              <!-- 5 Cause Orbs Released From Exploding Earth on Hover -->
              ${floatingIcons.map((ic, idx) => `
                <div
                  class="cause-orb-anchor"
                  data-cause-id="${ic.id}"
                  style="--tx:${ic.x}%;--ty:${ic.y}%;--stagger:${ic.stagger}ms;--float-delay:${idx * 240}ms;--cause-accent:${ic.accent};--cause-glow:${ic.glow};"
                >
                  <div class="orb-shard s1">${ic.shards[0]}</div>
                  <div class="orb-shard s2">${ic.shards[1]}</div>
                  <div class="orb-shard s3">${ic.shards[2]}</div>
                  <div class="orb-shard s4">${ic.shards[3]}</div>
                  <div class="cause-orb-popover">
                    <strong style="color:${ic.accent};">${ic.title}</strong>
                    <div style="margin-top:3px;color:#E2E8F0;">${ic.stats}</div>
                  </div>
                  <button type="button" class="cause-orb-btn" onclick="window.location.href='/pages/campaigns.html'" aria-label="${ic.title}">
                    <span class="orb-symbol-svg">${causeVectorSvg(ic.id)}</span>
                    <span class="orb-lbl">${ic.label}</span>
                  </button>
                </div>
              `).join('')}
            </div>

            <!-- Right Glassmorphism Stat Cards (Preserved Unchanged) -->
            <div class="flex" style="flex-direction:column;gap:0.9rem;">
              <div class="glass-stat-card">
                <div class="text-xs" style="color:#94A3B8;font-weight:700;">SIMULATED UPI CONTRIBUTIONS</div>
                <div style="font-size:1.75rem;font-weight:800;color:#FFFFFF;">${fmtINR(t.total_collected_inr || 0)}</div>
                <div class="text-xs" style="color:#2ECC71;">Reported Spent: ${fmtINR(t.total_reported_spent_inr || 0)}</div>
              </div>
              <div class="glass-stat-card">
                <div class="text-xs" style="color:#94A3B8;font-weight:700;">REPORTED SOCIAL IMPACT</div>
                <div style="font-size:1.75rem;font-weight:800;color:#2ECC71;">${Number(t.total_reported_beneficiaries || 0).toLocaleString('en-IN')}</div>
                <div class="text-xs" style="color:#CBD5E1;">Beneficiaries · ${t.approved_activities || 0} Approved Activities</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const viewport = document.getElementById(`${containerId}-viewport`);
    const canvas = document.getElementById(`${containerId}-canvas`);
    const ctx = canvas.getContext('2d');
    const dots = createEarthDots();
    const sparks = createBurstSparks(96);
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const stars = Array.from({ length: 48 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.4,
      a: 0.22 + Math.random() * 0.55,
      twinkle: i * 0.6
    }));

    const coins = Array.from({ length: 8 }, (_, i) => ({
      angle: (i * Math.PI * 2) / 8,
      orbitR: 156 + (i % 2) * 20,
      inclination: i % 2 === 0 ? 0.34 : -0.28,
      yOffset: ((i % 3) - 1) * 24,
      speed: 0.011 + (i % 3) * 0.003
    }));

    let rotY = -1.38;
    let targetTiltX = 0.22;
    let tiltX = 0.22;
    let parallaxX = 0;
    let parallaxY = 0;
    let isDragging = false;
    let lastMouseX = 0;
    let dragDistance = 0;
    let pointerPinned = false;
    let hoveredCauseId = null;

    // Spring state for Earth explosion (0 = revolving solid Earth, 1 = exploded galaxy + 5 causes)
    let targetExplode = 0;
    let explodeProg = 0;
    let explodeVel = 0;
    let shockwave = 0;
    let pulseTick = 0;
    let rafId = 0;

    function setExplodedState(active) {
      targetExplode = active ? 1 : 0;
      viewport.classList.toggle('is-exploded', active);
      if (active && explodeProg < 0.25) {
        shockwave = 0.02;
      }
      if (reduced) {
        explodeProg = targetExplode;
        frame();
      }
    }

    function resizeCanvas() {
      const rect = viewport.getBoundingClientRect();
      const w = rect.width || 520;
      const h = rect.height || 490;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    let dims = resizeCanvas();

    viewport.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') {
        setExplodedState(true);
      }
    });

    viewport.addEventListener('pointermove', (e) => {
      const r = viewport.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      parallaxX = nx * 18;
      parallaxY = ny * 14;
      targetTiltX = 0.22 + ny * 0.42;
      if (e.pointerType !== 'touch' && targetExplode === 0) {
        setExplodedState(true);
      }
      if (isDragging) {
        const dx = e.clientX - lastMouseX;
        dragDistance += Math.abs(dx);
        rotY += dx * 0.01;
        lastMouseX = e.clientX;
      }
    });

    viewport.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch' && !pointerPinned) {
        setExplodedState(false);
        parallaxX = 0;
        parallaxY = 0;
        targetTiltX = 0.22;
      }
    });

    canvas.addEventListener('click', (e) => {
      if (dragDistance > 6) return;
      if (e.target.closest && e.target.closest('.cause-orb-anchor')) return;
      pointerPinned = !pointerPinned;
      setExplodedState(pointerPinned);
    });

    viewport.querySelectorAll('.cause-orb-anchor').forEach((el) => {
      el.addEventListener('mouseenter', () => { hoveredCauseId = el.dataset.causeId || null; });
      el.addEventListener('mouseleave', () => { hoveredCauseId = null; });
    });

    canvas.addEventListener('mousedown', (e) => { isDragging = true; dragDistance = 0; lastMouseX = e.clientX; });
    const onMouseUp = () => { isDragging = false; };
    const onResize = () => { dims = resizeCanvas(); };
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('resize', onResize);

    let isInViewport = true;
    let isDisposed = false;
    const scheduleNextFrame = () => {
      if (reduced || isDisposed || !isInViewport || document.hidden || rafId) return;
      rafId = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      if (!document.hidden) scheduleNextFrame();
    };
    document.addEventListener('visibilitychange', onVisibility);

    let observer = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        isInViewport = entries[0]?.isIntersecting ?? true;
        if (isInViewport) {
          scheduleNextFrame();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }, { threshold: 0.02 });
      observer.observe(viewport);
    }

    function project3D(x, y, z, radius, angleOffsetY = 0) {
      const cosY = Math.cos(rotY + angleOffsetY);
      const sinY = Math.sin(rotY + angleOffsetY);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      return { x: x1 * radius, y: y2 * radius, z: z2 };
    }

    function drawCoin(cx, cy, scale) {
      const r = 10.5 * scale;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.86, r, 0, 0, Math.PI * 2);
      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, '#6EE7B7');
      grad.addColorStop(0.5, '#2ECC71');
      grad.addColorStop(1, '#0F766E');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#FCA311';
      ctx.stroke();

      ctx.fillStyle = '#0D1629';
      ctx.font = `800 ${Math.round(10.5 * scale)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('₹', 0, 0.5);
      ctx.restore();
    }

    function drawWireframeSphere(cx, cy, radius, opacity) {
      if (opacity <= 0.02) return;
      ctx.strokeStyle = `rgba(148, 163, 184, ${0.15 * opacity})`;
      ctx.lineWidth = 0.85;

      // Latitude parallels
      for (let latDeg = -60; latDeg <= 60; latDeg += 30) {
        const lat = (latDeg * Math.PI) / 180;
        ctx.beginPath();
        let started = false;
        for (let lngDeg = 0; lngDeg <= 360; lngDeg += 12) {
          const lng = (lngDeg * Math.PI) / 180;
          const p = project3D(Math.cos(lat) * Math.sin(lng), -Math.sin(lat), Math.cos(lat) * Math.cos(lng), radius);
          if (p.z > 0) {
            if (!started) { ctx.moveTo(cx + p.x, cy + p.y); started = true; }
            else ctx.lineTo(cx + p.x, cy + p.y);
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      // Longitude meridians so revolving motion is super crisp
      for (let lngDeg = 0; lngDeg < 180; lngDeg += 30) {
        const lng = (lngDeg * Math.PI) / 180;
        ctx.beginPath();
        let started = false;
        for (let latDeg = -90; latDeg <= 90; latDeg += 10) {
          const lat = (latDeg * Math.PI) / 180;
          const p = project3D(Math.cos(lat) * Math.sin(lng), -Math.sin(lat), Math.cos(lat) * Math.cos(lng), radius);
          if (p.z > 0) {
            if (!started) { ctx.moveTo(cx + p.x, cy + p.y); started = true; }
            else ctx.lineTo(cx + p.x, cy + p.y);
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }
    }

    function drawExplosionBeams(w, h, cx, cy) {
      if (explodeProg <= 0.08) return;
      const beamAlpha = Math.min(1, (explodeProg - 0.08) * 1.35);

      for (let i = 0; i < floatingIcons.length; i++) {
        const ic = floatingIcons[i];
        const tx = (ic.x / 100) * w;
        const ty = (ic.y / 100) * h;
        const isHot = hoveredCauseId === ic.id;
        const curX = cx + (tx - cx) * Math.min(1, explodeProg);
        const curY = cy + (ty - cy) * Math.min(1, explodeProg);

        ctx.save();
        const grad = ctx.createLinearGradient(cx, cy, curX, curY);
        grad.addColorStop(0, `rgba(255, 255, 255, ${0.55 * beamAlpha})`);
        grad.addColorStop(0.55, ic.glow);
        grad.addColorStop(1, ic.accent);

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        const ctrlX = (cx + curX) / 2 + Math.sin(pulseTick * 0.03 + i) * 14;
        const ctrlY = (cy + curY) / 2 - 18;
        ctx.quadraticCurveTo(ctrlX, ctrlY, curX, curY);
        ctx.strokeStyle = grad;
        ctx.lineWidth = isHot ? 2.6 : 1.35;
        ctx.globalAlpha = isHot ? 0.95 : 0.48 * beamAlpha;
        ctx.setLineDash([5, 6]);
        ctx.lineDashOffset = -pulseTick * 0.9;
        ctx.stroke();

        // Traveling energy pulse along tether
        const t = ((pulseTick * 0.015 + i * 0.22) % 1);
        const px = (1 - t) * (1 - t) * cx + 2 * (1 - t) * t * ctrlX + t * t * curX;
        const py = (1 - t) * (1 - t) * cy + 2 * (1 - t) * t * ctrlY + t * t * curY;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(px, py, isHot ? 4 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();
      }
    }

    function frame() {
      const { w, h } = dims;
      const cx = w / 2 + parallaxX * 0.45 * explodeProg;
      const cy = h / 2 - 22 + parallaxY * 0.45 * explodeProg;
      const radius = Math.min(w, h) * 0.27;

      ctx.clearRect(0, 0, w, h);
      pulseTick += reduced ? 0 : 1;

      if (!reduced) {
        if (!isDragging) {
          rotY += 0.0115 * (1 - Math.min(0.45, explodeProg * 0.45));
        }
        tiltX += (targetTiltX - tiltX) * 0.09;

        const force = (targetExplode - explodeProg) * 0.11;
        explodeVel = (explodeVel + force) * 0.75;
        explodeProg = Math.max(0, Math.min(1.2, explodeProg + explodeVel));

        if (shockwave > 0) {
          shockwave += 0.036;
          if (shockwave >= 1) shockwave = 0;
        }
      }

      // Background subtle starlight
      for (const s of stars) {
        const tw = 0.72 + Math.sin(pulseTick * 0.04 + s.twinkle) * 0.28;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(226, 232, 240, ${s.a * tw})`;
        ctx.fill();
      }

      // Compute coin 3D orbits (expand outward gently when exploded)
      const coinItems = coins.map((c) => {
        if (!reduced) c.angle += c.speed * (1 + explodeProg * 0.5);
        const rOrbit = c.orbitR * (1 + explodeProg * 0.26);
        const x3 = Math.cos(c.angle) * rOrbit;
        const z3 = Math.sin(c.angle) * rOrbit;
        const y3 = Math.sin(c.angle) * rOrbit * c.inclination + c.yOffset;
        const scale = 0.78 + ((z3 / rOrbit) + 1) * 0.22;
        return { sx: cx + x3, sy: cy + y3, z: z3, scale };
      });

      for (const c of coinItems) {
        if (c.z < 0) drawCoin(c.sx, c.sy, c.scale);
      }

      // Atmospheric halo around Earth (expands into burst aura when hovered)
      const haloR = radius * (1.38 + explodeProg * 0.9);
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, haloR);
      halo.addColorStop(0, `rgba(46, 204, 113, ${0.28 + explodeProg * 0.18})`);
      halo.addColorStop(0.55, `rgba(56, 189, 248, ${0.14 + explodeProg * 0.12})`);
      halo.addColorStop(1, 'rgba(13, 22, 41, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // Shockwave expanding rings on blast
      if (shockwave > 0) {
        const swAlpha = Math.max(0, 1 - shockwave);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius * (0.85 + shockwave * 1.75), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(46, 204, 113, ${swAlpha * 0.75})`;
        ctx.lineWidth = 3 * swAlpha + 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, radius * (0.55 + shockwave * 1.35), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(252, 163, 17, ${swAlpha * 0.85})`;
        ctx.lineWidth = 2 * swAlpha + 0.5;
        ctx.stroke();
        ctx.restore();
      }

      // Glowing Solid 3D Earth Sphere (dissolves cleanly as explosion expands)
      const sphereOpacity = Math.max(0, 1 - explodeProg * 1.18);
      if (sphereOpacity > 0.02) {
        ctx.save();
        ctx.globalAlpha = sphereOpacity;
        const sphereGrad = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.35, radius * 0.12, cx, cy, radius);
        sphereGrad.addColorStop(0, '#2B5B84');
        sphereGrad.addColorStop(0.55, '#142B4E');
        sphereGrad.addColorStop(1, '#091224');
        ctx.beginPath();
        ctx.arc(cx, cy, radius * (1 + explodeProg * 0.12), 0, Math.PI * 2);
        ctx.fillStyle = sphereGrad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(46, 204, 113, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // Revolving wireframe parallels & meridians
      drawWireframeSphere(cx, cy, radius * (1 + explodeProg * 0.12), sphereOpacity);

      // Holographic core + rotating target rings left inside the exploded Earth
      if (explodeProg > 0.12) {
        const coreAlpha = Math.min(1, explodeProg);
        ctx.save();
        ctx.globalAlpha = coreAlpha;
        const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius * 0.52);
        coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        coreGrad.addColorStop(0.28, 'rgba(46, 204, 113, 0.65)');
        coreGrad.addColorStop(0.65, 'rgba(252, 163, 17, 0.22)');
        coreGrad.addColorStop(1, 'rgba(13, 22, 41, 0)');
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = coreGrad;
        ctx.fill();

        // Shattered rotating arc shells
        for (let a = 0; a < 4; a++) {
          const startAng = rotY * (a % 2 === 0 ? 1.4 : -1.2) + (a * Math.PI) / 2;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * (0.48 + (a % 2) * 0.28) * (0.7 + explodeProg * 0.45), startAng, startAng + 0.9);
          ctx.strokeStyle = a % 2 === 0 ? 'rgba(46, 204, 113, 0.6)' : 'rgba(252, 163, 17, 0.55)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Luminous energy tethers from exploded core to the 5 causes
      drawExplosionBeams(w, h, cx, cy);

      // Exploding 3D continental dots + outer spark shards
      for (const d of dots) {
        const angleOff = explodeProg * d.swirlSpeed;
        const rScaled = radius * (1 + explodeProg * d.blastScale);
        const p = project3D(
          Math.cos(d.lat) * Math.sin(d.lng),
          -Math.sin(d.lat),
          Math.cos(d.lat) * Math.cos(d.lng),
          rScaled,
          angleOff
        );

        const visible = p.z > -0.15 * explodeProg + 0.02 * (1 - explodeProg);
        if (visible) {
          const alpha = Math.max(0.18, Math.min(1, 0.35 + p.z * 0.72));
          const dotSize = (d.india ? 2.4 : 1.7) * (1 + explodeProg * 0.38);
          ctx.beginPath();
          ctx.arc(cx + p.x, cy + p.y + explodeProg * d.driftY * 65, dotSize, 0, Math.PI * 2);
          ctx.fillStyle = d.india
            ? `rgba(252, 163, 17, ${alpha})`
            : `rgba(46, 204, 113, ${alpha * 0.9})`;
          ctx.fill();
        }
      }

      if (explodeProg > 0.05) {
        ctx.save();
        for (const sp of sparks) {
          const rBurst = radius * explodeProg * sp.dist;
          const p = project3D(sp.nx, sp.ny, sp.nz, rBurst, explodeProg * sp.spin);
          ctx.globalAlpha = Math.min(0.9, explodeProg * 0.85) * (p.z > 0 ? 1 : 0.45);
          ctx.beginPath();
          ctx.arc(cx + p.x, cy + p.y, sp.size * Math.min(1, explodeProg), 0, Math.PI * 2);
          ctx.fillStyle = sp.color;
          ctx.fill();
        }
        ctx.restore();
      }

      for (const c of coinItems) {
        if (c.z >= 0) drawCoin(c.sx, c.sy, c.scale);
      }

      rafId = 0;
      if (!reduced && !isDisposed && isInViewport && !document.hidden) {
        rafId = requestAnimationFrame(frame);
      }
    }

    frame();
    return () => {
      isDisposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (observer) observer.disconnect();
    };
  }

  window.SevaGlobe3D = { render3DImpactGlobe };
})();
