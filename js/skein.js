export function initSkeinCanvas(canvasId = 'skein-canvas') {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return () => {};

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let rafId = null;
  let lastFrame = 0;
  let width = 0;
  let height = 0;
  let phase = 0;
  let scrollRaf = false;

  let palette = {
    cloud: 'rgba(255, 255, 255, 0.72)',
    highlight: 'rgba(255, 249, 232, 0.85)'
  };

  // Offscreen pre-rendered cloud sprite (allocated once, drawn cheaply via drawImage)
  const sprite = document.createElement('canvas');
  sprite.width = 320;
  sprite.height = 180;
  const sctx = sprite.getContext('2d');

  // Lightweight 8-cloud parallax fleet (dpr = 1 for silky performance)
  const clouds = Array.from({ length: 8 }, (_, i) => {
    const layer = i % 3;
    return {
      xRatio: ((i * 0.19 + 0.06) % 1.25) - 0.12,
      yRatio: 0.08 + ((i * 0.14) % 0.78),
      scale: layer === 0 ? 0.75 : layer === 1 ? 1.1 : 1.45,
      speed: layer === 0 ? 0.00014 : layer === 1 ? 0.00026 : 0.0004,
      parallax: layer === 0 ? 0.08 : layer === 1 ? 0.18 : 0.3,
      alpha: layer === 0 ? 0.34 : layer === 1 ? 0.52 : 0.68
    };
  });

  function buildCloudSprite() {
    if (!sctx) return;
    sctx.clearRect(0, 0, sprite.width, sprite.height);
    const puffs = [
      { x: 160, y: 96, r: 66 },
      { x: 102, y: 108, r: 48 },
      { x: 218, y: 110, r: 52 },
      { x: 136, y: 76, r: 46 },
      { x: 186, y: 80, r: 44 }
    ];
    for (const p of puffs) {
      const g = sctx.createRadialGradient(p.x, p.y - p.r * 0.2, p.r * 0.08, p.x, p.y, p.r);
      g.addColorStop(0, palette.highlight);
      g.addColorStop(0.55, palette.cloud);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      sctx.fillStyle = g;
      sctx.beginPath();
      sctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      sctx.fill();
    }
  }

  function refreshColors() {
    const style = getComputedStyle(document.documentElement);
    palette = {
      cloud: style.getPropertyValue('--cloud-color').trim() || 'rgba(255, 255, 255, 0.72)',
      highlight: style.getPropertyValue('--cloud-highlight').trim() || 'rgba(255, 249, 232, 0.85)'
    };
    buildCloudSprite();
  }

  function updateAltitudeHud() {
    const numEl = document.getElementById('altitude-value');
    const barEl = document.getElementById('scroll-altitude-fill');
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    const feet = Math.round(36000 - ratio * 34500);
    if (numEl) numEl.textContent = feet.toLocaleString();
    if (barEl) barEl.style.width = `${Math.round(ratio * 100)}%`;
  }

  function resize() {
    width = Math.max(320, window.innerWidth);
    height = Math.max(320, window.innerHeight);
    canvas.width = width;
    canvas.height = height;
    draw(phase);
  }

  function draw(t) {
    ctx.clearRect(0, 0, width, height);
    const scrollY = window.scrollY;
    const mobileScale = width < 640 ? 0.68 : 1;

    for (const c of clouds) {
      const drift = (c.xRatio + t * c.speed) % 1.35;
      const cx = (drift - 0.18) * width;
      const rawY = (c.yRatio * height - scrollY * c.parallax) % (height + 240);
      const cy = rawY < -120 ? rawY + height + 240 : rawY;
      const w = sprite.width * c.scale * mobileScale;
      const h = sprite.height * c.scale * mobileScale;
      ctx.globalAlpha = c.alpha;
      ctx.drawImage(sprite, cx - w * 0.5, cy - h * 0.5, w, h);
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    if (document.hidden) {
      rafId = null;
      return;
    }
    // Cap cloud drift to ~24fps to eliminate CPU/GPU overhead
    if (now - lastFrame >= 42) {
      lastFrame = now;
      phase += 0.55;
      draw(phase);
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!reducedMotion && !document.hidden && !rafId) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  const themeObserver = new MutationObserver(() => {
    refreshColors();
    draw(phase);
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const onScroll = () => {
    if (scrollRaf) return;
    scrollRaf = true;
    window.requestAnimationFrame(() => {
      scrollRaf = false;
      updateAltitudeHud();
      if (reducedMotion) draw(phase);
    });
  };
  const onVisibility = () => { if (!document.hidden) startLoop(); };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  refreshColors();
  resize();
  updateAltitudeHud();

  if (!reducedMotion) {
    startLoop();
  }

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibility);
    themeObserver.disconnect();
  };
}
