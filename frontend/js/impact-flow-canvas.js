(function () {
  function fmtINR(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  /**
   * Renders an interactive HTML5 Canvas Rupee-to-Impact Flow Network
   * with animated value particles, Bezier links, and live hover tooltips.
   */
  function renderRupeeFlow(containerId, analytics) {
    const host = document.getElementById(containerId);
    if (!host || !analytics) return;

    const totals = analytics.totals || {};
    const ngos = analytics.all_ngos_ledger || [];
    const camps = analytics.campaign_comparison || [];

    const causeTotals = {};
    camps.forEach((c) => {
      const cat = c.category || 'Other';
      causeTotals[cat] = (causeTotals[cat] || 0) + Number(c.amount_collected || 0);
    });
    const topCauses = Object.entries(causeTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    host.innerHTML = `
      <div class="impact-flow-shell">
        <div class="flex-between mb-2">
          <div>
            <div class="flex gap-sm" style="align-items:center;">
              <span class="live-pulse-dot"></span>
              <span class="text-xs" style="color:#2ECC71;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">Live Rupee-to-Impact Flow Engine</span>
            </div>
            <h3 style="color:#fff;margin:0.2rem 0 0;">Interactive Transparency Constellation</h3>
          </div>
          <div class="text-xs" style="color:#94A3B8;">Hover any node to inspect live ₹ & verification telemetry</div>
        </div>
        <canvas class="impact-flow-canvas" id="${containerId}-canvas"></canvas>
        <div class="flow-tooltip hidden" id="${containerId}-tip"></div>
      </div>
    `;

    const canvas = document.getElementById(`${containerId}-canvas`);
    const tip = document.getElementById(`${containerId}-tip`);
    const ctx = canvas.getContext('2d');

    let w = 900;
    let h = 330;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(520, rect.width || 900);
      h = 330;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    const verifiedCount = ngos.filter((n) => n.verification_status === 'Verified').length;
    const reviewCount = Math.max(0, ngos.length - verifiedCount);

    const nodes = [
      // Col 0: Sources
      { id: 'donors', col: 0, yFrac: 0.34, color: '#FCA311', label: 'UPI & QR Contributions', meta: `${totals.total_donations_count || 0} confirmed · ${fmtINR(totals.total_collected_inr)}` },
      { id: 'volunteers', col: 0, yFrac: 0.72, color: '#38BDF8', label: 'Volunteers & Citizens', meta: `${totals.total_volunteers_enrolled || 0} volunteers · ${totals.total_donors_enrolled || 0} donors` },
      // Col 1: NGOs
      { id: 'ngo_ver', col: 1, yFrac: 0.34, color: '#2ECC71', label: `Verified NGOs (${verifiedCount})`, meta: `Admin-reviewed registration & docs across ${totals.states_covered || 0} states` },
      { id: 'ngo_rev', col: 1, yFrac: 0.72, color: '#94A3B8', label: `Pending / Other (${reviewCount})`, meta: 'Clearly labelled unverified / under review' },
      // Col 2: Top Causes
      ...(topCauses.length ? topCauses : [['Education', 0], ['Healthcare', 0]]).map(([cat, amt], idx, arr) => ({
        id: `cause_${idx}`,
        col: 2,
        yFrac: (idx + 1) / (arr.length + 1),
        color: ['#2ECC71', '#38BDF8', '#FCA311', '#A78BFA'][idx % 4],
        label: cat,
        meta: `Collected: ${fmtINR(amt)}`
      })),
      // Col 3: Verified Outcomes
      { id: 'spent', col: 3, yFrac: 0.28, color: '#2ECC71', label: 'Reported Expenditure', meta: `${fmtINR(totals.total_reported_spent_inr)} reported across bills & vouchers` },
      { id: 'benef', col: 3, yFrac: 0.70, color: '#FCA311', label: 'Beneficiaries Reached', meta: `${Number(totals.total_reported_beneficiaries || 0).toLocaleString('en-IN')} reported · ${totals.approved_activities || 0} approved activities` }
    ];

    const colX = [0.12, 0.38, 0.65, 0.89];
    function getPos(n) {
      return { x: w * colX[n.col], y: h * n.yFrac };
    }

    const edges = [
      ['donors', 'ngo_ver'],
      ['donors', 'ngo_rev'],
      ['volunteers', 'ngo_ver'],
      ...topCauses.map((_, idx) => ['ngo_ver', `cause_${idx}`]),
      ...(topCauses.length ? [['ngo_rev', 'cause_0']] : []),
      ...topCauses.map((_, idx) => [`cause_${idx}`, idx % 2 === 0 ? 'spent' : 'benef'])
    ];

    const particles = [];
    for (let i = 0; i < 34; i++) {
      const edge = edges[i % edges.length];
      particles.push({
        from: edge[0],
        to: edge[1],
        t: Math.random(),
        speed: 0.0022 + Math.random() * 0.0025
      });
    }

    let hoveredId = null;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    function bezierPoint(p0, p1, t) {
      const cx1 = p0.x + (p1.x - p0.x) * 0.5;
      const cy1 = p0.y;
      const cx2 = p0.x + (p1.x - p0.x) * 0.5;
      const cy2 = p1.y;
      const u = 1 - t;
      return {
        x: u ** 3 * p0.x + 3 * u ** 2 * t * cx1 + 3 * u * t ** 2 * cx2 + t ** 3 * p1.x,
        y: u ** 3 * p0.y + 3 * u ** 2 * t * cy1 + 3 * u * t ** 2 * cy2 + t ** 3 * p1.y
      };
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);

      // Draw edges
      for (const [fId, tId] of edges) {
        const fn = nodes.find((n) => n.id === fId);
        const tn = nodes.find((n) => n.id === tId);
        if (!fn || !tn) continue;
        const p0 = getPos(fn);
        const p1 = getPos(tn);
        const active = hoveredId && (hoveredId === fId || hoveredId === tId);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.bezierCurveTo(p0.x + (p1.x - p0.x) * 0.5, p0.y, p0.x + (p1.x - p0.x) * 0.5, p1.y, p1.x, p1.y);
        ctx.strokeStyle = active ? 'rgba(46, 204, 113, 0.72)' : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = active ? 2.6 : 1.5;
        ctx.stroke();
      }

      // Draw animated particles
      if (!reduced) {
        for (const p of particles) {
          p.t = (p.t + p.speed) % 1;
          const fn = nodes.find((n) => n.id === p.from);
          const tn = nodes.find((n) => n.id === p.to);
          if (!fn || !tn) continue;
          const pt = bezierPoint(getPos(fn), getPos(tn), p.t);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2.7, 0, Math.PI * 2);
          ctx.fillStyle = tn.color;
          ctx.fill();
        }
      }

      // Draw nodes
      for (const n of nodes) {
        const p = getPos(n);
        const isHover = hoveredId === n.id;

        ctx.beginPath();
        ctx.arc(p.x, p.y, isHover ? 16 : 12, 0, Math.PI * 2);
        ctx.fillStyle = isHover ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.fill();

        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = n.col === 3 ? 'right' : (n.col === 0 ? 'left' : 'center');
        const labelX = n.col === 3 ? p.x - 14 : (n.col === 0 ? p.x + 14 : p.x);
        const labelY = n.col === 1 || n.col === 2 ? p.y - 16 : p.y + 4;
        ctx.fillText(n.label, labelX, labelY);
      }

      scheduleDraw();
    }

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let hit = null;
      for (const n of nodes) {
        const p = getPos(n);
        if (Math.hypot(mx - p.x, my - p.y) <= 22) {
          hit = n;
          break;
        }
      }
      hoveredId = hit ? hit.id : null;
      canvas.style.cursor = hit ? 'pointer' : 'default';
      if (hit) {
        tip.classList.remove('hidden');
        tip.style.left = `${Math.min(w - 220, Math.max(12, mx + 12))}px`;
        tip.style.top = `${Math.max(12, my - 10)}px`;
        tip.innerHTML = `<strong style="color:${hit.color};">${hit.label}</strong><div style="margin-top:2px;color:#CBD5E1;">${hit.meta}</div>`;
      } else {
        tip.classList.add('hidden');
      }
      if (reduced) draw();
    });

    canvas.addEventListener('mouseleave', () => {
      hoveredId = null;
      tip.classList.add('hidden');
    });

    let isVisible = true;
    let isDisposed = false;
    function scheduleDraw() {
      if (!reduced && !isDisposed && isVisible && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          draw();
        });
      }
    }

    const onResize = () => {
      resize();
      if (reduced) draw();
    };
    window.addEventListener('resize', onResize);
    const onVisibility = () => { if (!document.hidden) scheduleDraw(); };
    document.addEventListener('visibilitychange', onVisibility);

    let observer = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible) scheduleDraw();
        else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }, { threshold: 0.02 });
      observer.observe(canvas);
    }

    draw();
    return () => {
      isDisposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (observer) observer.disconnect();
    };
  }

  /**
   * Renders an animated 5-Axis Transparency Radar Canvas for an NGO's Impact Scorecard
   */
  function renderScorecardRadar(canvasId, indicators = []) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !indicators.length) return;
    const ctx = canvas.getContext('2d');
    const size = 290;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const maxR = 92;
    const count = indicators.length;
    const targetValues = indicators.map((ind) => (ind.score === null ? 0 : Number(ind.score) / 100));

    function drawFrame(progress) {
      ctx.clearRect(0, 0, size, size);

      // Concentric rings
      for (let ring = 1; ring <= 4; ring++) {
        const r = (maxR * ring) / 4;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI * 2) / count;
          const x = cx + Math.cos(ang) * r;
          const y = cy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Axis spokes & short labels
      const shortLabels = ['Verification', 'Financials', 'Activities', 'Evidence', 'Feedback'];
      for (let i = 0; i < count; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / count;
        const x = cx + Math.cos(ang) * maxR;
        const y = cy + Math.sin(ang) * maxR;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = '#E2E8F0';
        ctx.stroke();

        const lx = cx + Math.cos(ang) * (maxR + 22);
        const ly = cy + Math.sin(ang) * (maxR + 22);
        ctx.font = '700 11px Inter, sans-serif';
        ctx.fillStyle = '#14213D';
        ctx.textAlign = 'center';
        ctx.fillText(shortLabels[i] || indicators[i].label.slice(0, 10), lx, ly + 4);
      }

      // Filled polygon
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / count;
        const val = targetValues[i] * progress * maxR;
        const x = cx + Math.cos(ang) * val;
        const y = cy + Math.sin(ang) * val;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(46, 204, 113, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#1E9E55';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Points
      for (let i = 0; i < count; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / count;
        const val = targetValues[i] * progress * maxR;
        const x = cx + Math.cos(ang) * val;
        const y = cy + Math.sin(ang) * val;
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#14213D';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    if (window.SevaMotion) {
      window.SevaMotion.animateSpring({ from: 0, to: 1, stiffness: 110, damping: 16, onUpdate: drawFrame });
    } else {
      drawFrame(1);
    }
  }

  window.SevaFlowCanvas = {
    renderRupeeFlow,
    renderScorecardRadar
  };
})();
