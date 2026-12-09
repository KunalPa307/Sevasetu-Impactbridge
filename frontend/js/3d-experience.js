(function () {
  const { esc, formatINR, verificationBadge } = window.SevaUI;

  const CAUSE_INSIGHTS = {
    Education: {
      unitLabel: 'Solar Study Kit / Bilingual Tablet Hours',
      stat: 'Evening literacy hubs across rural & peri-urban clusters',
      filterVal: 'Education'
    },
    Healthcare: {
      unitLabel: 'Mobile Primary Health Screenings',
      stat: 'Anaemia testing, prenatal vitals & generic medicine kits',
      filterVal: 'Healthcare'
    },
    Food: {
      unitLabel: 'Dry Ration & Clean Water Batches',
      stat: 'Family nutrition parcels & rapid relief dispatch',
      filterVal: 'Food distribution'
    },
    Environment: {
      unitLabel: 'Native Saplings & Watershed Care',
      stat: 'Check-dam restoration & community plantation drives',
      filterVal: 'Environment'
    },
    Women: {
      unitLabel: 'Tailoring & Digital Bookkeeping Kits',
      stat: 'Self-help group micro-enterprise & UPI readiness',
      filterVal: 'Women empowerment'
    },
    Child: {
      unitLabel: 'Bilingual Smart-Classroom Support',
      stat: 'Teacher-assisted offline tablets & attendance tracking',
      filterVal: 'Child welfare'
    }
  };

  function matchCauseBucket(text = '') {
    const t = String(text).toLowerCase();
    if (t.includes('health')) return CAUSE_INSIGHTS.Healthcare;
    if (t.includes('food') || t.includes('relief') || t.includes('ration')) return CAUSE_INSIGHTS.Food;
    if (t.includes('env') || t.includes('watershed')) return CAUSE_INSIGHTS.Environment;
    if (t.includes('women')) return CAUSE_INSIGHTS.Women;
    if (t.includes('child')) return CAUSE_INSIGHTS.Child;
    return CAUSE_INSIGHTS.Education;
  }

  /* -------------------------------------------------------------
   * 1. Ken Burns Picture Motion + 3D Flip Cards + Fullscreen Lightbox
   * ------------------------------------------------------------- */
  function initGallery3DAndLightbox(gridSelector, ngos = []) {
    const grid = document.querySelector(gridSelector);
    if (!grid || grid.dataset.flipInit) return;
    const rawCards = Array.from(grid.children).filter((el) => el.querySelector('img'));
    if (!rawCards.length) return;
    grid.dataset.flipInit = '1';

    const stories = rawCards.map((card, i) => {
      const img = card.querySelector('img');
      const badge = card.querySelector('.badge')?.textContent.trim() || 'Social Impact';
      const title = card.querySelector('h4')?.textContent.trim() || `Story ${i + 1}`;
      const desc = card.querySelector('p')?.textContent.trim() || '';
      const bucket = matchCauseBucket(badge + ' ' + title);
      const matchingNgos = ngos.filter((n) =>
        String(n.cause_category || '').toLowerCase().includes(bucket.filterVal.split(' ')[0].toLowerCase())
      );

      return {
        src: img.getAttribute('src'),
        alt: img.getAttribute('alt') || title,
        badge,
        title,
        desc,
        bucket,
        matchingNgos
      };
    });

    // Replace flat gallery cards cleanly with 3D flippable story cards + zoomable Ken Burns photo
    grid.innerHTML = stories.map((st, idx) => `
      <div class="flip-card-wrap" data-story-idx="${idx}">
        <div class="flip-card-inner">
          <div class="flip-face flip-front gallery-card">
            <div class="seva-photo-motion-wrap" style="height:200px;">
              <img src="${esc(st.src)}" alt="${esc(st.alt)}" class="seva-photo-motion-img" data-lightbox-idx="${idx}" style="width:100%;height:100%;object-fit:cover;" />
              <span class="seva-photo-zoom-hint">🔍 Expand Photo</span>
              <button type="button" class="flip-toggle-btn" data-flip-idx="${idx}">↻ Flip Story</button>
            </div>
            <div style="padding:1rem;flex:1;display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <span class="badge badge-info mb-1">${esc(st.badge)}</span>
                <h4 style="margin-bottom:0.25rem;">${esc(st.title)}</h4>
                <p class="text-xs text-muted mb-0">${esc(st.desc)}</p>
              </div>
            </div>
          </div>

          <div class="flip-face flip-back">
            <div class="flex-between">
              <span class="badge" style="background:rgba(46,204,113,0.2);color:#2ECC71;border:1px solid rgba(46,204,113,0.45);">${esc(st.badge)}</span>
              <button type="button" class="flip-toggle-btn" data-flip-idx="${idx}" style="position:static;">↺ Photo</button>
            </div>
            <div>
              <h4 style="color:#FFFFFF;margin:0.5rem 0 0.35rem;">${esc(st.title)}</h4>
              <p class="text-xs" style="color:#CBD5E1;margin-bottom:0.65rem;">${esc(st.bucket.stat)}</p>
              <div style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:0.6rem;font-size:0.78rem;">
                <div><strong>Active Enrolled NGOs:</strong> ${st.matchingNgos.length || 'Multiple'} on SevaSetu</div>
                <div class="mt-1" style="color:#E2E8F0;">${st.matchingNgos.slice(0, 2).map((n) => `• ${esc(n.name)} (${esc(n.city)})`).join('<br/>') || 'Explore all verified drives in directory'}</div>
              </div>
            </div>
            <div class="flex gap-sm">
              <a href="/pages/explore-ngos.html?category=${encodeURIComponent(st.bucket.filterVal)}" class="btn btn-sm btn-emerald" style="flex:1;">Explore NGOs →</a>
              <a href="/pages/donate.html" class="btn btn-sm btn-gold">Donate</a>
            </div>
          </div>
        </div>
      </div>
    `).join('');

    // Ensure Lightbox modal exists once in DOM
    let lightbox = document.getElementById('seva-photo-lightbox');
    if (!lightbox) {
      lightbox = document.createElement('div');
      lightbox.id = 'seva-photo-lightbox';
      lightbox.className = 'seva-lightbox hidden';
      lightbox.setAttribute('role', 'dialog');
      lightbox.setAttribute('aria-modal', 'true');
      lightbox.innerHTML = `
        <div class="seva-lightbox-dialog">
          <div class="seva-lightbox-media">
            <img id="seva-lb-img" src="" alt="" />
          </div>
          <div class="seva-lightbox-body">
            <div>
              <div class="flex-between mb-1">
                <span class="badge badge-info" id="seva-lb-badge"></span>
                <button type="button" id="seva-lb-close" class="btn btn-sm btn-outline">✕ Close</button>
              </div>
              <h3 id="seva-lb-title" style="margin-bottom:0.4rem;"></h3>
              <p class="text-sm text-muted" id="seva-lb-desc"></p>
              <div id="seva-lb-ngos" class="text-xs" style="background:var(--bg);padding:0.65rem;border-radius:8px;border:1px solid var(--border);"></div>
            </div>
            <div class="flex-between" style="border-top:1px solid var(--border);padding-top:0.75rem;">
              <div class="flex gap-sm">
                <button type="button" id="seva-lb-prev" class="btn btn-sm btn-outline">← Prev</button>
                <button type="button" id="seva-lb-next" class="btn btn-sm btn-outline">Next →</button>
              </div>
              <a id="seva-lb-cta" href="/pages/explore-ngos.html" class="btn btn-sm btn-emerald">Explore Cause →</a>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(lightbox);
    }

    let currentIdx = 0;
    function showLightbox(idx) {
      currentIdx = (idx + stories.length) % stories.length;
      const st = stories[currentIdx];
      document.getElementById('seva-lb-img').src = st.src;
      document.getElementById('seva-lb-img').alt = st.alt;
      document.getElementById('seva-lb-badge').textContent = st.badge;
      document.getElementById('seva-lb-title').textContent = st.title;
      document.getElementById('seva-lb-desc').textContent = `${st.desc} (${st.bucket.stat})`;
      document.getElementById('seva-lb-cta').href = `/pages/explore-ngos.html?category=${encodeURIComponent(st.bucket.filterVal)}`;
      document.getElementById('seva-lb-ngos').innerHTML = st.matchingNgos.length
        ? `<strong>Enrolled NGOs in this cause (${st.matchingNgos.length}):</strong><br/>`
          + st.matchingNgos.slice(0, 4).map((n) => `• <a href="/pages/ngo-details.html?id=${n.id}" style="text-decoration:underline;">${esc(n.name)}</a> (${esc(n.city)}, ${esc(n.state)})`).join('<br/>')
        : 'Browse verified organisations and live campaigns across India.';
      lightbox.classList.remove('hidden');
    }

    grid.querySelectorAll('.flip-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wrap = btn.closest('.flip-card-wrap');
        if (wrap) wrap.classList.toggle('is-flipped');
      });
    });

    grid.querySelectorAll('[data-lightbox-idx]').forEach((imgEl) => {
      imgEl.addEventListener('click', () => {
        showLightbox(Number(imgEl.getAttribute('data-lightbox-idx')));
      });
    });

    document.getElementById('seva-lb-close').onclick = () => lightbox.classList.add('hidden');
    document.getElementById('seva-lb-prev').onclick = () => showLightbox(currentIdx - 1);
    document.getElementById('seva-lb-next').onclick = () => showLightbox(currentIdx + 1);
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) lightbox.classList.add('hidden');
    });
    if (!document.body.dataset.lbKeys) {
      document.body.dataset.lbKeys = '1';
      document.addEventListener('keydown', (e) => {
        if (lightbox.classList.contains('hidden')) return;
        if (e.key === 'Escape') lightbox.classList.add('hidden');
        if (e.key === 'ArrowLeft') showLightbox(currentIdx - 1);
        if (e.key === 'ArrowRight') showLightbox(currentIdx + 1);
      });
    }
  }

  /* -------------------------------------------------------------
   * 2. Interactive Donation Impact Calculator
   * ------------------------------------------------------------- */
  function renderImpactCalculator(containerId) {
    const host = document.getElementById(containerId);
    if (!host || host.dataset.calcInit) return;
    host.dataset.calcInit = '1';

    host.innerHTML = `
      <div class="impact-calc-card motion-tilt-card">
        <div class="flex-between mb-1" style="flex-wrap:wrap;gap:0.5rem;">
          <div>
            <span class="badge badge-verified mb-1">Interactive Impact Estimator</span>
            <h3 style="margin:0;">Explore What Your Contribution Can Support</h3>
          </div>
          <div style="font-size:1.55rem;font-weight:800;color:var(--emerald-dark);" id="${containerId}-amt-label">₹1,500</div>
        </div>
        <div class="flex gap-sm mb-2" style="flex-wrap:wrap;">
          ${[500, 1500, 3000, 5000, 15000].map((v) =>
            `<button type="button" class="btn btn-sm btn-outline calc-preset" data-val="${v}">₹${v.toLocaleString('en-IN')}</button>`
          ).join('')}
        </div>
        <input type="range" min="250" max="50000" step="250" value="1500" id="${containerId}-slider" class="impact-calc-range mb-2" aria-label="Donation Amount Estimator" />
        <div class="grid grid-4" style="gap:0.75rem;" id="${containerId}-breakdown"></div>
        <div class="flex-between mt-2" style="flex-wrap:wrap;gap:0.75rem;">
          <span class="text-xs text-muted">Illustrative estimates; exact fund allocation is published per NGO campaign & vendor receipt in Impact Tracker.</span>
          <a id="${containerId}-cta" href="/pages/donate.html?amount=1500" class="btn btn-emerald">Contribute ₹1,500 (Sim. UPI) →</a>
        </div>
      </div>
    `;

    const slider = document.getElementById(`${containerId}-slider`);
    const label = document.getElementById(`${containerId}-amt-label`);
    const breakdown = document.getElementById(`${containerId}-breakdown`);
    const cta = document.getElementById(`${containerId}-cta`);

    function updateCalc(val) {
      const amt = Math.max(250, Number(val || 1500));
      label.textContent = formatINR(amt);
      cta.href = `/pages/donate.html?amount=${amt}`;
      cta.textContent = `Contribute ${formatINR(amt)} (Sim. UPI) →`;
      const items = [
        { title: 'Solar Study Kits', count: Math.max(1, Math.floor(amt / 450)), sub: 'Education hubs' },
        { title: 'Health Checkups', count: Math.max(1, Math.floor(amt / 300)), sub: 'Mobile clinic visits' },
        { title: 'Ration Meal Packs', count: Math.max(1, Math.floor(amt / 250)), sub: 'Food security' },
        { title: 'Native Saplings', count: Math.max(2, Math.floor(amt / 120)), sub: 'Watershed greening' }
      ];
      breakdown.innerHTML = items.map((it) => `
        <div style="background:#FFFFFF;border:1px solid var(--border);border-radius:10px;padding:0.7rem;">
          <div style="font-size:1.25rem;font-weight:800;color:var(--navy);">~${it.count}</div>
          <div class="text-xs" style="font-weight:700;">${it.title}</div>
          <div class="text-xs text-muted">${it.sub}</div>
        </div>
      `).join('');
    }

    slider.addEventListener('input', (e) => updateCalc(e.target.value));
    host.querySelectorAll('.calc-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        slider.value = btn.getAttribute('data-val');
        updateCalc(slider.value);
      });
    });
    updateCalc(1500);
  }

  /* -------------------------------------------------------------
   * 3. Cause Explorer Pills Syncing with India Choropleth Map
   * ------------------------------------------------------------- */
  function initCauseExplorerPills(pillsHostId, mapContainerId) {
    const host = document.getElementById(pillsHostId);
    if (!host || host.dataset.pillsInit) return;
    host.dataset.pillsInit = '1';

    const causes = [
      { label: 'All Causes', val: 'All' },
      { label: 'Education', val: 'Education' },
      { label: 'Healthcare', val: 'Healthcare' },
      { label: 'Food Distribution', val: 'Food distribution' },
      { label: 'Environment', val: 'Environment' },
      { label: 'Women Empowerment', val: 'Women empowerment' },
      { label: 'Disaster Relief', val: 'Disaster relief' }
    ];

    host.innerHTML = causes.map((c, idx) => `
      <button type="button" class="cause-pill ${idx === 0 ? 'active' : ''}" data-cause="${esc(c.val)}">${esc(c.label)}</button>
    `).join('');

    host.querySelectorAll('.cause-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        host.querySelectorAll('.cause-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const mapCauseSelect = document.getElementById(`${mapContainerId}-cause`);
        if (mapCauseSelect) {
          mapCauseSelect.value = btn.getAttribute('data-cause');
          mapCauseSelect.dispatchEvent(new Event('change'));
        }
      });
    });
  }

  /* -------------------------------------------------------------
   * 4. State Slide-Out NGO Explorer Drawer (Triggered from India Map)
   * ------------------------------------------------------------- */
  function openStateNgoDrawer(stateName, ngos = []) {
    let backdrop = document.getElementById('seva-state-drawer');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'seva-state-drawer';
      backdrop.className = 'state-drawer-backdrop hidden';
      backdrop.innerHTML = `
        <aside class="state-drawer-panel" role="dialog" aria-label="State NGO Explorer">
          <div class="flex-between" style="border-bottom:1px solid var(--border);padding-bottom:0.75rem;">
            <div>
              <span class="badge badge-info">State Explorer</span>
              <h3 id="sd-state-title" style="margin:0.25rem 0 0;"></h3>
            </div>
            <button type="button" id="sd-close-btn" class="btn btn-sm btn-outline">✕ Close</button>
          </div>
          <div id="sd-state-summary" class="text-xs text-muted"></div>
          <div id="sd-state-list" class="flex" style="flex-direction:column;gap:0.75rem;"></div>
        </aside>
      `;
      document.body.appendChild(backdrop);
      document.getElementById('sd-close-btn').addEventListener('click', () => backdrop.classList.add('hidden'));
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    }

    document.getElementById('sd-state-title').textContent = stateName;
    const totalRaised = ngos.reduce((s, n) => s + Number(n.total_funds_collected || 0), 0);
    const verified = ngos.filter((n) => n.verification_status === 'Verified').length;
    document.getElementById('sd-state-summary').innerHTML =
      `<strong>${ngos.length}</strong> Enrolled NGO(s) · <strong>${verified}</strong> Admin-Verified · <strong>${formatINR(totalRaised)}</strong> Funds Collected`;

    const listEl = document.getElementById('sd-state-list');
    listEl.innerHTML = ngos.length
      ? ngos.map((n) => `
          <div class="card" style="padding:0.9rem;">
            <div class="flex-between mb-1">
              <span class="badge badge-neutral">${esc(n.cause_category)}</span>
              ${verificationBadge(n.verification_status)}
            </div>
            <h4 style="margin-bottom:0.2rem;">${esc(n.name)}</h4>
            <div class="text-xs text-muted mb-1">${esc(n.city)}, ${esc(n.state)} · Collected: <strong>${formatINR(n.total_funds_collected)}</strong></div>
            <p class="text-xs text-muted mb-2">${esc((n.tagline || n.mission || '').slice(0, 105))}</p>
            <div class="flex gap-sm">
              <a href="/pages/ngo-details.html?id=${n.id}" class="btn btn-sm btn-primary" style="flex:1;">Inspect NGO →</a>
              <a href="/pages/explore-ngos.html?state=${encodeURIComponent(n.state)}" class="btn btn-sm btn-outline">Directory</a>
            </div>
          </div>
        `).join('')
      : `<div class="empty-state">No NGOs registered in ${esc(stateName)} yet. <a href="/pages/ngo-register.html" style="font-weight:700;text-decoration:underline;">Register your NGO here →</a></div>`;

    backdrop.classList.remove('hidden');
  }

  window.Seva3D = {
    initGallery3DAndLightbox,
    renderImpactCalculator,
    initCauseExplorerPills,
    openStateNgoDrawer
  };
})();
