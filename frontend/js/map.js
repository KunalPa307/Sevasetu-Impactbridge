(function () {
  /**
   * DISHA-Style Real India GeoJSON Choropleth Map (36 States/UTs + 760 Districts)
   * Features: State/District dropdowns, Cause & Indicator selectors, Choropleth coloring,
   * Zoom/Pan & Auto-Zoom to State, Live City NGO Pins, Sparkline & Ranked State Table.
   */
  let geoCache = null;

  const STATE_ALIASES = {
    'andaman & nicobar': 'Andaman and Nicobar Islands',
    'andaman and nicobar': 'Andaman and Nicobar Islands',
    'dadra & nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
    'daman & diu': 'Dadra and Nagar Haveli and Daman and Diu',
    'nct of delhi': 'Delhi',
    'jammu & kashmir': 'Jammu and Kashmir',
    'orissa': 'Odisha',
    'uttaranchal': 'Uttarakhand',
    'pondicherry': 'Puducherry',
    'arunanchal pradesh': 'Arunachal Pradesh'
  };

  function normState(name) {
    const clean = String(name || '').trim();
    const low = clean.toLowerCase();
    return STATE_ALIASES[low] || clean;
  }

  async function loadGeoJson() {
    if (geoCache) return geoCache;
    const res = await fetch('/assets/data/india-districts.geojson');
    if (!res.ok) throw new Error('Unable to load India GeoJSON boundaries');
    geoCache = await res.json();
    return geoCache;
  }

  function computeGeoBounds(features) {
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    function scanRing(ring) {
      for (const pt of ring) {
        if (pt[0] < minLng) minLng = pt[0];
        if (pt[0] > maxLng) maxLng = pt[0];
        if (pt[1] < minLat) minLat = pt[1];
        if (pt[1] > maxLat) maxLat = pt[1];
      }
    }
    for (const f of features) {
      const g = f.geometry;
      if (!g) continue;
      if (g.type === 'Polygon') g.coordinates.forEach(scanRing);
      else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach(scanRing));
    }
    return { minLng, maxLng, minLat, maxLat };
  }

  function makeProjector(bounds, width, height, pad = 20) {
    const lngSpan = Math.max(0.5, bounds.maxLng - bounds.minLng);
    const latSpan = Math.max(0.5, bounds.maxLat - bounds.minLat);
    // Slight cosine latitude correction for authentic India aspect ratio (~22 deg N)
    const cosLat = Math.cos((22 * Math.PI) / 180);
    const scaleX = (width - pad * 2) / (lngSpan * cosLat);
    const scaleY = (height - pad * 2) / latSpan;
    const scale = Math.min(scaleX, scaleY);
    const offsetX = (width - lngSpan * cosLat * scale) / 2;
    const offsetY = (height - latSpan * scale) / 2;

    return (lat, lng) => ({
      x: offsetX + (lng - bounds.minLng) * cosLat * scale,
      y: offsetY + (bounds.maxLat - lat) * scale
    });
  }

  function geomToSvgPath(geometry, project, cacheKey) {
    if (!geometry) return '';
    if (cacheKey && geometry._cachedPathKey === cacheKey && geometry._cachedPathStr) {
      return geometry._cachedPathStr;
    }
    const ringToStr = (ring) => ring.map((pt, i) => {
      const { x, y } = project(pt[1], pt[0]);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join('') + 'Z';

    let result = '';
    if (geometry.type === 'Polygon') {
      result = geometry.coordinates.map(ringToStr).join(' ');
    } else if (geometry.type === 'MultiPolygon') {
      result = geometry.coordinates.map((poly) => poly.map(ringToStr).join(' ')).join(' ');
    }
    if (cacheKey && result) {
      geometry._cachedPathKey = cacheKey;
      geometry._cachedPathStr = result;
    }
    return result;
  }

  function colorForRatio(ratio, hasActivity) {
    if (!hasActivity || ratio <= 0) return '#EEF2F6';
    if (ratio < 0.2) return '#FDBA74'; // warm orange
    if (ratio < 0.45) return '#FDE68A'; // soft gold
    if (ratio < 0.7) return '#86EFAC'; // light emerald
    if (ratio < 0.9) return '#2ECC71'; // emerald
    return '#15803D'; // deep forest emerald
  }

  async function renderNgoMap(containerId, ngosInput = [], onSelectNgo) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = `<div class="card"><div class="skeleton"></div></div>`;

    let gj;
    try {
      gj = await loadGeoJson();
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
      return;
    }

    const { esc, formatINR, verificationBadge } = window.SevaUI;
    const allNgos = ngosInput || [];
    const features = gj.features || [];
    const bounds = computeGeoBounds(features);
    const W = 680;
    const H = 640;
    const project = makeProjector(bounds, W, H, 22);

    // Group states & districts from GeoJSON
    const stateDistrictMap = {};
    for (const f of features) {
      const st = normState(f.properties?.st_nm);
      const dt = String(f.properties?.district || '').trim();
      if (!st) continue;
      if (!stateDistrictMap[st]) stateDistrictMap[st] = new Set();
      if (dt) stateDistrictMap[st].add(dt);
    }
    const allGeoStates = Object.keys(stateDistrictMap).sort();

    // Precompute SVG paths once for fast dynamic recoloring
    const pathCacheKey = `${W}x${H}`;
    const featurePaths = features.map((f, i) => ({
      idx: i,
      state: normState(f.properties?.st_nm),
      district: String(f.properties?.district || ''),
      d: geomToSvgPath(f.geometry, project, pathCacheKey)
    }));

    let selectedState = 'All';
    let selectedDistrict = 'All';
    let selectedCause = 'All';
    let selectedIndicator = 'funds_collected';
    let searchText = '';
    let viewBox = { x: 0, y: 0, w: W, h: H };

    container.innerHTML = `
      <div class="india-map-shell">
        <div class="india-map-topbar">
          <div class="flex gap-sm" style="flex-wrap:wrap;align-items:flex-end;">
            <div class="form-group" style="margin:0;min-width:170px;">
              <label for="${containerId}-st" class="text-xs">Select State / UT</label>
              <select id="${containerId}-st" class="form-control" style="padding:0.35rem 0.6rem;font-size:0.84rem;">
                <option value="All">All India (${allGeoStates.length} States/UTs)</option>
                ${allGeoStates.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group" style="margin:0;min-width:165px;">
              <label for="${containerId}-dt" class="text-xs">Select District</label>
              <select id="${containerId}-dt" class="form-control" style="padding:0.35rem 0.6rem;font-size:0.84rem;">
                <option value="All">All Districts (760)</option>
              </select>
            </div>
            <div class="form-group" style="margin:0;min-width:165px;">
              <label for="${containerId}-cause" class="text-xs">Cause Filter</label>
              <select id="${containerId}-cause" class="form-control" style="padding:0.35rem 0.6rem;font-size:0.84rem;">
                <option value="All">All Causes</option>
                <option>Education</option><option>Healthcare</option><option>Food distribution</option>
                <option>Disaster relief</option><option>Environment</option><option>Women empowerment</option>
                <option>Child welfare</option><option>Rural development</option><option>Animal welfare</option>
              </select>
            </div>
          </div>
          <div class="flex gap-sm">
            <button type="button" id="${containerId}-3d-toggle" class="btn btn-sm btn-outline" title="Toggle tilted map perspective">🗺️ Elevated View</button>
            <button type="button" id="${containerId}-reset" class="btn btn-sm btn-gold">↻ Reset Map</button>
          </div>
        </div>

        <div class="india-map-body">
          <div class="india-map-canvas-wrap" id="${containerId}-wrap">
            <div class="india-zoom-controls">
              <button type="button" class="india-zoom-btn" id="${containerId}-zin" title="Zoom In">+</button>
              <button type="button" class="india-zoom-btn" id="${containerId}-zout" title="Zoom Out">−</button>
            </div>
            <svg class="india-map-svg" id="${containerId}-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dynamic Real India State and District Choropleth Map">
              <g id="${containerId}-districts-g"></g>
              <g id="${containerId}-pins-g"></g>
            </svg>
            <div class="india-legend-card" id="${containerId}-legend"></div>
            <div class="india-map-tooltip hidden" id="${containerId}-tip"></div>
          </div>

          <aside class="india-map-sidebar">
            <div>
              <div class="form-group" style="margin-bottom:0.5rem;">
                <label for="${containerId}-ind" class="text-xs">Select Indicator</label>
                <select id="${containerId}-ind" class="form-control" style="padding:0.35rem 0.6rem;font-size:0.84rem;">
                  <option value="funds_collected">Funds Collected (₹)</option>
                  <option value="reported_spent">Reported Funds Utilised (₹)</option>
                  <option value="ngo_count">Connected NGOs</option>
                  <option value="verified_count">Verified NGOs</option>
                  <option value="campaigns_count">Active Campaigns</option>
                </select>
              </div>
              <div class="flex-between" style="align-items:flex-end;">
                <div>
                  <div class="text-xs text-muted">TOTAL</div>
                  <div style="font-size:1.45rem;font-weight:800;color:var(--navy);" id="${containerId}-total">—</div>
                  <div class="text-xs text-muted" id="${containerId}-count">States/UTs: ${allGeoStates.length}</div>
                </div>
                <div class="india-sparkline" id="${containerId}-spark" style="width:120px;"></div>
              </div>
            </div>

            <input id="${containerId}-search" class="form-control" style="padding:0.38rem 0.65rem;font-size:0.84rem;" placeholder="Search state..." />

            <div class="india-state-list" id="${containerId}-list"></div>

            <div id="${containerId}-preview" class="text-xs text-muted" style="background:var(--bg);padding:0.65rem;border-radius:8px;border:1px solid var(--border);">
              Click any State or NGO pin to inspect details.
            </div>
          </aside>
        </div>
      </div>
    `;

    const svgEl = document.getElementById(`${containerId}-svg`);
    const districtsG = document.getElementById(`${containerId}-districts-g`);
    const pinsG = document.getElementById(`${containerId}-pins-g`);
    const tipEl = document.getElementById(`${containerId}-tip`);
    const stSelect = document.getElementById(`${containerId}-st`);
    const dtSelect = document.getElementById(`${containerId}-dt`);
    const causeSelect = document.getElementById(`${containerId}-cause`);
    const indSelect = document.getElementById(`${containerId}-ind`);
    const searchInput = document.getElementById(`${containerId}-search`);

    // Mount district paths once
    districtsG.innerHTML = featurePaths.map((fp) =>
      `<path class="india-district-path" data-idx="${fp.idx}" data-state="${esc(fp.state)}" data-district="${esc(fp.district)}" d="${fp.d}" fill="#EEF2F6"/>`
    ).join('');

    function computeStateStats() {
      const filteredNgos = allNgos.filter((n) =>
        selectedCause === 'All' || String(n.cause_category || '').toLowerCase() === selectedCause.toLowerCase()
      );

      const map = {};
      for (const s of allGeoStates) {
        map[s] = {
          state: s,
          ngo_count: 0,
          verified_count: 0,
          funds_collected: 0,
          reported_spent: 0,
          campaigns_count: 0,
          ngos: []
        };
      }

      for (const n of filteredNgos) {
        const s = normState(n.state);
        if (!map[s]) {
          map[s] = { state: s, ngo_count: 0, verified_count: 0, funds_collected: 0, reported_spent: 0, campaigns_count: 0, ngos: [] };
        }
        map[s].ngo_count += 1;
        if (n.verification_status === 'Verified') map[s].verified_count += 1;
        map[s].funds_collected += Number(n.total_funds_collected || 0);
        map[s].reported_spent += Number(n.total_reported_spent || 0);
        map[s].campaigns_count += Number(n.active_campaigns_count || 0);
        map[s].ngos.push(n);
      }

      return { filteredNgos, stateMap: map };
    }

    function formatMetric(val, ind) {
      if (ind === 'funds_collected' || ind === 'reported_spent') return formatINR(val);
      return Number(val || 0).toLocaleString('en-IN');
    }

    function zoomToState(stateName) {
      if (stateName === 'All') {
        viewBox = { x: 0, y: 0, w: W, h: H };
        svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
        return;
      }
      const matching = features.filter((f) => normState(f.properties?.st_nm) === stateName);
      if (!matching.length) return;
      const b = computeGeoBounds(matching);
      const p1 = project(b.maxLat, b.minLng);
      const p2 = project(b.minLat, b.maxLng);
      const pad = 28;
      const vx = Math.max(0, p1.x - pad);
      const vy = Math.max(0, p1.y - pad);
      const vw = Math.min(W, Math.max(90, (p2.x - p1.x) + pad * 2));
      const vh = Math.min(H, Math.max(90, (p2.y - p1.y) + pad * 2));
      viewBox = { x: vx, y: vy, w: vw, h: vh };
      svgEl.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
    }

    function updateMap() {
      const { filteredNgos, stateMap } = computeStateStats();
      const rows = Object.values(stateMap);
      const maxVal = Math.max(1, ...rows.map((r) => Number(r[selectedIndicator] || 0)));
      const grandTotal = rows.reduce((s, r) => s + Number(r[selectedIndicator] || 0), 0);

      // Update total & legend
      document.getElementById(`${containerId}-total`).textContent = formatMetric(grandTotal, selectedIndicator);
      const activeStatesCount = rows.filter((r) => r.ngo_count > 0).length;
      document.getElementById(`${containerId}-count`).textContent = `${activeStatesCount} active / ${allGeoStates.length} States & UTs`;

      document.getElementById(`${containerId}-legend`).innerHTML = `
        <strong>Impact Scale (${esc(indSelect.options[indSelect.selectedIndex].text)})</strong>
        <div class="india-legend-row"><span class="india-legend-dot" style="background:#15803D;"></span> Top Tier (≥ 90%)</div>
        <div class="india-legend-row"><span class="india-legend-dot" style="background:#2ECC71;"></span> High (70% – 89%)</div>
        <div class="india-legend-row"><span class="india-legend-dot" style="background:#86EFAC;"></span> Moderate (45% – 69%)</div>
        <div class="india-legend-row"><span class="india-legend-dot" style="background:#FDE68A;"></span> Emerging (20% – 44%)</div>
        <div class="india-legend-row"><span class="india-legend-dot" style="background:#FDBA74;"></span> Starter (&lt; 20%)</div>
        <div class="india-legend-row"><span class="india-legend-dot" style="background:#EEF2F6;border:1px solid #CBD5E1;"></span> No NGOs Enrolled Yet</div>
      `;

      // Recolor all 760 districts cleanly
      districtsG.querySelectorAll('.india-district-path').forEach((pathEl) => {
        const st = pathEl.getAttribute('data-state');
        const dt = pathEl.getAttribute('data-district');
        const stat = stateMap[st];
        const val = stat ? Number(stat[selectedIndicator] || 0) : 0;
        const isDimmed = (selectedState !== 'All' && st !== selectedState)
          || (selectedDistrict !== 'All' && dt !== selectedDistrict);

        pathEl.setAttribute('fill', colorForRatio(val / maxVal, val > 0));
        pathEl.style.opacity = isDimmed ? '0.28' : '1';
      });

      // Plot NGO pins (with slight jitter for same-city NGOs)
      const seen = {};
      const visibleNgos = filteredNgos.filter((n) => selectedState === 'All' || normState(n.state) === selectedState);
      pinsG.innerHTML = visibleNgos.map((n) => {
        const lat = Number(n.latitude || 21.14);
        const lng = Number(n.longitude || 79.08);
        const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
        const k = seen[key] || 0;
        seen[key] = k + 1;
        const p = project(lat, lng);
        const x = p.x + k * 7;
        const y = p.y - k * 5;
        const pinColor = n.verification_status === 'Verified' ? '#14213D' : '#FCA311';
        return `
          <g class="india-ngo-pin" data-ngo-id="${n.id}" style="cursor:pointer;">
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="#2ECC71" fill-opacity="0.28"/>
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${pinColor}" stroke="#FFFFFF" stroke-width="1.5"/>
          </g>
        `;
      }).join('');

      pinsG.querySelectorAll('.india-ngo-pin').forEach((pin) => {
        pin.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = Number(pin.getAttribute('data-ngo-id'));
          const ngo = allNgos.find((x) => x.id === id);
          if (!ngo) return;
          document.getElementById(`${containerId}-preview`).innerHTML = `
            <div class="flex-between mb-1"><strong>${esc(ngo.name)}</strong>${verificationBadge(ngo.verification_status)}</div>
            <div class="text-xs text-muted mb-1">${esc(ngo.city)}, ${esc(ngo.state)} · ${esc(ngo.cause_category)}</div>
            <div class="text-xs mb-1">Collected: <strong>${formatINR(ngo.total_funds_collected)}</strong> · Spent: ${formatINR(ngo.total_reported_spent)}</div>
            <a href="/pages/ngo-details.html?id=${ngo.id}" class="btn btn-sm btn-primary">Inspect NGO →</a>
          `;
          if (typeof onSelectNgo === 'function') onSelectNgo(ngo);
        });
      });

      // Update sparkline (ascending active states + baseline)
      const sortedAsc = [...rows].sort((a, b) => a[selectedIndicator] - b[selectedIndicator]).slice(-18);
      document.getElementById(`${containerId}-spark`).innerHTML = sortedAsc.map((r) => {
        const ratio = r[selectedIndicator] / maxVal;
        const h = Math.max(4, Math.round(ratio * 42));
        const c = colorForRatio(ratio, r[selectedIndicator] > 0);
        return `<div class="india-spark-bar" style="height:${h}px;background:${c === '#EEF2F6' ? '#CBD5E1' : c};" title="${esc(r.state)}: ${formatMetric(r[selectedIndicator], selectedIndicator)}"></div>`;
      }).join('');

      // Update ranked state list
      const ranked = [...rows]
        .filter((r) => !searchText || r.state.toLowerCase().includes(searchText.toLowerCase()))
        .sort((a, b) => (b[selectedIndicator] - a[selectedIndicator]) || a.state.localeCompare(b.state));

      document.getElementById(`${containerId}-list`).innerHTML = ranked.map((r) => `
        <div class="india-state-row ${selectedState === r.state ? 'active' : ''}" data-state="${esc(r.state)}">
          <span>${esc(r.state)} <span class="text-xs text-muted">(${r.ngo_count})</span></span>
          <strong style="color:${r[selectedIndicator] > 0 ? 'var(--navy)' : 'var(--text-muted)'};">${formatMetric(r[selectedIndicator], selectedIndicator)}</strong>
        </div>
      `).join('');

      document.querySelectorAll(`#${containerId}-list .india-state-row`).forEach((rowEl) => {
        rowEl.addEventListener('click', () => {
          const st = rowEl.getAttribute('data-state');
          stSelect.value = st;
          onStateChange(st);
        });
      });
    }

    function onStateChange(st) {
      selectedState = st;
      selectedDistrict = 'All';
      const dists = st === 'All' ? [] : Array.from(stateDistrictMap[st] || []).sort();
      dtSelect.innerHTML = `<option value="All">All Districts (${dists.length || 760})</option>`
        + dists.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
      zoomToState(st);

      const { stateMap } = computeStateStats();
      const info = stateMap[st];
      if (st !== 'All' && info) {
        document.getElementById(`${containerId}-preview`).innerHTML = `
          <strong>${esc(st)}</strong> · ${info.ngo_count} NGO(s) (${info.verified_count} Verified)<br/>
          Collected: <strong>${formatINR(info.funds_collected)}</strong> · Reported Spent: ${formatINR(info.reported_spent)}
          <div class="mt-1"><button type="button" id="${containerId}-open-drawer" class="btn btn-sm btn-primary" style="width:100%;">Explore ${esc(st)} NGOs (${info.ngo_count}) →</button></div>
        `;
        const openBtn = document.getElementById(`${containerId}-open-drawer`);
        if (openBtn && window.Seva3D && typeof window.Seva3D.openStateNgoDrawer === 'function') {
          openBtn.addEventListener('click', () => window.Seva3D.openStateNgoDrawer(st, info.ngos));
        }
      }
      updateMap();
    }

    // Tooltip & Click on any district polygon
    districtsG.addEventListener('mousemove', (e) => {
      const target = e.target.closest('.india-district-path');
      if (!target) { tipEl.classList.add('hidden'); return; }
      const st = target.getAttribute('data-state');
      const dt = target.getAttribute('data-district');
      const { stateMap } = computeStateStats();
      const info = stateMap[st] || { ngo_count: 0, verified_count: 0, funds_collected: 0, reported_spent: 0 };
      const wrapRect = document.getElementById(`${containerId}-wrap`).getBoundingClientRect();

      tipEl.classList.remove('hidden');
      tipEl.style.left = `${Math.min(wrapRect.width - 210, Math.max(10, e.clientX - wrapRect.left + 12))}px`;
      tipEl.style.top = `${Math.max(10, e.clientY - wrapRect.top - 12)}px`;
      tipEl.innerHTML = `
        <strong style="color:#2ECC71;">${esc(dt)}</strong><div class="text-xs" style="color:#94A3B8;">${esc(st)}</div>
        <div style="margin-top:4px;">NGOs: <strong>${info.ngo_count}</strong> (${info.verified_count} Verified)</div>
        <div>Collected: <strong>${formatINR(info.funds_collected)}</strong></div>
      `;
    });

    districtsG.addEventListener('mouseleave', () => tipEl.classList.add('hidden'));
    districtsG.addEventListener('click', (e) => {
      const target = e.target.closest('.india-district-path');
      if (!target) return;
      const st = target.getAttribute('data-state');
      stSelect.value = st;
      onStateChange(st);
    });

    // Zoom & Drag Pan Controls
    function applyZoom(factor) {
      const nw = Math.min(W, Math.max(120, viewBox.w * factor));
      const nh = Math.min(H, Math.max(120, viewBox.h * factor));
      viewBox.x = Math.max(0, Math.min(W - nw, viewBox.x + (viewBox.w - nw) / 2));
      viewBox.y = Math.max(0, Math.min(H - nh, viewBox.y + (viewBox.h - nh) / 2));
      viewBox.w = nw;
      viewBox.h = nh;
      svgEl.setAttribute('viewBox', `${viewBox.x.toFixed(1)} ${viewBox.y.toFixed(1)} ${viewBox.w.toFixed(1)} ${viewBox.h.toFixed(1)}`);
    }

    document.getElementById(`${containerId}-zin`).addEventListener('click', () => applyZoom(0.75));
    document.getElementById(`${containerId}-zout`).addEventListener('click', () => applyZoom(1.33));
    const toggle3dBtn = document.getElementById(`${containerId}-3d-toggle`);
    const wrapEl = document.getElementById(`${containerId}-wrap`);
    if (toggle3dBtn && wrapEl) {
      toggle3dBtn.addEventListener('click', () => {
        const is3d = wrapEl.classList.toggle('is-3d');
        toggle3dBtn.className = is3d ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
        toggle3dBtn.textContent = is3d ? '🗺️ Elevated View: ON' : '🗺️ Elevated View';
      });
    }
    document.getElementById(`${containerId}-reset`).addEventListener('click', () => {
      stSelect.value = 'All';
      causeSelect.value = 'All';
      selectedCause = 'All';
      onStateChange('All');
    });

    let panning = false, startPt = { x: 0, y: 0 };
    function panByClientDelta(clientX, clientY) {
      const r = svgEl.getBoundingClientRect();
      const dx = ((clientX - startPt.x) / (r.width || W)) * viewBox.w;
      const dy = ((clientY - startPt.y) / (r.height || H)) * viewBox.h;
      startPt = { x: clientX, y: clientY };
      viewBox.x = Math.max(0, Math.min(W - viewBox.w, viewBox.x - dx));
      viewBox.y = Math.max(0, Math.min(H - viewBox.h, viewBox.y - dy));
      svgEl.setAttribute('viewBox', `${viewBox.x.toFixed(1)} ${viewBox.y.toFixed(1)} ${viewBox.w.toFixed(1)} ${viewBox.h.toFixed(1)}`);
    }
    svgEl.addEventListener('mousedown', (e) => { panning = true; startPt = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('mousemove', (e) => { if (panning) panByClientDelta(e.clientX, e.clientY); });
    window.addEventListener('mouseup', () => { panning = false; });
    svgEl.addEventListener('touchstart', (e) => {
      if (!e.touches.length) return;
      panning = true;
      startPt = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    svgEl.addEventListener('touchmove', (e) => {
      if (!panning || !e.touches.length) return;
      panByClientDelta(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener('touchend', () => { panning = false; });

    stSelect.addEventListener('change', () => onStateChange(stSelect.value));
    dtSelect.addEventListener('change', () => { selectedDistrict = dtSelect.value; updateMap(); });
    causeSelect.addEventListener('change', () => { selectedCause = causeSelect.value; updateMap(); });
    indSelect.addEventListener('change', () => { selectedIndicator = indSelect.value; updateMap(); });
    searchInput.addEventListener('input', () => { searchText = searchInput.value.trim(); updateMap(); });

    updateMap();
  }

  window.SevaMap = { renderNgoMap };
})();
