(function () {
  const prefersReduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Real damped harmonic spring solver (stiffness, damping, mass)
   * inspired by Framer Motion's spring physics.
   */
  function animateSpring({ from = 0, to = 1, stiffness = 180, damping = 22, onUpdate, onComplete }) {
    if (prefersReduced()) {
      onUpdate(to);
      if (onComplete) onComplete();
      return () => {};
    }
    let position = from;
    let velocity = 0;
    let lastTime = performance.now();
    let rafId = 0;

    function tick(now) {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const force = -stiffness * (position - to);
      const damper = -damping * velocity;
      const accel = force + damper;
      velocity += accel * dt;
      position += velocity * dt;

      onUpdate(position);

      if (Math.abs(position - to) < 0.002 && Math.abs(velocity) < 0.01) {
        onUpdate(to);
        if (onComplete) onComplete();
        return;
      }
      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }

  /**
   * Smooth spring number ticker for live KPI counters
   */
  function springCounter(el, target, { prefix = '', suffix = '' } = {}) {
    if (!el) return;
    const prev = Number(el.dataset.motionValue || 0);
    const next = Number(target || 0);
    if (prev === next && el.textContent !== '—') return;
    el.dataset.motionValue = String(next);

    animateSpring({
      from: prev,
      to: next,
      stiffness: 120,
      damping: 20,
      onUpdate: (val) => {
        el.textContent = `${prefix}${Math.round(val).toLocaleString('en-IN')}${suffix}`;
      }
    });
  }

  /**
   * Scroll-linked IntersectionObserver choreography for [data-motion] elements
   */
  function observeMotionElements() {
    const targets = document.querySelectorAll('[data-motion="fade-up"], [data-motion="stagger"]');
    if (!targets.length) return;

    if (prefersReduced() || !('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-inview'));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        if (el.getAttribute('data-motion') === 'stagger') {
          Array.from(el.children).forEach((child, idx) => {
            child.style.transitionDelay = `${Math.min(idx * 55, 360)}ms`;
          });
        }
        el.classList.add('is-inview');
        observer.unobserve(el);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

    targets.forEach((el) => observer.observe(el));
  }

  /**
   * 3D magnetic tilt & cursor specular glow on cards
   */
  function attachTiltCards(selector = '.card-hover, .kpi-card, .glass-stat-card, [data-motion="tilt"]') {
    if (prefersReduced()) return;
    document.querySelectorAll(selector).forEach((card) => {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = '1';
      card.classList.add('motion-tilt-card');

      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const rx = ((y / rect.height) - 0.5) * -5.5;
        const ry = ((x / rect.width) - 0.5) * 5.5;
        card.style.setProperty('--mx', `${x}px`);
        card.style.setProperty('--my', `${y}px`);
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
      });

      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
  }

  /**
   * Magnetic spring button pull on hover
   */
  function attachMagneticButtons(selector = '[data-motion="magnetic"]') {
    if (prefersReduced()) return;
    document.querySelectorAll(selector).forEach((btn) => {
      if (btn.dataset.magBound) return;
      btn.dataset.magBound = '1';
      btn.addEventListener('mousemove', (e) => {
        const r = btn.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.16;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.16;
        btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.transform = '';
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    observeMotionElements();
    attachTiltCards();
    attachMagneticButtons();
  });

  window.SevaMotion = {
    animateSpring,
    springCounter,
    observeMotionElements,
    attachTiltCards,
    attachMagneticButtons
  };
})();
