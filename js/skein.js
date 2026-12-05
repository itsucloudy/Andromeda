// Nobodle-Inspired Deep-Space Starfield, Orbital Arcs & Constellation Canvas
// 3 Quality Presets: 'full' (starfield + constellations + orbital arcs + shooting stars),
// 'mid' (balanced starfield + orbital arcs), 'low' (static crisp minimal stars, 0% animation CPU).

export function initSkeinCanvas(canvasId = 'skein-canvas') {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return () => {};

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MODE_KEY = 'andromeda_visual_mode';
  const VALID_MODES = ['full', 'mid', 'low'];

  const qualityMode = 'full';
  let rafId = null;
  let lastFrame = 0;
  let elapsed = 0;
  let width = 0;
  let height = 0;
  let scrollNorm = 0;
  let scrollRaf = false;
  let dpr = 1;

  // Deterministic pseudo-random stars so constellation geometry stays stable
  function seeded(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  const stars = Array.from({ length: 150 }, (_, i) => {
    const temp = i % 5;
    return {
      x: seeded(i * 3 + 1),
      y: seeded(i * 3 + 2),
      r: 0.65 + seeded(i * 3 + 3) * 1.55,
      phase: seeded(i * 7 + 4) * Math.PI * 2,
      twinkleSpeed: 0.8 + seeded(i * 5 + 2) * 2.0,
      parallax: 0.04 + (i % 4) * 0.045,
      tint: temp === 0 ? 'gold' : temp === 1 ? 'cyan' : 'white'
    };
  });

  // Occasional subtle shooting star in 'full' mode
  let meteor = null;
  let nextMeteorAt = 3.5;

  function getPalette() {
    const theme = document.documentElement.getAttribute('data-theme') || 'cosmos';
    const isLight = theme === 'paper' || theme === 'sepia' || theme === 'high-contrast';
    if (isLight) {
      return {
        white: 'rgba(20, 34, 64, 0.22)',
        gold: 'rgba(178, 120, 16, 0.36)',
        cyan: 'rgba(29, 78, 216, 0.26)',
        orbit: 'rgba(20, 34, 64, 0.08)',
        constellation: 'rgba(20, 34, 64, 0.09)',
        nebulaA: 'rgba(178, 120, 16, 0.05)',
        nebulaB: 'rgba(29, 78, 216, 0.05)'
      };
    }
    return {
      white: 'rgba(236, 243, 255, 0.88)',
      gold: 'rgba(245, 185, 66, 0.92)',
      cyan: 'rgba(125, 211, 252, 0.90)',
      orbit: 'rgba(148, 179, 255, 0.10)',
      constellation: 'rgba(125, 211, 252, 0.14)',
      nebulaA: 'rgba(62, 108, 232, 0.12)',
      nebulaB: 'rgba(245, 185, 66, 0.07)'
    };
  }

  let pal = getPalette();

  function updateAltitudeHud() {
    const numEl = document.getElementById('altitude-value');
    const barEl = document.getElementById('scroll-altitude-fill');
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollNorm = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    // Orbital distance readout (km from Earth orbit out to Deep Space)
    const km = Math.round(420 + scrollNorm * 384000);
    if (numEl) numEl.textContent = `${km.toLocaleString()} KM`;
    if (barEl) barEl.style.width = `${Math.round(scrollNorm * 100)}%`;
  }

  function resize() {
    width = Math.max(320, window.innerWidth);
    height = Math.max(320, window.innerHeight);
    dpr = qualityMode === 'full' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(elapsed);
  }

  function drawOrbitalArcs(scrollY) {
    ctx.save();
    ctx.strokeStyle = pal.orbit;
    ctx.lineWidth = 1;
    const cx = width * 0.5;
    const baseCy = height * 1.18 - scrollY * 0.06;
    const radii = [
      Math.max(width, height) * 0.48,
      Math.max(width, height) * 0.68,
      Math.max(width, height) * 0.90
    ];
    for (let i = 0; i < radii.length; i++) {
      ctx.beginPath();
      ctx.arc(cx, baseCy, radii[i], Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(t) {
    ctx.clearRect(0, 0, width, height);
    const scrollY = window.scrollY;

    // 1. Subtle deep-space nebula glow (full & mid)
    if (qualityMode !== 'low') {
      const g1 = ctx.createRadialGradient(width * 0.5, height * 0.06, 20, width * 0.5, height * 0.12, Math.max(width, height) * 0.6);
      g1.addColorStop(0, pal.nebulaA);
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      if (qualityMode === 'full') {
        const g2 = ctx.createRadialGradient(width * 0.84, height * 0.2, 10, width * 0.84, height * 0.2, Math.max(width, height) * 0.38);
        g2.addColorStop(0, pal.nebulaB);
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, width, height);
      }
    }

    // 2. Signature Nobodle planetary orbital arcs
    drawOrbitalArcs(scrollY);

    // 3. Stars (Full: 150, Mid: 75, Low: 32 static)
    const count = qualityMode === 'full' ? 150 : qualityMode === 'mid' ? 75 : 32;
    const activePoints = [];

    for (let i = 0; i < count; i++) {
      const s = stars[i];
      const sx = s.x * width;
      const rawY = (s.y * height - scrollY * s.parallax) % height;
      const sy = rawY < 0 ? rawY + height : rawY;
      const twinkle = qualityMode === 'low'
        ? 0.65
        : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.phase));

      ctx.globalAlpha = twinkle;
      ctx.fillStyle = pal[s.tint];
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();

      if (qualityMode === 'full' && i < 36) {
        activePoints.push({ x: sx, y: sy });
      }
    }
    ctx.globalAlpha = 1;

    // 4. Constellation filaments (Full mode only)
    if (qualityMode === 'full' && activePoints.length > 1) {
      const maxDist = Math.min(155, width * 0.16);
      ctx.strokeStyle = pal.constellation;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let i = 0; i < activePoints.length; i++) {
        for (let j = i + 1; j < activePoints.length; j++) {
          const dx = activePoints[i].x - activePoints[j].x;
          const dy = activePoints[i].y - activePoints[j].y;
          if (dx * dx + dy * dy < maxDist * maxDist) {
            ctx.moveTo(activePoints[i].x, activePoints[i].y);
            ctx.lineTo(activePoints[j].x, activePoints[j].y);
          }
        }
      }
      ctx.stroke();
    }

    // 5. Subtle shooting star (Full mode only)
    if (qualityMode === 'full') {
      if (!meteor && t >= nextMeteorAt) {
        meteor = {
          x: width * (0.15 + Math.random() * 0.65),
          y: height * (0.06 + Math.random() * 0.28),
          vx: 360 + Math.random() * 180,
          vy: 140 + Math.random() * 90,
          life: 0,
          maxLife: 0.72
        };
      }
      if (meteor) {
        const p = meteor.life / meteor.maxLife;
        const alpha = Math.sin(p * Math.PI) * 0.75;
        const tailX = meteor.x - meteor.vx * 0.14;
        const tailY = meteor.y - meteor.vy * 0.14;
        const mg = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
        mg.addColorStop(0, `rgba(255, 240, 195, ${alpha})`);
        mg.addColorStop(1, 'rgba(125, 211, 252, 0)');
        ctx.strokeStyle = mg;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }
    }
  }

  function tick(now) {
    if (document.hidden || qualityMode === 'low' || reducedMotion) {
      rafId = null;
      return;
    }
    const minDelta = qualityMode === 'full' ? 28 : 44;
    if (now - lastFrame >= minDelta) {
      const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.033;
      lastFrame = now;
      elapsed += dt;
      if (meteor) {
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        meteor.life += dt;
        if (meteor.life >= meteor.maxLife) {
          meteor = null;
          nextMeteorAt = elapsed + 5 + Math.random() * 6;
        }
      }
      draw(elapsed);
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!reducedMotion && qualityMode !== 'low' && !document.hidden && !rafId) {
      lastFrame = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function getQuality() {
    return 'full';
  }

  const themeObserver = new MutationObserver(() => {
    pal = getPalette();
    draw(elapsed);
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const onScroll = () => {
    if (scrollRaf) return;
    scrollRaf = true;
    window.requestAnimationFrame(() => {
      scrollRaf = false;
      updateAltitudeHud();
      if (qualityMode === 'low' || reducedMotion) draw(elapsed);
    });
  };
  const onVisibility = () => { if (!document.hidden) startLoop(); };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  document.documentElement.setAttribute('data-visual-mode', qualityMode);
  pal = getPalette();
  updateAltitudeHud();
  resize();
  startLoop();

  window.__andromedaSky = { getQuality };

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibility);
    themeObserver.disconnect();
  };
}
