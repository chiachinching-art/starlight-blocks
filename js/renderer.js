/* js/renderer.js — 2.5D Storybook Diorama Canvas Renderer for Starlight Blocks */
(function (root, factory) {
  const C = typeof module === 'object' && module.exports
    ? require('./constants.js')
    : root.StarlightBlocksConstants;
  const B = typeof module === 'object' && module.exports
    ? require('./board.js')
    : root.StarlightBlocksBoard;
  const api = factory(C, B);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksRenderer = api;
})(typeof window !== 'undefined' ? window : globalThis, function (C, B) {
  'use strict';

  const OUTLINE = '#4c2b1a';
  const RAINBOW_PALETTE = ['#ff7597', '#ffad47', '#ffe052', '#6ce077', '#4fd2ff', '#c27dff'];

  // v2.4 Performance & Quality State
  let currentQuality = 'high'; // 'low' | 'medium' | 'high'
  const QUALITY_CFG = {
    high:   { maxParticles: 96, bgStep: 1, rivalStep: 2, petIdleStep: 2, cutInGlow: true },
    medium: { maxParticles: 56, bgStep: 2, rivalStep: 3, petIdleStep: 3, cutInGlow: false },
    low:    { maxParticles: 24, bgStep: 6, rivalStep: 4, petIdleStep: 5, cutInGlow: false },
  };
  let renderFrameCounter = 0;
  let layoutGeneration = 1;

  // Layout metrics cache (avoids per-frame getBoundingClientRect layout thrashing)
  const canvasMetricsCache = new WeakMap();
  // Dirty-state caches per canvas
  const canvasDirtyCache = new WeakMap();
  // Offscreen bevelled block sprite cache: key -> HTMLCanvasElement
  const blockSpriteCache = new Map();
  // Offscreen wooden frame + inner grid cache: key -> HTMLCanvasElement
  const boardFrameCache = new Map();
  // Offscreen static meadow backdrop key
  let backdropStaticKey = '';

  // Pre-allocated particle pool for zero-GC bursts
  const PARTICLE_POOL_MAX = 96;
  const particlePool = [];
  let activePooledParticles = 0;
  for (let i = 0; i < PARTICLE_POOL_MAX; i++) {
    particlePool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.4, size: 3, colour: '#ffe45c' });
  }

  function setQuality(level) {
    if (level === 'low' || level === 'medium' || level === 'high') {
      if (currentQuality !== level) {
        currentQuality = level;
        backdropStaticKey = '';
      }
    }
  }

  function getQuality() {
    return currentQuality;
  }

  function getQualityConfig() {
    return QUALITY_CFG[currentQuality] || QUALITY_CFG.high;
  }

  function getActiveParticleCount() {
    return activePooledParticles;
  }

  function beginRenderFrame() {
    renderFrameCounter = (renderFrameCounter + 1) & 0x3fffffff;
  }

  function invalidateLayoutCache() {
    layoutGeneration += 1;
    backdropStaticKey = '';
    if (boardFrameCache.size > 6) boardFrameCache.clear();
    if (blockSpriteCache.size > 120) blockSpriteCache.clear();
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (typeof Image === 'undefined') return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function loadAssets() {
    const entries = [
      ['meadow', 'assets/map_windmill_meadow.webp'],
      ['arctic_pairs', 'assets/arena_arctic_pairs_portrait.webp'],
      ['mushroom_forest', 'assets/arena_mushroom_forest_portrait.webp'],
    ];
    Object.values(C.PETS).forEach((pet) => {
      entries.push([`${pet.id}_idle`, pet.idleSrc]);
      entries.push([`${pet.id}_atk`, pet.atkSrc]);
    });
    if (C.FX_ASSETS) {
      Object.entries(C.FX_ASSETS).forEach(([k, src]) => {
        entries.push([k, src]);
      });
    }
    if (C.BOSS_CONFIG) {
      Object.values(C.BOSS_CONFIG).forEach((b) => {
        if (!b || !b.id) return;
        if (b.idleSrc) entries.push([`boss_${b.id}_idle`, b.idleSrc]);
        if (b.hitSrc) entries.push([`boss_${b.id}_hit`, b.hitSrc]);
        if (b.attackSrc) entries.push([`boss_${b.id}_attack`, b.attackSrc]);
      });
    }
    const map = {};
    await Promise.all(entries.map(async ([k, src]) => {
      map[k] = await loadImage(src);
    }));
    return map;
  }

  function prepCanvas(canvas) {
    if (!canvas) return null;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    let cached = canvasMetricsCache.get(canvas);
    if (!cached || cached.gen !== layoutGeneration || cached.dpr !== dpr || cached.w <= 1 || cached.h <= 1) {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || canvas.width || 1));
      const h = Math.max(1, Math.round(rect.height || canvas.height || 1));
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      cached = { ctx, w, h, dpr, pw, ph, gen: layoutGeneration };
      canvasMetricsCache.set(canvas, cached);
    } else if (canvas.width !== cached.pw || canvas.height !== cached.ph) {
      canvas.width = cached.pw;
      canvas.height = cached.ph;
    }
    cached.ctx.setTransform(cached.dpr, 0, 0, cached.dpr, 0, 0);
    return cached;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawStar(ctx, cx, cy, outerR, innerR, points) {
    const pts = points || 4;
    ctx.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / pts - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function getCachedBlockSprite(size, style, rainbowFill, assets) {
    if (typeof document === 'undefined') return null;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const qSize = Math.max(4, Math.round(size));
    const fill = rainbowFill || style.fill;
    const tag = style.isHelper ? 'H' : (style.isBomb ? (assets && assets.fx_spark_bomb ? 'BA' : 'B') : 'N');
    const key = `${qSize}_${dpr}_${fill}_${tag}`;
    let sp = blockSpriteCache.get(key);
    if (sp) return sp;

    sp = document.createElement('canvas');
    const px = Math.max(4, Math.round(qSize * dpr));
    sp.width = px;
    sp.height = px;
    const sctx = sp.getContext('2d');
    if (!sctx) return null;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = Math.max(0.8, qSize * 0.045);
    const bx = pad;
    const by = pad;
    const bs = Math.max(1, qSize - pad * 2);
    const r = Math.max(1.5, bs * 0.22);
    const shade = rainbowFill ? 'rgba(76, 43, 26, 0.28)' : style.shade;
    const highlight = rainbowFill ? 'rgba(255, 255, 255, 0.65)' : style.highlight;

    // Chunky base fill
    roundRectPath(sctx, bx, by, bs, bs, r);
    sctx.fillStyle = fill;
    sctx.fill();

    // Bottom bevel shadow & top-left highlight (baked once into offscreen sprite!)
    sctx.save();
    sctx.clip();
    sctx.fillStyle = shade;
    sctx.fillRect(bx, by + bs * 0.72, bs, bs * 0.3);
    sctx.fillRect(bx + bs * 0.80, by, bs * 0.22, bs);

    sctx.fillStyle = highlight;
    roundRectPath(sctx, bx + bs * 0.1, by + bs * 0.08, bs * 0.74, bs * 0.28, r * 0.7);
    sctx.fill();

    if (bs > 4) {
      sctx.fillStyle = 'rgba(255,255,255,0.75)';
      sctx.beginPath();
      sctx.ellipse(bx + bs * 0.24, by + bs * 0.22, Math.max(0.5, bs * 0.11), Math.max(0.5, bs * 0.06), -0.45, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.restore();

    // Crisp warm dark-brown storybook outline
    roundRectPath(sctx, bx, by, bs, bs, r);
    sctx.lineWidth = Math.max(1.2, Math.min(2.2, qSize * 0.095));
    sctx.strokeStyle = OUTLINE;
    sctx.stroke();

    if (style.isHelper) {
      drawStar(sctx, qSize / 2, qSize / 2, bs * 0.28, bs * 0.11, 4);
      sctx.fillStyle = '#ffffff';
      sctx.fill();
      sctx.lineWidth = 1;
      sctx.strokeStyle = OUTLINE;
      sctx.stroke();
    } else if (style.isBomb) {
      if (assets && assets.fx_spark_bomb) {
        const ms = qSize * 1.1;
        sctx.drawImage(assets.fx_spark_bomb, (qSize - ms) / 2, (qSize - ms) / 2, ms, ms);
      } else {
        drawStar(sctx, qSize / 2, qSize / 2, bs * 0.32, bs * 0.14, 5);
        sctx.fillStyle = '#fffbe0';
        sctx.fill();
        sctx.lineWidth = 1.1;
        sctx.strokeStyle = OUTLINE;
        sctx.stroke();
      }
    }

    if (blockSpriteCache.size > 140) blockSpriteCache.clear();
    blockSpriteCache.set(key, sp);
    return sp;
  }

  function drawBlock(ctx, x, y, size, style, opts) {
    if (!size || size < 3) return;
    const o = opts || {};
    const sp = getCachedBlockSprite(size, style, o.rainbowFill || null, o.assets || null);
    if (sp) {
      if (o.squish && o.squish > 0) {
        const sq = Math.sin(o.squish * Math.PI) * 0.14;
        const sw = size * (1 + sq);
        const sh = size * (1 - sq);
        ctx.drawImage(sp, x + (size - sw) * 0.5, y + (size - sh), sw, sh);
      } else {
        ctx.drawImage(sp, x, y, size, size);
      }
      return;
    }
    const pad = Math.max(0.8, size * 0.045);
    const bs = Math.max(1, size - pad * 2);
    roundRectPath(ctx, x + pad, y + pad, bs, bs, Math.max(1.5, bs * 0.22));
    ctx.fillStyle = o.rainbowFill || style.fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  // Helper: Draw a unified smooth jelly/slime silhouette with crisp outer outline and ZERO inner overlapping circle lines
  function drawSmoothSlimeSilhouette(ctx, cx, cy, rx, ry, drips, fillCol, outlineCol, lineW) {
    // 1. Stroke outer silhouette first (thick) on all lobes, then fill all lobes on top so inner overlaps disappear completely!
    ctx.save();
    ctx.lineWidth = (lineW || 2.4) * 2;
    ctx.strokeStyle = outlineCol || OUTLINE;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < drips.length; i++) {
      const d = drips[i];
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.rx, d.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 2. Fill main body + drips seamlessly on top of the inner stroke edges
    ctx.fillStyle = fillCol || '#6ce058';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < drips.length; i++) {
      const d = drips[i];
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.rx, d.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGhostCell(ctx, x, y, size, style, timeSec) {
    if (!size || size < 3) return;
    const pad = Math.max(1, size * 0.06);
    const bx = x + pad;
    const by = y + pad;
    const bs = Math.max(1, size - pad * 2);
    const r = Math.max(1.5, bs * 0.22);
    const pulse = 0.76 + Math.sin(timeSec * 5.2) * 0.16;

    ctx.save();
    roundRectPath(ctx, bx, by, bs, bs, r);
    ctx.fillStyle = style.glow || 'rgba(255, 224, 110, 0.35)';
    ctx.globalAlpha = 0.34 * pulse;
    ctx.fill();

    // Soft outer glow stroke (zero shadowBlur cost!)
    ctx.globalAlpha = 0.38 * pulse;
    ctx.lineWidth = Math.max(3.2, size * 0.18);
    ctx.strokeStyle = style.fill || '#ffd94a';
    ctx.stroke();

    // Crisp inner highlight rim
    ctx.globalAlpha = 0.95 * pulse;
    ctx.lineWidth = Math.max(1.8, size * 0.095);
    ctx.strokeStyle = style.highlight || '#fff7cf';
    ctx.stroke();
    ctx.restore();
  }

  function getCachedBoardFrame(fw, fh, frameW, gridW, gridH, cell, arenaId) {
    if (typeof document === 'undefined') return null;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const pad = 8;
    const arena = arenaId || 'windmill_meadow';
    const key = `${fw}_${fh}_${frameW}_${cell}_${dpr}_${arena}`;
    let cached = boardFrameCache.get(key);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = Math.round((fw + pad * 2) * dpr);
    c.height = Math.round((fh + pad * 2) * dpr);
    const fctx = c.getContext('2d');
    if (!fctx) return null;
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const fx = pad;
    const fy = pad;
    const gx = fx + frameW;
    const gy = fy + frameW;

    fctx.save();
    fctx.fillStyle = 'rgba(42, 22, 10, 0.32)';
    roundRectPath(fctx, fx + 1, fy + 5, fw, fh, 14);
    fctx.fill();

    // Arena-themed wooden frame timber palette (cached offscreen once, 0 per-frame cost!)
    const grad = fctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
    if (arena === 'arctic_pairs') {
      grad.addColorStop(0, '#c6e8ff');
      grad.addColorStop(0.45, '#7cb2d9');
      grad.addColorStop(1, '#4f7ea6');
    } else if (arena === 'mushroom_forest') {
      grad.addColorStop(0, '#b97748');
      grad.addColorStop(0.5, '#8c522c');
      grad.addColorStop(1, '#61341a');
    } else {
      grad.addColorStop(0, '#d8924d');
      grad.addColorStop(0.5, '#b66c31');
      grad.addColorStop(1, '#8c4c1f');
    }
    roundRectPath(fctx, fx, fy, fw, fh, 13);
    fctx.fillStyle = grad;
    fctx.fill();

    roundRectPath(fctx, fx + 2, fy + 2, fw - 4, fh - 4, 11);
    fctx.lineWidth = 2;
    fctx.strokeStyle = arena === 'arctic_pairs'
      ? 'rgba(240, 252, 255, 0.72)'
      : (arena === 'mushroom_forest' ? 'rgba(182, 240, 146, 0.45)' : 'rgba(255, 229, 179, 0.55)');
    fctx.stroke();

    roundRectPath(fctx, fx, fy, fw, fh, 13);
    fctx.lineWidth = 2.6;
    fctx.strokeStyle = OUTLINE;
    fctx.stroke();

    const inset = frameW * 0.5;
    const rivets = [
      [fx + inset, fy + inset],
      [fx + fw - inset, fy + inset],
      [fx + inset, fy + fh - inset],
      [fx + fw - inset, fy + fh - inset],
    ];
    for (let i = 0; i < rivets.length; i++) {
      const rx = rivets[i][0];
      const ry = rivets[i][1];
      if (arena === 'arctic_pairs') {
        // Frosted ice crystal corner stud + icy highlight
        drawStar(fctx, rx, ry, Math.max(4.0, frameW * 0.42), Math.max(1.8, frameW * 0.19), 6);
        fctx.fillStyle = '#e8fbff';
        fctx.fill();
        fctx.lineWidth = 1.1;
        fctx.strokeStyle = '#2d5e82';
        fctx.stroke();
      } else if (arena === 'mushroom_forest') {
        // Cosy miniature spotted red mushroom cap corner stud
        const mr = Math.max(3.6, frameW * 0.36);
        fctx.beginPath();
        fctx.arc(rx, ry, mr, Math.PI, 0);
        fctx.closePath();
        fctx.fillStyle = '#eb5a46';
        fctx.fill();
        fctx.lineWidth = 1.2;
        fctx.strokeStyle = OUTLINE;
        fctx.stroke();
        fctx.fillStyle = '#fff5dc';
        fctx.beginPath();
        fctx.arc(rx - mr * 0.3, ry - mr * 0.35, 1.1, 0, Math.PI * 2);
        fctx.arc(rx + mr * 0.28, ry - mr * 0.25, 1.0, 0, Math.PI * 2);
        fctx.fill();
      } else {
        // Windmill Meadow: golden sunflower / windmill gear corner rivet
        drawStar(fctx, rx, ry, Math.max(3.8, frameW * 0.38), Math.max(2.1, frameW * 0.22), 8);
        fctx.fillStyle = '#ffd94a';
        fctx.fill();
        fctx.lineWidth = 1.1;
        fctx.strokeStyle = OUTLINE;
        fctx.stroke();
        fctx.beginPath();
        fctx.arc(rx, ry, Math.max(1.4, frameW * 0.14), 0, Math.PI * 2);
        fctx.fillStyle = '#8b4d24';
        fctx.fill();
      }
    }

    // Subtle offscreen-baked rail accents per Arena
    if (arena === 'arctic_pairs') {
      // Frosted snow cap accent along top wooden rail
      fctx.fillStyle = 'rgba(240, 252, 255, 0.84)';
      for (let sx = fx + 18; sx < fx + fw - 18; sx += 22) {
        fctx.beginPath();
        fctx.arc(sx, fy + 2.5, 4.2, 0, Math.PI);
        fctx.fill();
      }
    } else if (arena === 'mushroom_forest') {
      // Glowing forest moss dots along left & right rails
      fctx.fillStyle = '#9be870';
      for (let my = fy + 24; my < fy + fh - 20; my += 36) {
        fctx.beginPath();
        fctx.arc(fx + inset, my, 2.0, 0, Math.PI * 2);
        fctx.arc(fx + fw - inset, my + 12, 2.0, 0, Math.PI * 2);
        fctx.fill();
      }
    } else {
      // Warm golden meadow stud ticks along side rails
      fctx.fillStyle = 'rgba(255, 232, 130, 0.72)';
      for (let wy = fy + 28; wy < fy + fh - 24; wy += 40) {
        fctx.beginPath();
        fctx.arc(fx + inset, wy, 1.6, 0, Math.PI * 2);
        fctx.arc(fx + fw - inset, wy, 1.6, 0, Math.PI * 2);
        fctx.fill();
      }
    }

    roundRectPath(fctx, gx, gy, gridW, gridH, 5);
    const bgGrad = fctx.createLinearGradient(gx, gy, gx, gy + gridH);
    bgGrad.addColorStop(0, '#2a2138');
    bgGrad.addColorStop(1, '#1d1629');
    fctx.fillStyle = bgGrad;
    fctx.fill();

    fctx.strokeStyle = 'rgba(255, 240, 210, 0.08)';
    fctx.lineWidth = 1;
    fctx.beginPath();
    for (let col = 1; col < C.COLS; col++) {
      const lx = gx + col * cell + 0.5;
      fctx.moveTo(lx, gy);
      fctx.lineTo(lx, gy + gridH);
    }
    for (let row = 1; row < C.VISIBLE_ROWS; row++) {
      const ly = gy + row * cell + 0.5;
      fctx.moveTo(gx, ly);
      fctx.lineTo(gx + gridW, ly);
    }
    fctx.stroke();
    fctx.restore();

    if (boardFrameCache.size > 6) boardFrameCache.clear();
    cached = { canvas: c, pad, w: fw + pad * 2, h: fh + pad * 2 };
    boardFrameCache.set(key, cached);
    return cached;
  }

  function drawWoodenFrameDynamic(ctx, fx, fy, fw, fh, frameW, dangerLevel, timeSec) {
    if (dangerLevel === 'red' || dangerLevel === 'amber') {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * (dangerLevel === 'red' ? 7 : 4));
      roundRectPath(ctx, fx, fy, fw, fh, 13);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = dangerLevel === 'red'
        ? `rgba(255, 82, 82, ${0.45 + 0.45 * pulse})`
        : `rgba(255, 191, 64, ${0.35 + 0.35 * pulse})`;
      ctx.stroke();
    }

    const inset = frameW * 0.5;
    const gemPulse = dangerLevel === 'red'
      ? 0.55 + 0.45 * Math.sin(timeSec * 8.5)
      : dangerLevel === 'amber'
        ? 0.55 + 0.45 * Math.sin(timeSec * 4.8)
        : 0.72 + 0.28 * Math.sin(timeSec * 2.2);
    const gemFill = dangerLevel === 'red' ? '#ff4d63' : (dangerLevel === 'amber' ? '#ffb72b' : '#ffe26a');
    const gemHalo = dangerLevel === 'red'
      ? `rgba(255, 70, 92, ${0.28 + 0.2 * gemPulse})`
      : dangerLevel === 'amber'
        ? `rgba(255, 184, 42, ${0.24 + 0.18 * gemPulse})`
        : `rgba(255, 224, 102, ${0.2 + 0.14 * gemPulse})`;
    const gemPositions = [
      [fx + inset, fy + fh * 0.28],
      [fx + fw - inset, fy + fh * 0.28],
      [fx + inset, fy + fh * 0.68],
      [fx + fw - inset, fy + fh * 0.68],
    ];
    const gemR = Math.max(3.0, frameW * 0.34);
    for (let i = 0; i < gemPositions.length; i++) {
      const [gx0, gy0] = gemPositions[i];
      ctx.beginPath();
      ctx.arc(gx0, gy0, gemR * 1.9, 0, Math.PI * 2);
      ctx.fillStyle = gemHalo;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx0, gy0, gemR, 0, Math.PI * 2);
      ctx.fillStyle = gemFill;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx0 - gemR * 0.28, gy0 - gemR * 0.28, gemR * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
    }
  }

  function renderMeadowBackdrop(canvas, timeSec, reducedMotion, sunsetFever, arenaId, forceRedraw) {
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    const arena = arenaId || 'windmill_meadow';
    const qCfg = getQualityConfig();
    const isStatic = reducedMotion || currentQuality === 'low';
    const staticKey = `${w}x${h}_${arena}_${sunsetFever ? 1 : 0}_${currentQuality}`;

    if (isStatic && !forceRedraw && backdropStaticKey === staticKey) return;
    if (!isStatic && !forceRedraw && qCfg.bgStep > 1 && (renderFrameCounter % qCfg.bgStep) !== 0 && backdropStaticKey === staticKey) {
      return;
    }
    backdropStaticKey = staticKey;

    ctx.clearRect(0, 0, w, h);
    const t = isStatic ? 0 : timeSec;

    if (sunsetFever) {
      const sunGrad = ctx.createLinearGradient(0, 0, 0, h * 0.78);
      sunGrad.addColorStop(0, 'rgba(255, 118, 66, 0.42)');
      sunGrad.addColorStop(0.5, 'rgba(255, 178, 72, 0.30)');
      sunGrad.addColorStop(1, 'rgba(255, 210, 110, 0.08)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);
    }

    const isDesktop = w >= 900;

    if (arena === 'arctic_pairs') {
      const flakes = currentQuality === 'low' ? 8 : (currentQuality === 'medium' ? (isDesktop ? 20 : 12) : (isDesktop ? 28 : 16));
      for (let i = 0; i < flakes; i++) {
        const seed = i * 2.13 + 0.7;
        const speedY = 16 + (i % 5) * 6;
        const sx = ((seed * 113.7 + Math.sin(t * 0.8 + seed) * 26 + t * 5) % (w + 20) + (w + 20)) % (w + 20) - 10;
        const sy = ((seed * 97.1 + t * speedY) % (h + 20)) - 10;
        const r = 2.0 + (i % 3) * 1.3;
        const a = 0.48 + 0.38 * (0.5 + 0.5 * Math.sin(t * 2.2 + seed));
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = '#b8ecff';
        ctx.beginPath();
        ctx.arc(sx, sy, r * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (arena === 'mushroom_forest') {
      const flies = currentQuality === 'low' ? 6 : (currentQuality === 'medium' ? (isDesktop ? 16 : 10) : (isDesktop ? 22 : 13));
      for (let i = 0; i < flies; i++) {
        const seed = i * 1.91 + 0.4;
        const sx = ((seed * 149.3 + Math.sin(t * 0.65 + seed * 2) * 34 + t * 4) % (w + 24) + (w + 24)) % (w + 24) - 12;
        const sy = ((seed * 107.7 + Math.cos(t * 0.55 + seed) * 28) % (h * 0.88)) + h * 0.06;
        const glow = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * 2.8 + seed * 3.7));
        const r = 2.2 + (i % 3) * 1.1;
        ctx.globalAlpha = glow * 0.25;
        ctx.fillStyle = i % 3 === 0 ? '#78ff6e' : '#ffd94a';
        ctx.beginPath();
        ctx.arc(sx, sy, r * 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = glow * 0.85;
        ctx.fillStyle = i % 3 === 0 ? '#b8ff9e' : '#ffe878';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }

    const wx = isDesktop ? w * 0.26 : w * 0.12;
    const wy = isDesktop ? h * 0.17 : h * 0.20;
    const bladeLen = isDesktop ? 56 : 36;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(t * 0.38);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.strokeStyle = 'rgba(122, 68, 30, 0.55)';
      ctx.lineWidth = isDesktop ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -bladeLen);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 248, 224, 0.58)';
      ctx.strokeStyle = 'rgba(116, 66, 30, 0.45)';
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, 2, -bladeLen + 2, isDesktop ? 13 : 9, bladeLen * 0.72, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, isDesktop ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe082';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(76, 43, 26, 0.65)';
    ctx.stroke();
    ctx.restore();

    const count = currentQuality === 'low' ? 5 : (currentQuality === 'medium' ? (isDesktop ? 12 : 7) : (isDesktop ? 16 : 9));
    for (let i = 0; i < count; i++) {
      const seed = i * 1.73 + 0.5;
      const sx = ((seed * 137.5 + t * (8 + (i % 4) * 3)) % (w + 24)) - 12;
      const sy = ((seed * 89.3 + Math.sin(t * 0.9 + seed) * 14) % (h * 0.85)) + h * 0.06;
      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + seed * 3.1));
      const r = 2.6 + (i % 3) * 1.2;
      ctx.globalAlpha = twinkle * 0.7;
      drawStar(ctx, sx, sy, r * 1.4, r * 0.48, 4);
      ctx.fillStyle = i % 2 === 0 ? '#fff9cc' : '#ffe37a';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function renderMainBoard(canvas, player, assets, timeSec, opts) {
    const info = prepCanvas(canvas);
    if (!info || !player || !player.board) return;
    const { ctx, w, h } = info;
    const board = player.board;
    const shakeOn = !opts || opts.screenShake !== false;
    ctx.clearRect(0, 0, w, h);

    const frameW = Math.max(7, Math.min(11, Math.round(Math.min(w, h) * 0.034)));
    const warnBarSpace = 13; // Dedicated glowing vertical warning bar beside the wooden board
    const availW = w - frameW * 2 - warnBarSpace - 4;
    const availH = h - frameW * 2 - 8;
    const cell = Math.floor(Math.min(availW / C.COLS, availH / C.VISIBLE_ROWS));
    const gridW = cell * C.COLS;
    const gridH = cell * C.VISIBLE_ROWS;
    const thumpOffset = (shakeOn && board.thumpTimer > 0)
      ? Math.sin((board.thumpTimer / C.BOARD_THUMP_SEC) * Math.PI) * 4.4
      : 0;
    let joltX = 0;
    let joltY = 0;
    if (shakeOn && board.joltTimer > 0) {
      const jt = board.joltTimer / (board.joltMax || 0.34);
      joltX = Math.sin(jt * Math.PI * 6) * 5.2 * jt;
      joltY = Math.cos(jt * Math.PI * 5) * 3.2 * jt;
    }
    const gx = Math.round((w - gridW + warnBarSpace) / 2 + joltX);
    const gy = Math.round((h - gridH) / 2 + thumpOffset + joltY);
    const fx = gx - frameW;
    const fy = gy - frameW;
    const fw = gridW + frameW * 2;
    const fh = gridH + frameW * 2;

    // 4-line STARLIGHT! subtle zoom punch
    ctx.save();
    if (board.zoomPunchTimer > 0) {
      const zp = board.zoomPunchTimer / (board.zoomPunchMax || 0.28);
      const zScale = 1 + Math.sin(zp * Math.PI) * 0.032;
      ctx.translate(gx + gridW / 2, gy + gridH / 2);
      ctx.scale(zScale, zScale);
      ctx.translate(-(gx + gridW / 2), -(gy + gridH / 2));
    }

    const arenaId = (opts && opts.arenaId) || 'windmill_meadow';
    const frameSprite = getCachedBoardFrame(fw, fh, frameW, gridW, gridH, cell, arenaId);
    if (frameSprite) {
      ctx.drawImage(frameSprite.canvas, fx - frameSprite.pad, fy - frameSprite.pad, frameSprite.w, frameSprite.h);
    } else {
      roundRectPath(ctx, fx, fy, fw, fh, 13);
      ctx.fillStyle = '#b66c31';
      ctx.fill();
      roundRectPath(ctx, gx, gy, gridW, gridH, 5);
      ctx.fillStyle = '#231b31';
      ctx.fill();
    }
    drawWoodenFrameDynamic(ctx, fx, fy, fw, fh, frameW, B.getDangerLevel(board), timeSec);

    // Clip to inner storybook board recess
    ctx.save();
    roundRectPath(ctx, gx, gy, gridW, gridH, 5);
    ctx.clip();

    // Apply Mirror Flip visual transform inside grid clip (with dramatic 3D card-flip swoop!)
    const mirrored = board.mirrorFlipTimer > 0;
    const mirrorIntro = (board.mirrorFlipIntroTimer || 0) > 0;
    if (mirrored) {
      let flipScaleX = -1;
      if (mirrorIntro) {
        const ip = 1 - board.mirrorFlipIntroTimer / (board.mirrorFlipIntroMax || 0.62);
        // Smooth cosine 3D card flip: 1 -> 0 -> -1
        flipScaleX = Math.cos(ip * Math.PI);
        if (Math.abs(flipScaleX) < 0.06) flipScaleX = flipScaleX >= 0 ? 0.06 : -0.06;
      }
      ctx.translate(gx + gridW / 2, 0);
      ctx.scale(flipScaleX, 1);
      ctx.translate(-(gx + gridW / 2), 0);
    }

    const squishSet = new Set();
    if (board.squishTimer > 0 && board.squishCells.length) {
      for (let i = 0; i < board.squishCells.length; i++) {
        squishSet.add(`${board.squishCells[i].x},${board.squishCells[i].y}`);
      }
    }
    const squishProgress = board.squishTimer > 0 ? board.squishTimer / C.LAND_SQUISH_SEC : 0;
    const rainbowActive = board.rainbowWaveTimer > 0;

    // Glowing vertical drop streaks on Hard Drop (drawn behind pieces so never obscuring!)
    if (board.dropStreaks && board.dropStreaks.length) {
      for (let i = 0; i < board.dropStreaks.length; i++) {
        const st = board.dropStreaks[i];
        const alpha = Math.max(0, st.timer / st.maxTimer);
        const sx = gx + st.x * cell;
        const syTop = gy + st.yStart * cell;
        const syBot = gy + (st.yEnd + 1) * cell;
        const grad = ctx.createLinearGradient(sx, syTop, sx, syBot);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.65, st.colour || '#ffd94a');
        grad.addColorStop(1, st.highlight || '#ffffff');
        ctx.save();
        ctx.globalAlpha = alpha * 0.56;
        ctx.fillStyle = grad;
        ctx.fillRect(sx + cell * 0.12, syTop, cell * 0.76, Math.max(cell, syBot - syTop));
        ctx.globalAlpha = alpha * 0.34;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx + cell * 0.38, syTop + cell * 0.2, cell * 0.24, Math.max(cell * 0.6, syBot - syTop - cell * 0.2));
        ctx.restore();
      }
    }

    // Locked blocks (with live Star Sweep drop, Row Drop Bounce, Row Scrambler wave, Magnet Fix slide & Rising Garbage shove)
    let sweepDropPx = 0;
    if (board.starSweepFx && board.starSweepFx.dropRows > 0 && board.starSweepFx.timer <= board.starSweepFx.maxTimer) {
      const sf = board.starSweepFx;
      const p = 1 - sf.timer / sf.maxTimer; // 0 -> 1
      if (p < 0.55) {
        const u = Math.max(0, (p - 0.18) / 0.37);
        const eased = u < 0 ? 0 : (1 - Math.pow(1 - Math.min(1, u), 2.5));
        sweepDropPx = -(1 - eased) * sf.dropRows * cell;
      }
    }
    let rowBouncePx = 0;
    let rowBounceCutoff = -1;
    if (board.rowDropBounce && board.rowDropBounce.timer > 0) {
      const rb = board.rowDropBounce;
      const p = 1 - rb.timer / rb.maxTimer; // 0 -> 1
      // Slide down smoothly then subtle elastic bounce at landing
      const bounce = p < 0.68
        ? -(1 - Math.pow(p / 0.68, 2)) * rb.rowsDropped * cell
        : Math.sin(((p - 0.68) / 0.32) * Math.PI) * Math.min(4.5, rb.rowsDropped * 2.2);
      rowBouncePx = bounce;
      rowBounceCutoff = rb.cutoffVisRow + rb.rowsDropped;
    }
    let garbageRisePx = 0;
    if (board.garbageRiseTimer > 0 && board.garbageRiseRows > 0) {
      const gp = board.garbageRiseTimer / (board.garbageRiseMax || 0.36);
      garbageRisePx = Math.pow(gp, 1.6) * Math.min(3, board.garbageRiseRows) * cell;
    }
    const scrambleMap = {};
    if (board.rowScrambleFx && board.rowScrambleFx.rows) {
      const rf = board.rowScrambleFx;
      const rp = 1 - rf.timer / rf.maxTimer; // 0 -> 1
      const easeOut = 1 - Math.pow(1 - rp, 2.4);
      for (let i = 0; i < rf.rows.length; i++) {
        const item = rf.rows[i];
        const waveDelay = i * 0.1;
        const localP = Math.max(0, Math.min(1, (rp - waveDelay) / 0.7));
        const slideX = -(1 - easeOut) * item.shift * cell * 1.15;
        const rippleY = Math.sin(localP * Math.PI * 2) * 2.6 * (1 - localP);
        scrambleMap[item.row] = { slideX, rippleY, alpha: 1 - rp, shift: item.shift };
      }
    }
    const magnetMap = {};
    if (board.magnetFixFx && board.magnetFixFx.moves && board.magnetFixFx.moves.length) {
      const mf = board.magnetFixFx;
      const mp = 1 - mf.timer / mf.maxTimer; // 0 -> 1
      const easeMag = 1 - Math.pow(1 - mp, 3);
      for (let i = 0; i < mf.moves.length; i++) {
        const mv = mf.moves[i];
        magnetMap[`${mv.x},${mv.toRow}`] = {
          dy: (mv.fromRow - mv.toRow) * cell * (1 - easeMag),
          dx: Math.sin(mp * Math.PI * 2 + mv.x) * 3.5 * (1 - mp),
          mp,
        };
      }
    }

    const impulseMap = {};
    if (board.blockImpulses && board.blockImpulses.length) {
      for (let i = 0; i < board.blockImpulses.length; i++) {
        const imp = board.blockImpulses[i];
        if (imp.delay > 0 || imp.timer <= 0) continue;
        impulseMap[`${imp.x},${imp.vy}`] = imp;
      }
    }

    for (let vy = 0; vy < C.VISIBLE_ROWS; vy++) {
      const gyIdx = vy + C.BUFFER_ROWS;
      const row = board.grid[gyIdx];
      const sc = scrambleMap[vy];
      const dropY = (rowBounceCutoff >= 0 && vy <= rowBounceCutoff) ? rowBouncePx : 0;
      // Bug 7: Detect garbage rows so the open gap hole is unmistakably empty/recessed at a glance
      let garbageCount = 0;
      for (let k = 0; k < C.COLS; k++) {
        if (row[k] === 9) garbageCount++;
      }
      const isGarbageRow = garbageCount >= 4;
      for (let x = 0; x < C.COLS; x++) {
        const code = row[x];
        if (!code) {
          if (isGarbageRow) {
            const hx = gx + x * cell + (sc ? sc.slideX : 0);
            const hy = gy + vy * cell + sweepDropPx + dropY + garbageRisePx + (sc ? sc.rippleY : 0);
            ctx.fillStyle = 'rgba(9, 6, 16, 0.84)';
            roundRectPath(ctx, hx + 1.5, hy + 1.5, cell - 3, cell - 3, 4);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 232, 160, 0.48)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([3, 2.5]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          // v3.2 Slime Puddle: bouncy translucent turquoise jelly bumper blocking empty cell for 2 drops (Kid: 1)!
          const slimeDrops = (board.slimeGrid && board.slimeGrid[gyIdx]) ? board.slimeGrid[gyIdx][x] : 0;
          if (slimeDrops > 0) {
            const sx = gx + x * cell + (sc ? sc.slideX : 0);
            const sy = gy + vy * cell + sweepDropPx + dropY + garbageRisePx + (sc ? sc.rippleY : 0);
            const jiggle = Math.sin(timeSec * 7 + x * 1.3 + vy * 0.9) * 1.2;
            ctx.save();
            ctx.fillStyle = 'rgba(77, 230, 200, 0.78)';
            ctx.strokeStyle = OUTLINE;
            ctx.lineWidth = 1.8;
            roundRectPath(ctx, sx + 1.5, sy + 2 + jiggle * 0.4, cell - 3, cell - 3.5 - jiggle * 0.3, Math.max(5, cell * 0.34));
            ctx.fill();
            ctx.stroke();
            // Glossy inner highlight
            ctx.fillStyle = 'rgba(235, 255, 250, 0.82)';
            ctx.beginPath();
            ctx.ellipse(sx + cell * 0.34, sy + cell * 0.28 + jiggle * 0.25, cell * 0.16, cell * 0.09, -0.3, 0, Math.PI * 2);
            ctx.fill();
            // Crisp drop-countdown badge ("2" or "1")
            if (cell >= 12) {
              ctx.font = `900 ${Math.max(9, Math.round(cell * 0.48))}px "Nunito", sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.lineWidth = 2.4;
              ctx.strokeStyle = OUTLINE;
              ctx.strokeText(String(slimeDrops), sx + cell * 0.52, sy + cell * 0.56);
              ctx.fillStyle = '#fffbe0';
              ctx.fillText(String(slimeDrops), sx + cell * 0.52, sy + cell * 0.56);
            }
            ctx.restore();
          }
          continue;
        }
        const style = C.CODE_TO_STYLE[code] || C.GARBAGE_STYLE;
        const isPainted = !!(board.paintGrid && board.paintGrid[gyIdx] && board.paintGrid[gyIdx][x]);
        const rainbowFill = (rainbowActive || isPainted)
          ? RAINBOW_PALETTE[(x + vy + Math.floor(timeSec * (isPainted ? 7 : 8))) % RAINBOW_PALETTE.length]
          : null;
        const mag = magnetMap[`${x},${vy}`];
        const bx = gx + x * cell + (sc ? sc.slideX : 0) + (mag ? mag.dx : 0);
        const by = gy + vy * cell + sweepDropPx + dropY + garbageRisePx + (sc ? sc.rippleY : 0) + (mag ? mag.dy : 0);
        const imp = impulseMap[`${x},${vy}`];
        if (imp) {
          const p = 1 - imp.timer / imp.maxTimer; // 0 -> 1
          let offX = 0, offY = 0, rot = 0, scX = 1, scY = 1, flashA = 0;
          if (imp.mode === 'hop') {
            const arc = Math.sin(p * Math.PI);
            offY = -imp.hopH * cell * arc;
            offX = imp.dx * cell * arc;
            rot = imp.rot * arc;
            if (p > 0.78) {
              const sq = Math.sin(((p - 0.78) / 0.22) * Math.PI);
              scX = 1 + sq * 0.14;
              scY = 1 - sq * 0.12;
            }
            flashA = p < 0.36 ? (1 - p / 0.36) * 0.74 : 0;
          } else if (imp.mode === 'jolt') {
            const arc = Math.sin(Math.min(1, p * 1.15) * Math.PI);
            offY = -imp.hopH * cell * arc;
            offX = Math.sin(p * Math.PI * 10) * 3.8 * (1 - p);
            rot = imp.rot * Math.sin(p * Math.PI * 4) * (1 - p);
            flashA = p < 0.45 ? (1 - p / 0.45) * 0.82 : 0;
          } else if (imp.mode === 'squash') {
            const sq = p < 0.45 ? Math.sin((p / 0.45) * Math.PI * 0.5) : Math.cos(((p - 0.45) / 0.55) * Math.PI * 0.5);
            const bounce = p > 0.65 ? Math.sin(((p - 0.65) / 0.35) * Math.PI) * 0.12 : 0;
            scX = 1 + (imp.scaleX - 1) * sq - bounce;
            scY = 1 - (1 - imp.scaleY) * sq + bounce;
            offY = imp.dy * cell * sq;
            flashA = p < 0.28 ? (1 - p / 0.28) * 0.5 : 0;
          } else if (imp.mode === 'wobble') {
            const env = 1 - p;
            const osc = Math.sin(p * Math.PI * 3);
            offX = imp.dx * cell * env * (0.65 + 0.35 * osc);
            offY = imp.dy * cell * env - Math.sin(p * Math.PI) * cell * 0.24;
            rot = imp.rot * osc * env;
            flashA = p < 0.3 ? (1 - p / 0.3) * 0.55 : 0;
          } else if (imp.mode === 'ripple') {
            const wave = Math.sin(p * Math.PI);
            offY = -imp.hopH * cell * wave;
            scX = 1 + wave * 0.16;
            scY = 1 + wave * 0.16;
            flashA = wave * 0.72;
          }
          ctx.save();
          ctx.translate(bx + cell / 2 + offX, by + cell / 2 + offY);
          if (rot) ctx.rotate(rot);
          if (scX !== 1 || scY !== 1) ctx.scale(scX, scY);
          drawBlock(ctx, -cell / 2, -cell / 2, cell, style, {
            squish: squishSet.has(`${x},${gyIdx}`) ? squishProgress : 0,
            rainbowFill,
            assets,
          });
          if (flashA > 0.02) {
            ctx.globalAlpha = flashA;
            roundRectPath(ctx, -cell / 2 + 1, -cell / 2 + 1, cell - 2, cell - 2, 4);
            ctx.fillStyle = imp.flashCol || '#ffe45c';
            ctx.fill();
          }
          ctx.restore();
        } else {
          drawBlock(ctx, bx, by, cell, style, {
            squish: squishSet.has(`${x},${gyIdx}`) ? squishProgress : 0,
            rainbowFill,
            assets,
          });
        }
        // Glowing Magic Paintbrush shimmer rim + tiny sparkle on painted blocks
        if (isPainted) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.6;
          roundRectPath(ctx, bx + 1.5, by + 1.5, cell - 3, cell - 3, 4);
          ctx.stroke();
          drawStar(ctx, bx + cell * 0.72, by + cell * 0.28, 3.2, 1.3, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.restore();
        }
        // Highlight freshly shoved-up garbage rows with Dragon / Thunder / Slime rim
        if (board.garbageRiseTimer > 0 && vy >= C.VISIBLE_ROWS - board.garbageRiseRows) {
          const ga = Math.min(0.85, (board.garbageRiseTimer / (board.garbageRiseMax || 0.36)) * 1.1);
          const rimCol = (board.garbageRiseStyle === 'dragon' || board.garbageRiseStyle === 'meteor') ? '#ff8a47'
            : (board.garbageRiseStyle === 'thunder' ? '#ffe45c'
              : (board.garbageRiseStyle === 'slime' ? '#4de6c8' : '#fff5c8'));
          ctx.save();
          ctx.globalAlpha = ga;
          ctx.strokeStyle = rimCol;
          ctx.lineWidth = 2.2;
          roundRectPath(ctx, bx + 1, by + 1, cell - 2, cell - 2, 4);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Detached Flying Physical Blocks (Star Sweep bowling pins, Spark Bomb crater tumble, Paint Chain-Pop!)
    if (board.flyingBlocks && board.flyingBlocks.length) {
      const lowQ = currentQuality === 'low';
      for (let i = 0; i < board.flyingBlocks.length; i++) {
        const fb = board.flyingBlocks[i];
        if (fb.delay > 0 || fb.timer <= 0) continue;
        const p = 1 - fb.timer / fb.maxTimer; // 0 -> 1
        const cx0 = gx + (fb.x + 0.5) * cell;
        const cy0 = gy + (fb.y + 0.5) * cell;
        const sc = Math.max(0.22, 1 - p * 0.42);
        const alpha = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
        const style = C.CODE_TO_STYLE[fb.code] || C.GARBAGE_STYLE;
        ctx.save();
        ctx.globalAlpha = alpha;
        // Smoke puff behind tumbling crater blocks
        if (fb.smoke && !lowQ) {
          ctx.fillStyle = 'rgba(235, 224, 212, 0.72)';
          ctx.beginPath();
          ctx.arc(cx0 - fb.vx * 1.4, cy0 - fb.vy * 0.5, cell * (0.34 + p * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.translate(cx0, cy0);
        ctx.rotate(fb.rot);
        ctx.scale(sc, sc);
        drawBlock(ctx, -cell / 2, -cell / 2, cell, style, { assets });
        if (fb.flashCol && p < 0.38) {
          ctx.globalAlpha = alpha * (1 - p / 0.38) * 0.65;
          roundRectPath(ctx, -cell / 2 + 1, -cell / 2 + 1, cell - 2, cell - 2, 4);
          ctx.fillStyle = fb.flashCol;
          ctx.fill();
        }
        ctx.restore();
        if ((fb.starTrail || fb.confetti) && !lowQ && p > 0.15) {
          ctx.save();
          ctx.globalAlpha = alpha * 0.85;
          drawStar(ctx, cx0 - fb.vx * 1.2, cy0 - 3, 5.2 * (1 - p * 0.35), 2.1, 4);
          ctx.fillStyle = fb.confetti ? RAINBOW_PALETTE[i % RAINBOW_PALETTE.length] : '#ffe45c';
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Brief warm glow on newly locked cells so player clearly sees where piece settled
    if (board.lockGlowTimer > 0 && board.lockGlowCells && board.lockGlowCells.length) {
      const ga = Math.max(0, board.lockGlowTimer / 0.22);
      ctx.save();
      ctx.globalAlpha = ga * 0.65;
      for (let i = 0; i < board.lockGlowCells.length; i++) {
        const lc = board.lockGlowCells[i];
        const vy = lc.y - C.BUFFER_ROWS;
        if (vy < 0 || vy >= C.VISIBLE_ROWS) continue;
        roundRectPath(ctx, gx + lc.x * cell + 1, gy + vy * cell + 1, cell - 2, cell - 2, 5);
        ctx.fillStyle = '#fffbe0';
        ctx.fill();
      }
      ctx.restore();
    }

    // Hard Drop dust puffs kicking up at landing cells
    if (board.hardDropDust && board.hardDropDust.length) {
      for (let i = 0; i < board.hardDropDust.length; i++) {
        const d = board.hardDropDust[i];
        const t = 1 - d.timer / d.maxTimer;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.88);
        ctx.beginPath();
        ctx.arc(gx + d.x * cell, gy + d.y * cell, Math.max(2.0, cell * 0.28 * (1 - t * 0.45)), 0, Math.PI * 2);
        ctx.fillStyle = d.colour || '#fff9e6';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(76, 43, 26, 0.45)';
        ctx.stroke();
        ctx.restore();
      }
    }

    // Armed Starlight Spark Bombs flashing 3... 2... 1... right on the board before 3x3 blast!
    if (board.activeBombs && board.activeBombs.length) {
      for (let i = 0; i < board.activeBombs.length; i++) {
        const bm = board.activeBombs[i];
        const vy = bm.y - C.BUFFER_ROWS;
        if (vy < 0 || vy >= C.VISIBLE_ROWS) continue;
        const bx = gx + (bm.x + 0.5) * cell;
        const by = gy + (vy + 0.5) * cell;
        const prog = 1 - bm.timer / bm.maxTimer;
        const stepNum = prog < 0.33 ? '3' : (prog < 0.66 ? '2' : '1');
        const pulse = 1 + Math.sin(prog * Math.PI * 9) * 0.14;
        ctx.save();
        // Glowing 3x3 blast preview ring
        ctx.strokeStyle = 'rgba(255, 210, 74, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        roundRectPath(ctx, gx + (bm.x - 1) * cell + 2, gy + (vy - 1) * cell + 2, cell * 3 - 4, cell * 3 - 4, 8);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.translate(bx, by);
        ctx.scale(pulse, pulse);
        if (assets && assets.fx_spark_bomb) {
          const bs = cell * 1.9;
          ctx.drawImage(assets.fx_spark_bomb, -bs / 2, -bs / 2, bs, bs);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, cell * 0.6, 0, Math.PI * 2);
          ctx.fillStyle = '#ffd24a';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        }
        // Bold flashing countdown number
        ctx.font = `900 ${Math.max(14, Math.round(cell * 0.85))}px "Trebuchet MS", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = OUTLINE;
        ctx.strokeText(stepNum, 0, -cell * 0.72);
        ctx.fillStyle = '#fffbe0';
        ctx.fillText(stepNum, 0, -cell * 0.72);
        ctx.restore();
      }
    }

    // Exact-shape glowing landing shadow
    if (board.active) {
      const def = C.PIECES[board.active.type];
      const ghost = B.computeGhostPiece(board);
      for (let i = 0; i < ghost.cells.length; i++) {
        const vy = ghost.cells[i].y - C.BUFFER_ROWS;
        if (vy >= 0 && vy < C.VISIBLE_ROWS) {
          drawGhostCell(ctx, gx + ghost.cells[i].x * cell, gy + vy * cell, cell, def, timeSec);
        }
      }

      // Active falling piece (with smooth slide tween, readable move lean & springy rotate overshoot/pop!)
      const activeCells = B.getActiveCells(board.active);
      const slideX = (board.moveOffsetX || 0) * cell * 0.72;
      let avgAx = 0, avgAy = 0, aCount = 0;
      for (let i = 0; i < activeCells.length; i++) {
        const vy = activeCells[i].y - C.BUFFER_ROWS;
        if (vy >= 0 && vy < C.VISIBLE_ROWS) {
          avgAx += gx + (activeCells[i].x + 0.5) * cell + slideX;
          avgAy += gy + (vy + 0.5) * cell;
          aCount++;
        }
      }
      const leanAngle = (board.moveLean || 0) * 0.095;
      const rs = board.rotSpring || 0;
      const springAngle = rs > 0 ? Math.sin(rs * Math.PI * 2.2) * rs * 0.28 * (board.rotSpringDir || 1) : 0;
      const lockShakeT = board.rotateLockShakeTimer || 0;
      const lockShakeAngle = lockShakeT > 0 ? Math.sin(lockShakeT * 52) * 0.14 * (lockShakeT / 0.34) : 0;
      const totalAngle = leanAngle + springAngle + lockShakeAngle;
      const rp = board.rotPop || 0;
      const rotScale = rp > 0 ? (1 + Math.sin(rp * Math.PI) * 0.075) : 1;

      ctx.save();
      if (aCount > 0 && (Math.abs(totalAngle) > 0.002 || Math.abs(rotScale - 1) > 0.002)) {
        const cx0 = avgAx / aCount;
        const cy0 = avgAy / aCount;
        ctx.translate(cx0, cy0);
        if (Math.abs(totalAngle) > 0.002) ctx.rotate(totalAngle);
        if (Math.abs(rotScale - 1) > 0.002) ctx.scale(rotScale, 2 - rotScale);
        ctx.translate(-cx0, -cy0);
      }
      for (let i = 0; i < activeCells.length; i++) {
        const vy = activeCells[i].y - C.BUFFER_ROWS;
        if (vy >= 0 && vy < C.VISIBLE_ROWS) {
          const rainbowFill = rainbowActive
            ? RAINBOW_PALETTE[(activeCells[i].x + vy + Math.floor(timeSec * 10)) % RAINBOW_PALETTE.length]
            : null;
          drawBlock(ctx, gx + activeCells[i].x * cell + slideX, gy + vy * cell, cell, def, { rainbowFill, assets });
        }
      }
      ctx.restore();

      // v3.4 Giggle Twist Rotation Lock: Crisp storybook padlock badge directly on the locked falling piece!
      if (board.active.rotationLocked && aCount > 0) {
        const cx0 = avgAx / aCount;
        const cy0 = avgAy / aCount;
        const shakeX = lockShakeT > 0 ? Math.sin(lockShakeT * 56) * cell * 0.16 : 0;
        const lx = cx0 + shakeX;
        const ly = cy0;
        const badgeR = Math.max(9, cell * 0.44);
        ctx.save();
        // Warm pink/gold circular badge behind the padlock (zero shadowBlur)
        ctx.fillStyle = 'rgba(255, 138, 212, 0.94)';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(lx, ly, badgeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Padlock shackle arch
        const sw = badgeR * 0.46;
        ctx.strokeStyle = '#fffbe0';
        ctx.lineWidth = Math.max(2, badgeR * 0.2);
        ctx.beginPath();
        ctx.arc(lx, ly - badgeR * 0.14, sw, Math.PI, 0);
        ctx.stroke();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Golden padlock body
        const bw = badgeR * 1.12;
        const bh = badgeR * 0.78;
        const bx = lx - bw / 2;
        const by = ly - badgeR * 0.06;
        ctx.fillStyle = '#ffd94a';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        roundRectPath(ctx, bx, by, bw, bh, Math.max(2, badgeR * 0.22));
        ctx.fill();
        ctx.stroke();
        // Keyhole dot
        ctx.fillStyle = OUTLINE;
        ctx.beginPath();
        ctx.arc(lx, by + bh * 0.48, Math.max(1.6, badgeR * 0.14), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // v3.4 Mystery Ribbon Surprise Swap: Popping ribbon bow & confetti burst over the swapped falling piece!
      if (board.mysteryRibbonSwapFx && board.mysteryRibbonSwapFx.timer > 0 && aCount > 0) {
        const mf = board.mysteryRibbonSwapFx;
        const mp = 1 - mf.timer / mf.maxTimer;
        const cx0 = avgAx / aCount;
        const cy0 = avgAy / aCount;
        const fade = Math.max(0, 1 - Math.max(0, (mp - 0.62) / 0.38));
        ctx.save();
        ctx.globalAlpha = fade;
        // Expanding ribbon ring
        ctx.strokeStyle = '#ff7096';
        ctx.lineWidth = 3.0 * (1 - mp * 0.5);
        ctx.beginPath();
        ctx.arc(cx0, cy0, cell * (0.65 + mp * 1.65), 0, Math.PI * 2);
        ctx.stroke();
        // Popping red-pink ribbon bow perched above the swapped piece
        if (mp < 0.75) {
          const bowScale = mp < 0.22 ? (0.5 + (mp / 0.22) * 0.72) : (1.22 - ((mp - 0.22) / 0.53) * 0.35);
          const bowY = cy0 - cell * (0.85 + mp * 0.45);
          ctx.save();
          ctx.translate(cx0, bowY);
          ctx.scale(bowScale, bowScale);
          ctx.fillStyle = '#ff3b6b';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.ellipse(-cell * 0.34, 0, cell * 0.36, cell * 0.22, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(cell * 0.34, 0, cell * 0.36, cell * 0.22, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffd94a';
          ctx.beginPath();
          ctx.arc(0, 0, cell * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        // Confetti burst
        for (let i = 0; i < mf.pieces.length; i++) {
          const pc = mf.pieces[i];
          const px = cx0 + pc.vx * cell * mp * 1.15;
          const py = cy0 + pc.vy * cell * mp * 1.15 + mp * mp * cell * 0.9;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(pc.rot + mp * 6.5);
          ctx.fillStyle = pc.colour;
          ctx.fillRect(-pc.size * cell * 0.5, -pc.size * cell * 0.3, pc.size * cell, pc.size * cell * 0.6);
          ctx.restore();
        }
        ctx.restore();
      }

      // v2.8 Giggle Twist: Pink-and-gold sparkle whirlwind with floating musical notes & bouncy "Wheee!" wobble!
      if (board.giggleTwistFx && board.giggleTwistFx.mode === 'active' && aCount > 0) {
        const gf = board.giggleTwistFx;
        const gp = 1 - gf.timer / gf.maxTimer;
        const cx0 = avgAx / aCount;
        const cy0 = avgAy / aCount;
        const fade = Math.max(0, 1 - Math.max(0, (gp - 0.68) / 0.32));
        ctx.save();
        ctx.globalAlpha = fade;
        // Layered pink-and-gold whirlwind rings
        for (let r = 0; r < 2; r++) {
          ctx.strokeStyle = r === 0 ? '#ff8ad4' : '#ffe45c';
          ctx.lineWidth = r === 0 ? 3.0 : 2.0;
          ctx.beginPath();
          ctx.ellipse(
            cx0,
            cy0 - cell * (0.1 + r * 0.28),
            cell * (1.75 - r * 0.35),
            cell * (0.72 - r * 0.14),
            -0.2 + Math.sin(gp * Math.PI * 4) * 0.18,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }
        // Sparkle stars + floating musical notes
        const notes = ['♪', '♫'];
        for (let s = 0; s < 6; s++) {
          const a = gp * Math.PI * 5.2 + (s * Math.PI * 2) / 6;
          const sx = cx0 + Math.cos(a) * cell * 1.65;
          const sy = cy0 - cell * 0.2 + Math.sin(a) * cell * 0.78 - gp * cell * 0.45;
          if (s % 3 === 0) {
            ctx.font = `900 ${Math.max(11, Math.round(cell * 0.68))}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 2.6;
            ctx.strokeStyle = OUTLINE;
            ctx.fillStyle = s === 0 ? '#ff8ad4' : '#ffe45c';
            ctx.strokeText(notes[s % 2], sx, sy);
            ctx.fillText(notes[s % 2], sx, sy);
          } else {
            drawStar(ctx, sx, sy, 6.2, 2.6, 4);
            ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#ff8ad4';
            ctx.fill();
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = OUTLINE;
            ctx.stroke();
          }
        }
        // Cheeky "Wheee!" callout above the spinning piece
        if (gp < 0.78) {
          const wY = cy0 - cell * (1.35 + gp * 0.7);
          ctx.font = `900 ${Math.max(11, Math.round(cell * 0.62))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3;
          ctx.strokeStyle = OUTLINE;
          ctx.fillStyle = '#fff5b8';
          ctx.strokeText('Wheee!', cx0, wY);
          ctx.fillText('Wheee!', cx0, wY);
        }
        ctx.restore();
      }
    }

    // 3. Star Sweep: Big vfx_star_comet.webp sweeps horizontally across bottom 2 rows, flicking blocks like bowling pins!
    if (board.starSweepFx && board.starSweepFx.timer > 0 && board.starSweepFx.timer <= board.starSweepFx.maxTimer) {
      const sf = board.starSweepFx;
      const p = 1 - sf.timer / sf.maxTimer; // 0 -> 1
      const waveX = gx + p * (gridW + cell * 3.2) - cell * 1.6;
      const waveTop = gy + (C.VISIBLE_ROWS - 2) * cell;
      const waveH = cell * 2;
      const fade = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1;
      ctx.save();
      // Luminous golden comet wake
      const wGrad = ctx.createLinearGradient(waveX - cell * 3.4, 0, waveX + cell * 0.8, 0);
      wGrad.addColorStop(0, 'rgba(255, 217, 74, 0)');
      wGrad.addColorStop(0.6, 'rgba(255, 217, 74, 0.78)');
      wGrad.addColorStop(1, 'rgba(255, 255, 224, 0.96)');
      ctx.fillStyle = wGrad;
      ctx.globalAlpha = fade * 0.85;
      ctx.fillRect(Math.max(gx, waveX - cell * 3.4), waveTop - cell * 0.25, cell * 4.2, waveH + cell * 0.5);
      // Big chunky vfx_star_comet.webp (~4.2 blocks!) sweeping L -> R
      const cometImg = assets && assets.vfx_star_comet;
      if (cometImg && p < 0.92) {
        const cs = cell * 4.2;
        const cy0 = waveTop + cell * 0.9 - Math.sin(p * Math.PI) * cell * 0.45;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(waveX, cy0);
        ctx.rotate(-0.18 + Math.sin(p * Math.PI * 3) * 0.08);
        ctx.drawImage(cometImg, -cs * 0.58, -cs * 0.52, cs, cs);
        ctx.restore();
      }
      // Extra golden sparkle stars along wake
      const spCount = currentQuality === 'low' ? 4 : 8;
      ctx.globalAlpha = fade;
      for (let s = 0; s < spCount; s++) {
        const sx = waveX - cell * (0.4 + s * 0.42);
        const sy = waveTop + ((s * 37) % 100) / 100 * waveH;
        if (sx >= gx && sx <= gx + gridW) {
          drawStar(ctx, sx, sy, 6.2 * (1 - s / (spCount + 2)), 2.4, 4);
          ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#fffbe0';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // v2.8 Magnet Fix: Chunky painted horseshoe magnet glides over stack with pulsing blue magnetic waves & golden chime sparkles!
    if (board.magnetFixFx && board.magnetFixFx.timer > 0) {
      const mf = board.magnetFixFx;
      const mp = 1 - mf.timer / mf.maxTimer;
      const alpha = mp > 0.78 ? Math.max(0, 1 - (mp - 0.78) / 0.22) : 1;
      const magX = gx + gridW * (0.22 + 0.56 * Math.sin(mp * Math.PI));
      const magY = gy + (C.VISIBLE_ROWS - 6.8) * cell + Math.sin(mp * Math.PI * 4) * cell * 0.25;
      ctx.save();
      ctx.globalAlpha = alpha;
      // Pulsing blue magnetic wave arcs (layered translucent strokes, zero shadowBlur!)
      for (let a = 0; a < 3; a++) {
        const waveP = (mp * 2.2 + a * 0.33) % 1;
        const arcR = cell * (0.9 + waveP * 2.6);
        ctx.strokeStyle = `rgba(86, 194, 255, ${(1 - waveP) * 0.85})`;
        ctx.lineWidth = 3.2 - waveP * 1.5;
        ctx.beginPath();
        ctx.arc(magX, magY + cell * 0.65, arcR, Math.PI * 0.14, Math.PI * 0.86);
        ctx.stroke();
      }
      // Chunky red-and-silver storybook horseshoe magnet
      ctx.save();
      ctx.translate(magX, magY);
      ctx.rotate(Math.sin(mp * Math.PI * 5) * 0.16);
      const mr = cell * 0.92;
      // Outer red U-arch
      ctx.lineCap = 'butt';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = cell * 0.56;
      ctx.beginPath();
      ctx.arc(0, 0, mr, Math.PI, 0, false);
      ctx.moveTo(-mr, 0);
      ctx.lineTo(-mr, cell * 0.55);
      ctx.moveTo(mr, 0);
      ctx.lineTo(mr, cell * 0.55);
      ctx.stroke();
      ctx.strokeStyle = '#ff5468';
      ctx.lineWidth = cell * 0.40;
      ctx.beginPath();
      ctx.arc(0, 0, mr, Math.PI, 0, false);
      ctx.moveTo(-mr, 0);
      ctx.lineTo(-mr, cell * 0.42);
      ctx.moveTo(mr, 0);
      ctx.lineTo(mr, cell * 0.42);
      ctx.stroke();
      // Silver pole tips
      ctx.fillStyle = '#e8f4ff';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-mr - cell * 0.22, cell * 0.34, cell * 0.44, cell * 0.30);
      ctx.strokeRect(-mr - cell * 0.22, cell * 0.34, cell * 0.44, cell * 0.30);
      ctx.fillRect(mr - cell * 0.22, cell * 0.34, cell * 0.44, cell * 0.30);
      ctx.strokeRect(mr - cell * 0.22, cell * 0.34, cell * 0.44, cell * 0.30);
      ctx.restore();
      // Golden chime sparkles on snapping blocks
      if (mf.moves && mf.moves.length) {
        for (let i = 0; i < Math.min(8, mf.moves.length); i++) {
          const mv = mf.moves[i];
          const sx = gx + (mv.x + 0.5) * cell;
          const sy = gy + (mv.toRow + 0.5) * cell;
          drawStar(ctx, sx, sy, 5.2 * (1 - mp * 0.4), 2.1, 4);
          ctx.fillStyle = i % 2 === 0 ? '#ffe45c' : '#8ce0ff';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // v2.8 Row Scrambler: Playful spring bumpers pop out from wooden frame & shove bottom 2-3 rows sideways with dust puffs!
    if (board.rowScrambleFx && board.rowScrambleFx.timer > 0) {
      const rf = board.rowScrambleFx;
      const rp = 1 - rf.timer / rf.maxTimer;
      const fade = rp > 0.75 ? Math.max(0, 1 - (rp - 0.75) / 0.25) : 1;
      const springExt = Math.sin(Math.min(1, rp * 1.45) * Math.PI) * cell * 0.95;
      ctx.save();
      ctx.globalAlpha = fade;
      for (let i = 0; i < rf.rows.length; i++) {
        const item = rf.rows[i];
        const ry = gy + item.row * cell;
        const fromLeft = item.shift > 0;
        // Aqua wave highlight
        const grad = ctx.createLinearGradient(gx, ry, gx + gridW, ry);
        grad.addColorStop(0, 'rgba(77, 214, 184, 0.14)');
        grad.addColorStop(0.5, 'rgba(130, 255, 224, 0.55)');
        grad.addColorStop(1, 'rgba(77, 214, 184, 0.14)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx, ry, gridW, cell);
        // Playful spring coil + golden bumper pad popping out from side frame!
        const baseX = fromLeft ? gx : gx + gridW;
        const dir = fromLeft ? 1 : -1;
        const padX = baseX + dir * (cell * 0.22 + springExt);
        const midY = ry + cell * 0.5;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(baseX, midY);
        for (let z = 1; z <= 3; z++) {
          const zx = baseX + dir * ((springExt * z) / 3.2);
          const zy = midY + (z % 2 === 0 ? -4 : 4);
          ctx.lineTo(zx, zy);
        }
        ctx.lineTo(padX, midY);
        ctx.stroke();
        // Bumper pad
        roundRectPath(ctx, padX - 4, ry + 2, 8, cell - 4, 4);
        ctx.fillStyle = '#ffd94a';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
        // Dust puffs ahead of bumper
        const puffX = padX + dir * (cell * 0.45 + rp * cell * 0.7);
        ctx.fillStyle = 'rgba(255, 250, 235, 0.75)';
        ctx.beginPath();
        ctx.arc(puffX, midY - 3, 4.5 * (1 - rp * 0.5), 0, Math.PI * 2);
        ctx.arc(puffX + dir * 5, midY + 3, 3.2 * (1 - rp * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 1. Dragon Blast: Big Fire Dragon faces RIGHT into the board & breathes vfx_dragon_flame.webp directly from its mouth across the stack!
    if (board.dragonBlastFx && board.dragonBlastFx.timer > 0 && board.dragonBlastFx.timer <= board.dragonBlastFx.maxTimer) {
      const dfx = board.dragonBlastFx;
      const dp = 1 - dfx.timer / dfx.maxTimer; // 0 -> 1
      const impactY = gy + Math.max(5, Math.min(C.VISIBLE_ROWS - 3, dfx.impactRow || 13)) * cell;
      const fade = dp > 0.78 ? Math.max(0, 1 - (dp - 0.78) / 0.22) : 1;
      const windIn = Math.min(1, dp / 0.16);
      const breathP = Math.max(0, Math.min(1, (dp - 0.10) / 0.56));
      ctx.save();
      ctx.globalAlpha = fade;

      // Dragon position & orientation (flipped horizontally so it faces RIGHT cleanly into the board!)
      const ds = cell * 4.1;
      const dragCx = gx + cell * 1.45 - (1 - windIn) * cell * 2.4 + Math.sin(dp * 16) * 2.0;
      const dragCy = impactY - cell * 0.42 - Math.sin(windIn * Math.PI) * cell * 0.3;
      // Exact mouth anchor in world coords (after horizontal flip, mouth sits on the dragon's right side)
      const mouthX = dragCx + ds * 0.08;
      const mouthY = dragCy - ds * 0.04;

      // Comic starburst explosion (vfx_comic_burst.webp) & chunky smoke puffs on stack impact
      const burstImg = assets && assets.vfx_comic_burst;
      if (burstImg && dp >= 0.14 && dp <= 0.86) {
        const bp = (dp - 0.14) / 0.72;
        const bs = cell * (2.6 + Math.sin(Math.min(1, bp * 1.5) * Math.PI) * 1.35);
        ctx.save();
        ctx.globalAlpha = fade * Math.max(0, 1 - Math.max(0, (bp - 0.55) / 0.45));
        ctx.translate(gx + gridW * 0.70, impactY);
        ctx.rotate(bp * 0.42);
        ctx.drawImage(burstImg, -bs / 2, -bs / 2, bs, bs);
        ctx.restore();
      }

      // Sweeping cone of golden-orange flame (vfx_dragon_flame.webp): narrow tip starts right at the dragon's mouth & fans wide across the stack!
      const flameImg = assets && assets.vfx_dragon_flame;
      if (flameImg && dp >= 0.08) {
        const reach = Math.min(1, breathP * 1.55);
        const fwFlame = (gx + gridW - mouthX + cell * 0.35) * (0.35 + reach * 0.65);
        const fhFlame = cell * 4.0;
        const fyFlame = mouthY - fhFlame * 0.47 + Math.sin(dp * 28) * 2.0;
        ctx.drawImage(flameImg, mouthX - cell * 0.12, fyFlame, fwFlame, fhFlame);
      }

      // Big Fire Dragon (fx_fire_dragon.webp) facing RIGHT into the board
      const dragImg = assets && assets.fx_fire_dragon;
      if (dragImg) {
        ctx.save();
        ctx.translate(dragCx, dragCy);
        ctx.scale(-1, 1); // Flip so dragon faces RIGHT straight into the blocks!
        ctx.rotate(0.16 - windIn * 0.10);
        ctx.drawImage(dragImg, -ds / 2, -ds / 2, ds, ds);
        ctx.restore();
      }

      // Cartoon smoke puffs & embers along the blasted stack
      const puffCount = currentQuality === 'low' ? 4 : 8;
      for (let e = 0; e < puffCount; e++) {
        const ang = (e / puffCount) * Math.PI * 2 + dp * 1.8;
        const dist = cell * (0.5 + dp * 2.6);
        const ex = gx + gridW * 0.66 + Math.cos(ang) * dist;
        const ey = impactY + Math.sin(ang) * dist * 0.65 - dp * cell * 0.85;
        if (e % 2 === 0) {
          ctx.beginPath();
          ctx.arc(ex, ey, cell * (0.30 + dp * 0.18), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(232, 222, 212, 0.78)';
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        } else {
          drawStar(ctx, ex, ey, 6.0 * (1 - dp * 0.3), 2.3, 4);
          ctx.fillStyle = '#ffe45c';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 8. Golden 1x1 Drop: Warm golden spotlight shines from above; glowing helper cube drops with bouncy squash & golden ripple!
    if (board.goldenDropFx && board.goldenDropFx.timer > 0 && board.goldenDropFx.timer <= board.goldenDropFx.maxTimer) {
      const gf = board.goldenDropFx;
      const gp = 1 - gf.timer / gf.maxTimer; // 0 -> 1
      const fade = gp > 0.8 ? Math.max(0, 1 - (gp - 0.8) / 0.2) : 1;
      const spotX = gx + (gf.landCol != null ? gf.landCol + 0.5 : 5) * cell;
      const targetY = gy + Math.max(4, Math.min(C.VISIBLE_ROWS - 2, gf.landRow || 14)) * cell;
      const dropP = Math.min(1, gp / 0.48);
      const easeDrop = dropP * dropP;
      const landBounce = gp > 0.48 ? Math.sin(Math.min(1, (gp - 0.48) / 0.26) * Math.PI) : 0;
      const sy = gy + cell * 0.6 + easeDrop * (targetY - (gy + cell * 0.6));
      const scX = 1 + landBounce * 0.32;
      const scY = 1 - landBounce * 0.26;
      ctx.save();
      ctx.globalAlpha = fade;
      // Warm golden spotlight cone shining from above
      const coneGrad = ctx.createLinearGradient(spotX, gy, spotX, targetY + cell * 1.5);
      coneGrad.addColorStop(0, 'rgba(255, 245, 168, 0.55)');
      coneGrad.addColorStop(0.65, 'rgba(255, 217, 74, 0.28)');
      coneGrad.addColorStop(1, 'rgba(255, 217, 74, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(spotX - cell * 1.1, gy);
      ctx.lineTo(spotX + cell * 1.1, gy);
      ctx.lineTo(spotX + cell * 3.1, targetY + cell * 1.5);
      ctx.lineTo(spotX - cell * 3.1, targetY + cell * 1.5);
      ctx.closePath();
      ctx.fill();

      // Expanding golden ripple rings at impact
      if (gp >= 0.44) {
        const rp = (gp - 0.44) / 0.56;
        ctx.beginPath();
        ctx.ellipse(spotX, targetY + cell * 0.3, cell * (0.8 + rp * 3.8), cell * (0.35 + rp * 1.3), 0, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1.5, 4.5 * (1 - rp));
        ctx.strokeStyle = '#ffe45c';
        ctx.stroke();
      }

      // Spiralling golden sparkles
      const spCount = currentQuality === 'low' ? 4 : 8;
      for (let k = 0; k < spCount; k++) {
        const a = gp * Math.PI * 4 + (k * Math.PI * 2) / spCount;
        const r = cell * (0.8 + (gp > 0.48 ? (gp - 0.48) * 3.2 : 0.4));
        drawStar(ctx, spotX + Math.cos(a) * r, sy + Math.sin(a) * r * 0.45, 5.5 * (1 - gp * 0.3), 2.2, 4);
        ctx.fillStyle = k % 2 === 0 ? '#ffe45c' : '#ffffff';
        ctx.fill();
      }

      // Big chunky glowing Golden 1x1 Helper Cube (~3.4 blocks!) with bouncy squash
      ctx.save();
      ctx.translate(spotX, sy);
      ctx.scale(scX, scY);
      const gImg = assets && assets.fx_golden_drop;
      if (gImg) {
        const gs = cell * 3.4;
        ctx.drawImage(gImg, -gs / 2, -gs / 2, gs, gs);
      } else {
        drawBlock(ctx, -cell * 0.9, -cell * 0.9, cell * 1.8, C.PIECES.H1, {});
      }
      ctx.restore();
      ctx.restore();
    }

    // 4. Starlight Spark Bomb: Chunky bomb (~3.4 blocks!) arcs onto stack, flashes 3..2..1.., erupts with bold vfx_comic_burst.webp!
    if (board.sparkBombLobFx && board.sparkBombLobFx.timer > 0 && board.sparkBombLobFx.timer <= board.sparkBombLobFx.maxTimer) {
      const bf = board.sparkBombLobFx;
      const bp = 1 - bf.timer / bf.maxTimer;
      const ease = 1 - Math.pow(1 - bp, 2);
      const bx = gx + gridW * (0.95 - ease * 0.45);
      const by = gy + cell * (5.6 - Math.sin(ease * Math.PI) * 4.0);
      ctx.save();
      ctx.globalAlpha = bp > 0.82 ? Math.max(0, 1 - (bp - 0.82) / 0.18) : 1;
      const trailCount = currentQuality === 'low' ? 3 : 6;
      for (let k = 1; k <= trailCount; k++) {
        const tp = Math.max(0, ease - k * 0.065);
        const tx = gx + gridW * (0.95 - tp * 0.45);
        const ty = gy + cell * (5.6 - Math.sin(tp * Math.PI) * 4.0);
        drawStar(ctx, tx, ty, 6.5 - k * 0.7, 2.4, 4);
        ctx.fillStyle = k % 2 === 0 ? '#ffd24a' : '#ff8a47';
        ctx.fill();
      }
      const bImg = assets && assets.fx_spark_bomb;
      if (bImg) {
        const bs = cell * 3.4;
        ctx.translate(bx, by);
        ctx.rotate(bp * Math.PI * 2.2);
        ctx.drawImage(bImg, -bs / 2, -bs / 2, bs, bs);
      }
      ctx.restore();
    }

    // v2.8 Starlight Spark Bomb Full Cross Blast FX (entire row beam + 3 blocks down + chunky starburst boom!)
    if (board.bombBlastFx && board.bombBlastFx.length) {
      const burstImg = assets && assets.vfx_comic_burst;
      for (let i = 0; i < board.bombBlastFx.length; i++) {
        const bf = board.bombBlastFx[i];
        const bp = 1 - bf.timer / bf.maxTimer;
        const cx0 = gx + (bf.x + 0.5) * cell;
        const cy0 = gy + (bf.row + 0.5) * cell;
        const fade = bp > 0.72 ? Math.max(0, 1 - (bp - 0.72) / 0.28) : 1;
        ctx.save();
        ctx.globalAlpha = fade;
        // Full horizontal golden-cream blast beam across the entire row!
        const beamH = cell * (1.15 - bp * 0.55);
        const hGrad = ctx.createLinearGradient(gx, cy0 - beamH / 2, gx, cy0 + beamH / 2);
        hGrad.addColorStop(0, 'rgba(255, 210, 74, 0.15)');
        hGrad.addColorStop(0.5, 'rgba(255, 251, 224, 0.96)');
        hGrad.addColorStop(1, 'rgba(255, 168, 52, 0.25)');
        ctx.fillStyle = hGrad;
        ctx.fillRect(gx, cy0 - beamH / 2, gridW, beamH);
        // 3-block downward vertical blast beam!
        const downH = Math.min(gridH - (cy0 - gy), cell * ((bf.downCells || 3) + 0.6));
        const beamW = cell * (1.1 - bp * 0.5);
        const vGrad = ctx.createLinearGradient(cx0 - beamW / 2, cy0, cx0 + beamW / 2, cy0);
        vGrad.addColorStop(0, 'rgba(255, 210, 74, 0.18)');
        vGrad.addColorStop(0.5, 'rgba(255, 251, 224, 0.96)');
        vGrad.addColorStop(1, 'rgba(255, 168, 52, 0.22)');
        ctx.fillStyle = vGrad;
        ctx.fillRect(cx0 - beamW / 2, cy0, beamW, Math.max(cell, downH));
        // Expanding golden shockwave ring
        ctx.beginPath();
        ctx.arc(cx0, cy0, cell * (1.1 + bp * 3.0), 0, Math.PI * 2);
        ctx.lineWidth = Math.max(2, 6.5 * (1 - bp));
        ctx.strokeStyle = '#ffd24a';
        ctx.stroke();
        // Bold vfx_comic_burst.webp erupting at cross centre!
        if (burstImg) {
          const popSc = bp < 0.22 ? (0.55 + (bp / 0.22) * 0.6) : (1.15 - (bp - 0.22) * 0.25);
          const bs = cell * 4.5 * popSc;
          ctx.save();
          ctx.translate(cx0, cy0);
          ctx.rotate(bp * 0.35);
          ctx.drawImage(burstImg, -bs / 2, -bs / 2, bs, bs);
          ctx.restore();
        }
        const starCount = currentQuality === 'low' ? 4 : 8;
        for (let k = 0; k < starCount; k++) {
          const ang = (k / starCount) * Math.PI * 2 + bp * 1.4;
          const dist = cell * (0.7 + bp * 3.1);
          drawStar(ctx, cx0 + Math.cos(ang) * dist, cy0 + Math.sin(ang) * dist, 6.5 * (1 - bp * 0.4), 2.6, 5);
          ctx.fillStyle = k % 2 === 0 ? '#ffe45c' : '#ffffff';
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 6. Magic Paintbrush: Big brush (~4.0 blocks!) swoops in a lively zig-zag slinging glossy rainbow droplets!
    if (board.paintbrushFx && board.paintbrushFx.timer > 0 && board.paintbrushFx.timer <= board.paintbrushFx.maxTimer) {
      const pf = board.paintbrushFx;
      const pp = 1 - pf.timer / pf.maxTimer; // 0 -> 1
      const fade = pp > 0.82 ? Math.max(0, 1 - (pp - 0.82) / 0.18) : 1;
      const tgs = pf.targets && pf.targets.length ? pf.targets : [{ x: 3, row: 14 }, { x: 6, row: 15 }];
      const idxF = pp * (tgs.length - 1);
      const i0 = Math.min(tgs.length - 1, Math.floor(idxF));
      const i1 = Math.min(tgs.length - 1, i0 + 1);
      const frac = idxF - i0;
      const zigX = Math.sin(pp * Math.PI * 6) * cell * 0.95;
      const zigY = Math.cos(pp * Math.PI * 6) * cell * 0.42;
      const px = gx + ((tgs[i0].x + (tgs[i1].x - tgs[i0].x) * frac) + 0.5) * cell + zigX;
      const py = gy + ((tgs[i0].row + (tgs[i1].row - tgs[i0].row) * frac) + 0.5) * cell + zigY;
      ctx.save();
      ctx.globalAlpha = fade;
      // Glossy rainbow paint droplets & splashes slung across the patch
      for (let k = 0; k < tgs.length; k++) {
        if (k / Math.max(1, tgs.length) > pp + 0.12) continue;
        const tx = gx + (tgs[k].x + 0.5) * cell;
        const ty = gy + (tgs[k].row + 0.5) * cell;
        const col = RAINBOW_PALETTE[k % RAINBOW_PALETTE.length];
        ctx.fillStyle = col;
        ctx.globalAlpha = fade * 0.72;
        ctx.beginPath();
        ctx.arc(tx, ty, cell * 0.58, 0, Math.PI * 2);
        ctx.fill();
        // Slung glossy paint droplet flying outward
        if (currentQuality !== 'low') {
          const dAng = k * 1.7 + pp * 4;
          const dx = tx + Math.cos(dAng) * cell * (0.4 + pp * 0.9);
          const dy = ty + Math.sin(dAng) * cell * (0.4 + pp * 0.9);
          ctx.beginPath();
          ctx.arc(dx, dy, cell * 0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = fade;
      const pImg = assets && assets.fx_magic_paintbrush;
      if (pImg) {
        const ps = cell * 4.2;
        ctx.translate(px + cell * 0.3, py - cell * 1.5);
        ctx.rotate(-0.28 + Math.sin(pp * Math.PI * 6) * 0.32);
        ctx.drawImage(pImg, -ps * 0.52, -ps * 0.45, ps, ps);
      }
      ctx.restore();
    }

    // Magic Paintbrush Chain-Pop rainbow confetti explosion!
    if (board.paintChainFx && board.paintChainFx.length) {
      for (let i = 0; i < board.paintChainFx.length; i++) {
        const cf = board.paintChainFx[i];
        const cp = 1 - cf.timer / cf.maxTimer;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - cp);
        for (let b = 0; b < cf.blocks.length; b++) {
          const blk = cf.blocks[b];
          const cx0 = gx + (blk.x + 0.5) * cell;
          const cy0 = gy + (blk.row + 0.5) * cell;
          for (let s = 0; s < 4; s++) {
            const a = (s * Math.PI) / 2 + cp * 3.2 + b;
            const d = cell * (0.2 + cp * 1.9);
            const sx = cx0 + Math.cos(a) * d;
            const sy = cy0 + Math.sin(a) * d - cp * 10;
            ctx.fillStyle = RAINBOW_PALETTE[(b + s) % RAINBOW_PALETTE.length];
            if (s % 2 === 0) {
              drawStar(ctx, sx, sy, 5.5 * (1 - cp * 0.4), 2.2, 4);
              ctx.fill();
            } else {
              ctx.fillRect(sx - 3.5, sy - 2, 7, 4);
            }
          }
        }
        ctx.restore();
      }
    }

    // Showstopper Peeling Line Clears: blocks peel left-to-right, tumble in an arc & burst into stars!
    if (board.peelingRows && board.peelingRows.length) {
      for (let i = 0; i < board.peelingRows.length; i++) {
        const pr = board.peelingRows[i];
        const p = 1 - pr.timer / pr.maxTimer; // 0 -> 1
        for (let j = 0; j < pr.blocks.length; j++) {
          const blk = pr.blocks[j];
          const delay = (blk.x / C.COLS) * 0.34;
          const lp = (p - delay) / 0.66;
          if (lp <= 0) {
            // Brief bright highlight just before peeling
            const st = C.CODE_TO_STYLE[blk.code] || C.GARBAGE_STYLE;
            drawBlock(ctx, gx + blk.x * cell, gy + pr.row * cell, cell, st, { rainbowFill: '#fffbe0' });
            continue;
          }
          if (lp >= 1) continue;
          const cx0 = gx + (blk.x + 0.5) * cell + lp * cell * 0.7;
          const cy0 = gy + (pr.row + 0.5) * cell - Math.sin(lp * Math.PI) * cell * 1.45 + lp * lp * cell * 1.2;
          const sc = Math.max(0.1, 1 - lp * 0.85);
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - lp);
          ctx.translate(cx0, cy0);
          ctx.rotate(lp * Math.PI * 2.2);
          ctx.scale(sc, sc);
          const st = C.CODE_TO_STYLE[blk.code] || C.GARBAGE_STYLE;
          drawBlock(ctx, -cell / 2, -cell / 2, cell, st, {});
          ctx.restore();
          // Burst into a sparkling star halfway through the tumble!
          if (lp > 0.35) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - (lp - 0.35) / 0.65);
            drawStar(ctx, cx0, cy0 - 4, 6.2 * (1 - lp * 0.4), 2.4, 4);
            ctx.fillStyle = j % 2 === 0 ? '#ffe45c' : '#ffffff';
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }

    // 4-Line STARLIGHT! celebratory confetti burst across board
    if (board.lineConfetti && board.lineConfetti.length) {
      for (let i = 0; i < board.lineConfetti.length; i++) {
        const cf = board.lineConfetti[i];
        const cp = 1 - cf.timer / cf.maxTimer;
        ctx.save();
        ctx.globalAlpha = cp > 0.7 ? Math.max(0, 1 - (cp - 0.7) / 0.3) : 1;
        ctx.translate(gx + cf.x * cell, gy + cf.y * cell);
        ctx.rotate(cf.rot);
        ctx.fillStyle = cf.colour;
        if (cf.isStar) {
          drawStar(ctx, 0, 0, 6.5, 2.6, 5);
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        } else {
          ctx.fillRect(-4.5, -2.5, 9, 5);
        }
        ctx.restore();
      }
    }

    // Sparkly line-clear bursts
    for (let i = 0; i < board.sparkleBursts.length; i++) {
      const sp = board.sparkleBursts[i];
      const t = 1 - sp.timer / sp.maxTimer;
      const py = gy + (sp.row + 0.5) * cell;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(gx, gy + sp.row * cell, gridW, cell * (1 - t * 0.5));
      for (let s = 0; s < 8; s++) {
        const sx = gx + ((s + 0.5) / 8) * gridW + Math.sin(t * 7 + s) * 8;
        const sy = py - t * 18 + Math.cos(s * 2.1) * 6;
        drawStar(ctx, sx, sy, 6 * (1 - t * 0.4), 2.3, 4);
        ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }

    // 9. Rainbow Beam (v3.2 Top-Shave): Sweeps a thick horizontal rainbow laser across the top 2 occupied rows!
    if (board.rainbowBeamFx && board.rainbowBeamFx.timer > 0 && board.rainbowBeamFx.timer <= board.rainbowBeamFx.maxTimer) {
      const fx = board.rainbowBeamFx;
      const life = fx.timer / fx.maxTimer; // 1 -> 0
      const prog = 1 - life; // 0 -> 1
      const rows = (fx.rows && fx.rows.length) ? fx.rows : [C.VISIBLE_ROWS - 2, C.VISIBLE_ROWS - 1];
      const topRow = Math.min.apply(null, rows);
      const bandRows = Math.max(1, rows.length);
      const by0 = gy + topRow * cell;
      const bandH = bandRows * cell;
      ctx.save();
      ctx.globalAlpha = Math.min(1, life * 1.5);
      // Thick horizontal multi-coloured rainbow beam sweeping left-to-right across the top 2 peak rows!
      if (prog >= 0.08) {
        const beamP = Math.min(1, (prog - 0.08) / 0.26);
        const beamW = gridW * beamP;
        const rGrad = ctx.createLinearGradient(gx, by0, gx, by0 + bandH);
        rGrad.addColorStop(0, '#ff6b9d');
        rGrad.addColorStop(0.24, '#ffd94a');
        rGrad.addColorStop(0.5, '#6ce077');
        rGrad.addColorStop(0.76, '#4fd2ff');
        rGrad.addColorStop(1, '#c27dff');
        ctx.fillStyle = rGrad;
        ctx.fillRect(gx, by0 - cell * 0.08, beamW, bandH + cell * 0.16);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fillRect(gx, by0 + bandH * 0.3, beamW, bandH * 0.4);
      }
      // Flaring prism star + wand at the left edge of the swept band
      const prismCx = gx + cell * 1.1;
      const prismCy = by0 + bandH * 0.5;
      const flareScale = prog < 0.2 ? (0.7 + (prog / 0.2) * 0.55) : (1.05 + Math.sin(prog * 22) * 0.12);
      ctx.save();
      ctx.translate(prismCx, prismCy);
      ctx.scale(flareScale, flareScale);
      drawStar(ctx, 0, 0, cell * 1.35, cell * 0.58, 6);
      ctx.fillStyle = '#fffbe0';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#ff78c8';
      ctx.stroke();
      const wandImg = assets && assets.fx_rainbow_wand;
      if (wandImg) {
        const ws = cell * 3.1;
        ctx.rotate(Math.sin(prog * 14) * 0.16);
        ctx.drawImage(wandImg, -ws / 2, -ws / 2, ws, ws);
      }
      ctx.restore();
      // Peak blocks glow white-hot, rattle, then pop left-to-right into rainbow sparkles!
      const zb = fx.zappedBlocks || [];
      for (let i = 0; i < zb.length; i++) {
        const item = zb[i];
        const colIdx = item.col != null ? item.col : 0;
        const rattleStart = 0.06 + (colIdx / C.COLS) * 0.22;
        const popStart = rattleStart + 0.14;
        const ix = gx + colIdx * cell;
        const iy = gy + item.row * cell;
        const cx0 = ix + cell * 0.5;
        const cy0 = iy + cell * 0.5;
        if (prog < popStart) {
          const rat = prog >= rattleStart ? Math.sin(prog * 85 + i * 3) * 3.2 : 0;
          const st = C.CODE_TO_STYLE[item.code] || C.GARBAGE_STYLE;
          drawBlock(ctx, ix + rat, iy, cell, st, { assets });
          if (prog >= rattleStart) {
            ctx.save();
            ctx.globalAlpha = 0.78;
            roundRectPath(ctx, ix + rat + 1, iy + 1, cell - 2, cell - 2, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.restore();
          }
        } else {
          const localP = (prog - popStart) / 0.34;
          if (localP < 1) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - localP);
            ctx.beginPath();
            ctx.arc(cx0, cy0, cell * (0.32 + localP * 1.2), 0, Math.PI * 2);
            ctx.strokeStyle = RAINBOW_PALETTE[i % RAINBOW_PALETTE.length];
            ctx.lineWidth = 3.2 * (1 - localP * 0.5);
            ctx.stroke();
            const confCount = currentQuality === 'low' ? 3 : 6;
            for (let s = 0; s < confCount; s++) {
              const a = (s * Math.PI * 2) / confCount + localP * 2.8;
              const d = cell * (0.22 + localP * 1.45);
              const px = cx0 + Math.cos(a) * d;
              const py = cy0 + Math.sin(a) * d - localP * 7;
              ctx.fillStyle = RAINBOW_PALETTE[(i + s) % RAINBOW_PALETTE.length];
              if (s % 2 === 0) {
                drawStar(ctx, px, py, 5.2 * (1 - localP * 0.3), 2.1, 4);
                ctx.fill();
              } else {
                ctx.fillRect(px - 3.5, py - 2, 7, 4);
              }
            }
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // 2. Thunder Zap: Big vfx_thunder_zap.webp (~4.5 blocks!) puffs over board & slams 3 chunky golden bolts across the stack in quick succession!
    if ((board.thunderFx && board.thunderFx.timer > 0 && board.thunderFx.timer <= board.thunderFx.maxTimer) || (board.thunderFlashTimer > 0 && !board.thunderFx)) {
      const tRem = board.thunderFx ? board.thunderFx.timer : board.thunderFlashTimer;
      const tMax = board.thunderFx ? board.thunderFx.maxTimer : 1.02;
      const tp = 1 - Math.max(0, Math.min(1, tRem / tMax)); // 0 -> 1
      const fade = tp > 0.82 ? Math.max(0, 1 - (tp - 0.82) / 0.18) : 1;
      const boltCols = (board.thunderFx && board.thunderFx.cols) ? board.thunderFx.cols : [2, 5, 8];
      const cloudX = gx + gridW * 0.5 + Math.sin(tp * Math.PI * 4) * cell * 0.25;
      const cloudY = gy + cell * 2.15;
      ctx.save();
      ctx.globalAlpha = fade;
      // Brief yellow storm flash
      const flashPulse = Math.max(0, Math.sin(tp * Math.PI * 6)) * 0.22;
      if (flashPulse > 0.02) {
        ctx.fillStyle = `rgba(255, 232, 92, ${flashPulse})`;
        ctx.fillRect(gx, gy, gridW, gridH);
      }
      // 3 chunky storybook golden lightning bolt polygons slamming across left, centre & right of the stack!
      const boltOriginOffsets = [-cell * 1.45, 0, cell * 1.45];
      for (let b = 0; b < boltCols.length; b++) {
        const boltStart = 0.04 + b * 0.05;
        const bp = (tp - boltStart) / 0.74;
        if (bp < 0 || bp > 1) continue;
        const startX = cloudX + (boltOriginOffsets[b] || 0);
        const startY = cloudY + cell * 0.9;
        const endX = gx + (boltCols[b] + 0.5) * cell;
        const endY = gy + gridH * (b === 1 ? 0.89 : (b === 0 ? 0.84 : 0.86));
        const reach = Math.min(1, bp / 0.12);
        const bAlpha = bp > 0.74 ? Math.max(0, 1 - (bp - 0.74) / 0.26) : 1;
        const jit = Math.sin(timeSec * 44 + b * 2.7) * 3.2;

        // Build bold chunky tapered jagged lightning bolt polygon matching vfx_thunder_zap's storybook style
        const zigDir = b === 2 ? -1 : 1;
        const mid1X = startX + (endX - startX) * 0.34 - zigDir * cell * 0.65 + jit;
        const mid1Y = startY + (endY - startY) * 0.32;
        const mid2X = startX + (endX - startX) * 0.56 + zigDir * cell * 0.68 - jit;
        const mid2Y = startY + (endY - startY) * 0.44;
        const mid3X = startX + (endX - startX) * 0.74 - zigDir * cell * 0.48 + jit * 0.6;
        const mid3Y = startY + (endY - startY) * 0.72;
        const tipX = startX + (endX - startX) * reach;
        const tipY = startY + (endY - startY) * reach;
        const hwTop = cell * 0.72;
        const hwMid = cell * 0.56;
        const hwLow = cell * 0.36;

        ctx.save();
        ctx.globalAlpha = fade * bAlpha;
        ctx.beginPath();
        ctx.moveTo(startX - hwTop * 0.58, startY);
        ctx.lineTo(mid1X - hwMid * 0.85, mid1Y);
        ctx.lineTo(mid2X - hwMid * 0.65, mid2Y - cell * 0.18);
        ctx.lineTo(mid3X - hwLow, mid3Y);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(mid3X + hwLow * 1.25, mid3Y + cell * 0.14);
        ctx.lineTo(mid2X + hwMid * 1.05, mid2Y + cell * 0.14);
        ctx.lineTo(mid1X + hwMid * 0.95, mid1Y + cell * 0.22);
        ctx.lineTo(startX + hwTop * 0.58, startY);
        ctx.closePath();

        const bGrad = ctx.createLinearGradient(startX, startY, endX, endY);
        bGrad.addColorStop(0, '#fffbe0');
        bGrad.addColorStop(0.42, '#ffd94a');
        bGrad.addColorStop(1, '#ffae00');
        ctx.fillStyle = bGrad;
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();

        // Bright white inner core streak
        ctx.beginPath();
        ctx.moveTo(startX, startY + 4);
        ctx.lineTo(mid1X, mid1Y + 2);
        ctx.lineTo(mid2X, mid2Y);
        ctx.lineTo(mid3X, mid3Y);
        ctx.lineTo(tipX, tipY);
        ctx.strokeStyle = '#fffbe0';
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // Impact starburst & crackling sparks at bolt tip
        if (reach >= 0.85) {
          drawStar(ctx, endX, endY, cell * 0.85, cell * 0.36, 6);
          ctx.fillStyle = '#fffbe0';
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = '#ff9d1c';
          ctx.stroke();
          const spCount = currentQuality === 'low' ? 3 : 5;
          for (let s = 0; s < spCount; s++) {
            const ang = (s / spCount) * Math.PI * 2 + bp * 3;
            const dist = cell * (0.45 + bp * 1.4);
            drawStar(ctx, endX + Math.cos(ang) * dist, endY + Math.sin(ang) * dist * 0.65, 5.2, 2.1, 4);
            ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#ffffff';
            ctx.fill();
          }
        }
        ctx.restore();
      }
      // Big grumpy purple storm cloud (vfx_thunder_zap.webp, ~4.5 blocks!) puffing right over top-centre of board!
      const puffSc = tp < 0.14 ? (0.45 + (tp / 0.14) * 0.68) : (1.05 + Math.sin(tp * Math.PI * 8) * 0.05);
      const tImg = assets && (assets.vfx_thunder_zap || assets.fx_thunder_zap);
      if (tImg) {
        const cs = cell * 4.5 * puffSc;
        ctx.drawImage(tImg, cloudX - cs / 2, cloudY - cs / 2, cs, cs);
      }
      ctx.restore();
    }

    // Mirror Flip / Rainbow Colour-Swap sparkling sheen sweeping across board
    if (board.mirrorSheenTimer > 0) {
      const mp = 1 - board.mirrorSheenTimer / (board.mirrorSheenMax || 0.65);
      const sweepX = gx - gridW * 0.35 + mp * (gridW * 1.7);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.abs(mp - 0.5) * 1.6);
      const mGrad = ctx.createLinearGradient(sweepX - 36, gy, sweepX + 36, gy + gridH * 0.45);
      if (board.mirrorSheenKid) {
        mGrad.addColorStop(0, 'rgba(255, 117, 151, 0)');
        mGrad.addColorStop(0.28, 'rgba(255, 217, 74, 0.72)');
        mGrad.addColorStop(0.5, 'rgba(108, 224, 119, 0.82)');
        mGrad.addColorStop(0.72, 'rgba(79, 210, 255, 0.72)');
        mGrad.addColorStop(1, 'rgba(194, 125, 255, 0)');
      } else {
        mGrad.addColorStop(0, 'rgba(211, 155, 255, 0)');
        mGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.88)');
        mGrad.addColorStop(0.65, 'rgba(211, 155, 255, 0.75)');
        mGrad.addColorStop(1, 'rgba(211, 155, 255, 0)');
      }
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.moveTo(sweepX - 28, gy);
      ctx.lineTo(sweepX + 28, gy);
      ctx.lineTo(sweepX - 18, gy + gridH);
      ctx.lineTo(sweepX - 74, gy + gridH);
      ctx.closePath();
      ctx.fill();
      for (let s = 0; s < 5; s++) {
        const sy = gy + ((s + 0.5) / 5) * gridH;
        const sx = sweepX - (s / 5) * 44;
        drawStar(ctx, sx, sy, 7, 2.5, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }

    // Keep active falling piece 100% playable and unobstructed above any Skill VFX!
    if (board.active && (
      (board.dragonBlastFx && board.dragonBlastFx.timer > 0) ||
      (board.thunderFx && board.thunderFx.timer > 0) ||
      (board.starSweepFx && board.starSweepFx.timer > 0) ||
      (board.goldenDropFx && board.goldenDropFx.timer > 0) ||
      (board.sparkBombLobFx && board.sparkBombLobFx.timer > 0) ||
      (board.paintbrushFx && board.paintbrushFx.timer > 0) ||
      (board.rainbowBeamFx && board.rainbowBeamFx.timer > 0) ||
      (board.bombBlastFx && board.bombBlastFx.length)
    )) {
      const def = C.PIECES[board.active.type];
      const activeCells = B.getActiveCells(board.active);
      for (let i = 0; i < activeCells.length; i++) {
        const vy = activeCells[i].y - C.BUFFER_ROWS;
        if (vy >= 0 && vy < C.VISIBLE_ROWS) {
          const rainbowFill = rainbowActive
            ? RAINBOW_PALETTE[(activeCells[i].x + vy + Math.floor(timeSec * 10)) % RAINBOW_PALETTE.length]
            : null;
          drawBlock(ctx, gx + activeCells[i].x * cell, gy + vy * cell, cell, def, { rainbowFill, assets });
        }
      }
    }

    // v3.1 Frost Lock: Translucent frost glaze & crisp rim so frozen blocks underneath stay 100% readable!
    if ((board.frostLockDrops || 0) > 0) {
      const fTop = gy + (C.VISIBLE_ROWS - 2) * cell;
      const fH = cell * 2;
      const slamP = (board.frostImpactTimer || 0) > 0 ? Math.min(1, 1 - board.frostImpactTimer / 0.85) : 1;
      ctx.save();
      const iceGrad = ctx.createLinearGradient(gx, fTop, gx, fTop + fH);
      iceGrad.addColorStop(0, 'rgba(185, 242, 255, 0.16)');
      iceGrad.addColorStop(0.5, 'rgba(104, 212, 255, 0.22)');
      iceGrad.addColorStop(1, 'rgba(145, 232, 255, 0.28)');
      ctx.fillStyle = iceGrad;
      ctx.fillRect(gx, fTop, gridW, fH);
      // Subtle translucent crystal sheen lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx + cell * 0.8, fTop + 3);
      ctx.lineTo(gx + cell * 2.2, fTop + fH - 3);
      ctx.moveTo(gx + cell * 5.2, fTop + 3);
      ctx.lineTo(gx + cell * 6.6, fTop + fH - 3);
      ctx.stroke();
      // Slim translucent icicle fringe along the top seam (never hides the blocks underneath!)
      const icicleImg = assets && assets.vfx_frost_icicles;
      if (icicleImg) {
        ctx.save();
        ctx.globalAlpha = 0.52;
        const dropOff = -(1 - Math.min(1, slamP * 3.5)) * cell * 1.1;
        ctx.drawImage(icicleImg, gx - 1, fTop + dropOff - cell * 0.22, gridW + 2, cell * 0.72);
        ctx.restore();
      }
      // Crisp icy perimeter border
      ctx.strokeStyle = '#d8f8ff';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(gx + 1.5, fTop + 1.5, gridW - 3, fH - 3);
      // Compact FROZEN countdown pill tucked cleanly above the frozen seam so blocks stay unobstructed!
      const rem = board.frostLockDrops;
      const pillText = `❄️ FROZEN (${rem} ${rem === 1 ? 'drop' : 'drops'})`;
      ctx.font = `900 ${Math.max(9.5, Math.round(cell * 0.44))}px system-ui, sans-serif`;
      const tw = Math.min(gridW - 8, ctx.measureText(pillText).width + 14);
      const ph = Math.max(16, Math.round(cell * 0.70));
      const px = gx + gridW - tw - 4;
      const py = Math.max(gy + 4, fTop - ph - 3);
      roundRectPath(ctx, px, py, tw, ph, ph / 2);
      ctx.fillStyle = 'rgba(20, 68, 110, 0.84)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#baf0ff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, px + tw / 2, py + ph / 2 + 0.5);
      ctx.restore();
    }

    // v2.8 Frost Lock Crystal Shatter burst across the bottom 2 rows!
    if (board.frostShatterFx && board.frostShatterFx.timer > 0) {
      const sf = board.frostShatterFx;
      const sp = 1 - sf.timer / sf.maxTimer;
      const fTop = gy + (C.VISIBLE_ROWS - 2) * cell;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - sp);
      for (let i = 0; i < (sf.shards || []).length; i++) {
        const sh = sf.shards[i];
        const sx = gx + sh.x * gridW + sh.vx * sp * 0.55;
        const sy = fTop + sh.y * (cell * 2) + sh.vy * sp * 0.55 + sp * sp * 45;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sh.rot + sh.vrot * sp);
        ctx.fillStyle = i % 2 === 0 ? '#d6f7ff' : '#74d7ff';
        ctx.strokeStyle = '#1f5e88';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -sh.size);
        ctx.lineTo(sh.size * 0.55, 0);
        ctx.lineTo(0, sh.size * 0.75);
        ctx.lineTo(-sh.size * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // v2.8 Mystery Ribbon spawn confetti pop!
    if (board.mysteryRibbonOpenFx && board.mysteryRibbonOpenFx.timer > 0) {
      const ofx = board.mysteryRibbonOpenFx;
      const op = 1 - ofx.timer / ofx.maxTimer;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - op);
      const pcs = ofx.pieces || [];
      for (let i = 0; i < pcs.length; i++) {
        const cf = pcs[i];
        ctx.save();
        ctx.translate(gx + cf.x * cell, gy + cf.y * cell);
        ctx.rotate(cf.rot);
        ctx.fillStyle = cf.colour;
        ctx.fillRect(-3.5, -2.2, 7, 4.4);
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore(); // End inner grid clip (and mirror transform)

    // Slime Splat: Giant Slime Belly-Flop leap + smooth unified jelly silhouette (ZERO inner overlapping circle lines!)
    if (board.slimeSplatTimer > 0) {
      const isKid = board.slimeSplatKid;
      const maxT = board.slimeSplatMax || 3.5;
      const elapsed = Math.max(0, maxT - board.slimeSplatTimer);
      const sw = cell * (isKid ? 3.2 : 4.4);
      const sh = cell * (isKid ? 3.2 : 5.1);
      const sx = board.slimeCorner === 'left' ? gx + cell * 0.35 : gx + gridW - sw - cell * 0.35;
      const sy = gy + cell * 2.0;
      const wob = Math.sin(timeSec * 6.8) * 2.4;
      const imp = board.slimeImpactTimer > 0 ? Math.min(1, board.slimeImpactTimer / 0.55) : 0;
      const leapY = imp > 0.55 ? -((imp - 0.55) / 0.45) * cell * 4.5 : 0;
      const boing = imp <= 0.55 ? Math.sin((imp / 0.55) * Math.PI) : 0;
      const scaleX = 1 + boing * 0.32;
      const scaleY = 1 - boing * 0.26;
      const dripLen = Math.min(cell * 1.45, elapsed * cell * 0.42);
      const fadeOut = board.slimeSplatTimer < 0.45 ? board.slimeSplatTimer / 0.45 : 1;
      const slimeCol = board.slimeColour || '#4de6c8';

      // Turquoise jelly splash droplets flying outward on belly-flop!
      if (board.slimeSplashFx && board.slimeSplashFx.length) {
        ctx.save();
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < board.slimeSplashFx.length; i++) {
            const sp = board.slimeSplashFx[i];
            const t = 1 - sp.timer / sp.maxTimer;
            const px = gx + sp.x * cell;
            const py = gy + sp.y * cell;
            const rr = Math.max(2.2, sp.r * cell * (1 - t * 0.4));
            ctx.globalAlpha = Math.max(0, 1 - t);
            ctx.beginPath();
            ctx.arc(px, py, pass === 0 ? rr + 1.8 : rr, 0, Math.PI * 2);
            ctx.fillStyle = pass === 0 ? OUTLINE : slimeCol;
            ctx.fill();
          }
        }
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = (isKid ? 0.58 : 0.9) * fadeOut;
      ctx.translate(sx + sw * 0.5, sy + sh * 0.45 + leapY);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-(sx + sw * 0.5), -(sy + sh * 0.45));

      // Unified smooth dark-brown outer silhouette with zero inner overlapping circle strokes
      drawSmoothSlimeSilhouette(
        ctx,
        sx + sw * 0.5,
        sy + sh * 0.42,
        sw * 0.49 + wob,
        sh * 0.41 - wob * 0.45,
        [
          { x: sx + sw * 0.24, y: sy + sh * 0.70 + dripLen * 0.35, rx: sw * 0.19, ry: sh * 0.22 + dripLen * 0.28 },
          { x: sx + sw * 0.54, y: sy + sh * 0.76 + dripLen * 0.55, rx: sw * 0.16, ry: sh * 0.20 + dripLen * 0.35 },
          { x: sx + sw * 0.78, y: sy + sh * 0.68 + dripLen * 0.25, rx: sw * 0.15, ry: sh * 0.19 + dripLen * 0.22 },
        ],
        slimeCol,
        OUTLINE,
        2.3
      );

      // Glossy cartoon jelly shine + playful smiling face matching painted Slime Splat charm!
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.beginPath();
      ctx.ellipse(sx + sw * 0.34, sy + sh * 0.22, sw * 0.16, sh * 0.085, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx + sw * 0.20, sy + sh * 0.30, Math.max(2, sw * 0.04), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx + sw * 0.24, sy + sh * 0.74 + dripLen * 0.42, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Playful little smiling face (warm dark-brown eyes with sparkles, rosy cheeks & cheerful smile)
      const faceCx = sx + sw * 0.52;
      const faceCy = sy + sh * 0.42;
      const eyeSpread = sw * 0.16;
      const eyeRx = Math.max(2.2, sw * 0.055);
      const eyeRy = Math.max(2.8, sh * 0.055);
      // Rosy cheeks
      ctx.fillStyle = 'rgba(255, 138, 168, 0.58)';
      ctx.beginPath();
      ctx.ellipse(faceCx - eyeSpread * 1.45, faceCy + eyeRy * 0.9, eyeRx * 1.15, eyeRy * 0.55, 0, 0, Math.PI * 2);
      ctx.ellipse(faceCx + eyeSpread * 1.45, faceCy + eyeRy * 0.9, eyeRx * 1.15, eyeRy * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute dark-brown eyes
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.ellipse(faceCx - eyeSpread, faceCy - eyeRy * 0.15, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.ellipse(faceCx + eyeSpread, faceCy - eyeRy * 0.15, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eye sparkles
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(faceCx - eyeSpread - eyeRx * 0.25, faceCy - eyeRy * 0.45, Math.max(1.0, eyeRx * 0.36), 0, Math.PI * 2);
      ctx.arc(faceCx + eyeSpread - eyeRx * 0.25, faceCy - eyeRy * 0.45, Math.max(1.0, eyeRx * 0.36), 0, Math.PI * 2);
      ctx.fill();
      // Cheeky curved smile
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.8, sw * 0.032);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(faceCx, faceCy + eyeRy * 0.35, sw * 0.11, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // v2.8 Mirror Flip: Shimmering magic storybook mirror flash + swirling purple star-dust + glowing enchanted border (zero shadowBlur!)
    if (mirrored) {
      ctx.save();
      // Layered enchanted lavender-gold border glow
      roundRectPath(ctx, gx - 5, gy - 5, gridW + 10, gridH + 10, 10);
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(184, 130, 255, 0.34)';
      ctx.stroke();
      roundRectPath(ctx, gx - 2, gy - 2, gridW + 4, gridH + 4, 7);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e0b3ff';
      ctx.stroke();
      // Shimmering diagonal storybook mirror flash + bright midpoint shimmer during 3D card-flip intro
      if (mirrorIntro) {
        const ip = 1 - board.mirrorFlipIntroTimer / (board.mirrorFlipIntroMax || 0.62);
        const edgeProx = Math.max(0, 1 - Math.abs(Math.cos(ip * Math.PI)) / 0.32);
        if (edgeProx > 0.02) {
          ctx.save();
          roundRectPath(ctx, gx, gy, gridW, gridH, 5);
          ctx.clip();
          const midX = gx + gridW * 0.5;
          const beamW = Math.max(14, gridW * (0.14 + edgeProx * 0.24));
          const mGrad = ctx.createLinearGradient(midX - beamW, gy, midX + beamW, gy);
          mGrad.addColorStop(0, 'rgba(232, 196, 255, 0)');
          mGrad.addColorStop(0.5, `rgba(255, 250, 255, ${(0.78 * edgeProx).toFixed(3)})`);
          mGrad.addColorStop(1, 'rgba(232, 196, 255, 0)');
          ctx.fillStyle = mGrad;
          ctx.fillRect(midX - beamW, gy, beamW * 2, gridH);
          ctx.restore();
        }
      }
      if (board.mirrorSheenTimer > 0) {
        const sp = 1 - board.mirrorSheenTimer / (board.mirrorSheenMax || 0.65);
        ctx.save();
        roundRectPath(ctx, gx, gy, gridW, gridH, 5);
        ctx.clip();
        const sx = gx - gridW * 0.4 + sp * gridW * 1.8;
        ctx.fillStyle = 'rgba(255, 245, 255, 0.48)';
        ctx.beginPath();
        ctx.moveTo(sx, gy);
        ctx.lineTo(sx + gridW * 0.28, gy);
        ctx.lineTo(sx - gridW * 0.08, gy + gridH);
        ctx.lineTo(sx - gridW * 0.36, gy + gridH);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // Swirling purple & gold star-dust orbiting the enchanted frame
      const starN = currentQuality === 'low' ? 4 : 8;
      for (let s = 0; s < starN; s++) {
        const phase = (timeSec * 0.45 + s / starN) % 1;
        const perim = phase * 4;
        let sx = gx, sy = gy;
        if (perim < 1) { sx = gx + perim * gridW; sy = gy - 2; }
        else if (perim < 2) { sx = gx + gridW + 2; sy = gy + (perim - 1) * gridH; }
        else if (perim < 3) { sx = gx + (3 - perim) * gridW; sy = gy + gridH + 2; }
        else { sx = gx - 2; sy = gy + (4 - perim) * gridH; }
        drawStar(ctx, sx, sy, 5.2, 2.2, 4);
        ctx.fillStyle = s % 2 === 0 ? '#e6b8ff' : '#ffe45c';
        ctx.fill();
      }
      ctx.restore();
    }

    // 7. Bubble Shield: Large glossy iridescent bubble around wooden board; on hit squashes inward, flashes white, bounces away & pops into 10 floating soap bubbles!
    if (board.bubbleShield || player.shieldPopTimer > 0 || (board.bubblePopFx && board.bubblePopFx.timer > 0)) {
      const popFx = board.bubblePopFx && board.bubblePopFx.timer > 0 ? board.bubblePopFx : null;
      const pop = !!(popFx || player.shieldPopTimer > 0);
      const cx0 = fx + fw / 2;
      const cy0 = fy + fh / 2;
      ctx.save();
      if (pop) {
        const pp = popFx ? (1 - popFx.timer / popFx.maxTimer) : (1 - player.shieldPopTimer / 0.78);
        if (pp < 0.28) {
          // Beat 1-2: Bubble squashes inward, flashes white & bounces the attack away!
          const sq = Math.sin((pp / 0.28) * Math.PI);
          ctx.save();
          ctx.translate(cx0, cy0);
          ctx.scale(1 - sq * 0.10, 1 - sq * 0.05);
          ctx.translate(-cx0, -cy0);
          roundRectPath(ctx, fx - 4, fy - 4, fw + 8, fh + 8, 18);
          ctx.fillStyle = `rgba(255, 255, 255, ${0.42 * sq})`;
          ctx.fill();
          ctx.lineWidth = 6;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ctx.restore();
        }
        // Expanding white-cyan bounce-away ring
        ctx.globalAlpha = Math.max(0, 1 - pp);
        roundRectPath(ctx, fx - 4 - pp * 18, fy - 4 - pp * 18, fw + 8 + pp * 36, fh + 8 + pp * 36, 20);
        ctx.lineWidth = Math.max(1.5, 6 * (1 - pp));
        ctx.strokeStyle = '#fffbe0';
        ctx.stroke();
        // 10 floating iridescent soap bubbles drifting upward!
        const bubbles = popFx && popFx.bubbles ? popFx.bubbles : [];
        const bCols = ['rgba(130, 234, 255, 0.78)', 'rgba(255, 184, 238, 0.78)', 'rgba(255, 244, 168, 0.78)'];
        for (let k = 0; k < bubbles.length; k++) {
          const b = bubbles[k];
          const bx = fx + (b.x + b.vx * pp * 1.1) * fw;
          const by = fy + (b.y + b.vy * pp * 1.1) * fh;
          const br = b.r * (0.7 + pp * 0.45);
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(215, 248, 255, 0.25)';
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = bCols[b.hue % bCols.length];
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.ellipse(bx - br * 0.32, by - br * 0.32, br * 0.28, br * 0.16, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const exp = board.bubbleExpandTimer > 0
          ? 1 - board.bubbleExpandTimer / (board.bubbleExpandMax || 0.56)
          : 1;
        const scale = exp < 1 ? (0.45 + Math.sin(exp * Math.PI * 0.62) * 0.64) : (1 + Math.sin(timeSec * 3.2) * 0.01);
        ctx.translate(cx0, cy0);
        ctx.scale(scale, scale);
        ctx.translate(-cx0, -cy0);
        const bGrad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
        bGrad.addColorStop(0, 'rgba(130, 234, 255, 0.94)');
        bGrad.addColorStop(0.35, 'rgba(255, 180, 238, 0.94)');
        bGrad.addColorStop(0.7, 'rgba(255, 238, 152, 0.94)');
        bGrad.addColorStop(1, 'rgba(116, 228, 255, 0.96)');
        // Soft outer iridescent halo (layered stroke, zero shadowBlur!)
        roundRectPath(ctx, fx - 5, fy - 5, fw + 10, fh + 10, 18);
        ctx.lineWidth = 8;
        ctx.strokeStyle = 'rgba(116, 228, 255, 0.28)';
        ctx.stroke();
        roundRectPath(ctx, fx - 3, fy - 3, fw + 6, fh + 6, 16);
        ctx.fillStyle = 'rgba(165, 238, 255, 0.10)';
        ctx.fill();
        ctx.lineWidth = 4.2;
        ctx.strokeStyle = bGrad;
        ctx.stroke();
        // Specular soap-bubble sheen arc at top-left
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fx + 10, fy + 2);
        ctx.quadraticCurveTo(fx + fw * 0.25, fy - 3, fx + fw * 0.46, fy + 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3-Beat Arcade Punch: Bright Skill impact board-frame glow (layered crisp strokes, zero shadowBlur!)
    if (board.skillFrameGlow && board.skillFrameGlow.timer > 0) {
      const sfg = board.skillFrameGlow;
      const gp = sfg.timer / sfg.maxTimer; // 1 -> 0
      ctx.save();
      roundRectPath(ctx, fx - 4, fy - 4, fw + 8, fh + 8, 17);
      ctx.globalAlpha = gp * 0.45;
      ctx.lineWidth = 10;
      ctx.strokeStyle = sfg.colour || '#ffd94a';
      ctx.stroke();
      roundRectPath(ctx, fx - 2, fy - 2, fw + 4, fh + 4, 15);
      ctx.globalAlpha = gp * 0.88;
      ctx.lineWidth = 4;
      ctx.strokeStyle = sfg.accent || '#fffbe0';
      ctx.stroke();
      ctx.restore();
    }

    // Rescue Rainbow Flash
    if (player.rescueFlashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, player.rescueFlashTimer * 0.5);
      roundRectPath(ctx, gx, gy, gridW, gridH, 5);
      ctx.fillStyle = '#fff5ad';
      ctx.fill();
      ctx.restore();
    }

    // Glowing Vertical Bounce-Back Warning Bar beside the main wooden board (grey -> yellow -> red over ~2s)
    const pendingTotal = B.getPendingGarbageTotal(board);
    const barW = 9;
    const barX = Math.max(2, fx - barW - 3);
    const barY = gy + 4;
    const barH = gridH - 8;
    ctx.save();
    roundRectPath(ctx, barX, barY, barW, barH, 4.5);
    ctx.fillStyle = 'rgba(42, 24, 16, 0.45)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    if (pendingTotal > 0) {
      const head = board.pendingGarbage[0];
      const maxT = (head && head.maxTimer) || C.WARNING_DELAY_SEC || 2.0;
      const timerVal = head ? head.timer : 0;
      const progress = 1 - Math.max(0, Math.min(1, timerVal / maxT)); // 0 -> 1
      let fillCol = '#b8b0a8';
      let hiCol = '#ece6df';
      let glowCol = 'rgba(184, 176, 168, 0.65)';
      if (progress >= 0.68) {
        fillCol = '#ff4d63';
        hiCol = '#ffb3be';
        glowCol = `rgba(255, 77, 99, ${0.72 + 0.28 * Math.sin(timeSec * 14)})`;
      } else if (progress >= 0.34) {
        fillCol = '#ffd94a';
        hiCol = '#fff6b8';
        glowCol = 'rgba(255, 217, 74, 0.88)';
      }

      const maxRows = C.MAX_PENDING_GARBAGE || 4;
      const clamped = Math.min(maxRows, pendingTotal);
      const segGap = 3;
      const usableBarH = Math.max(24, barH - 22);
      const segH = Math.max(10, Math.floor((usableBarH - (maxRows - 1) * segGap) / maxRows));
      // Layered glow strokes strictly clamped inside the playfield frame (zero overflow!)
      for (let i = 0; i < clamped; i++) {
        const sy = Math.max(barY + 18, barY + barH - 3 - (i + 1) * segH - i * segGap);
        const drawH = Math.max(4, Math.min(segH, (barY + barH - 3) - sy));
        roundRectPath(ctx, barX, sy - 1, barW, drawH + 2, 4);
        ctx.fillStyle = glowCol;
        ctx.globalAlpha = progress >= 0.68 ? 0.36 : 0.24;
        ctx.fill();
        ctx.globalAlpha = 1;
        roundRectPath(ctx, barX + 1.5, sy, barW - 3, drawH, 3);
        ctx.fillStyle = fillCol;
        ctx.fill();
        ctx.fillStyle = hiCol;
        ctx.fillRect(barX + 2.5, sy + 2, 2, Math.max(2, drawH - 4));
      }

      // Crisp "+N" count badge & counter-ready hint strictly inside playfield frame bounds!
      const badgeY = Math.max(barY + 10, Math.min(barY + barH - 10, barY + barH - 6 - clamped * (segH + segGap) - 8));
      ctx.font = '900 10px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = OUTLINE;
      ctx.strokeText(`+${pendingTotal}`, barX + barW / 2, badgeY);
      ctx.fillStyle = fillCol;
      ctx.fillText(`+${pendingTotal}`, barX + barW / 2, badgeY);

      // Compact inside-frame incoming/counter pill pinned to top-left inside playfield (never overflows below frame!)
      const warnLabel = `⚠️ +${pendingTotal} · Clear to Counter!`;
      ctx.font = `900 ${Math.max(9.5, Math.round(cell * 0.42))}px system-ui, sans-serif`;
      const wt = Math.min(gridW - 10, ctx.measureText(warnLabel).width + 14);
      const wh = Math.max(16, Math.round(cell * 0.68));
      const wx = gx + (gridW - wt) / 2;
      const wy = gy + 5;
      roundRectPath(ctx, wx, wy, wt, wh, wh / 2);
      ctx.fillStyle = progress >= 0.68 ? 'rgba(186, 26, 48, 0.88)' : 'rgba(66, 38, 18, 0.84)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = fillCol;
      ctx.stroke();
      ctx.fillStyle = '#fffbe0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(warnLabel, wx + wt / 2, wy + wh / 2 + 0.5);
    }
    ctx.restore();

    // Crisp incoming-attack edge warning flash (layered translucent strokes, zero shadowBlur!)
    if (player.edgeFlashTimer > 0) {
      const fAlpha = Math.min(0.75, (player.edgeFlashTimer / C.EDGE_FLASH_SEC) * 0.85);
      ctx.save();
      roundRectPath(ctx, fx - 4, fy - 4, fw + 8, fh + 8, 17);
      ctx.lineWidth = 10;
      ctx.strokeStyle = `rgba(255, 84, 104, ${(fAlpha * 0.35).toFixed(3)})`;
      ctx.stroke();
      roundRectPath(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 14);
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = `rgba(255, 92, 108, ${fAlpha.toFixed(3)})`;
      ctx.stroke();
      ctx.restore();
    }

    // Inner grid crisp border
    roundRectPath(ctx, gx, gy, gridW, gridH, 5);
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Chunky bouncy arcade callouts ("DOUBLE!", "TRIPLE!", "STARLIGHT!", "COMBO x2/x3!")
    if (board.callouts && board.callouts.length) {
      for (let i = 0; i < board.callouts.length; i++) {
        const co = board.callouts[i];
        const life = 1 - co.timer / co.maxTimer; // 0 -> 1
        const popScale = life < 0.18 ? (0.6 + (life / 0.18) * 0.56) : (life < 0.34 ? (1.16 - ((life - 0.18) / 0.16) * 0.16) : 1.0);
        const alpha = life > 0.72 ? Math.max(0, 1 - (life - 0.72) / 0.28) : 1;
        // Anchor neatly near the clear zone, clamped away from top active spawn area
        const cy = gy + Math.max(cell * 4.5, Math.min(gridH - cell * 2.5, (co.row + 0.5) * cell)) - life * 24;
        const cx = gx + gridW / 2;
        const fontSize = Math.max(14, Math.min(24, Math.round(cell * (co.big ? 0.92 : 0.78))));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);
        ctx.font = `900 ${fontSize}px "Trebuchet MS", "Nunito", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = OUTLINE;
        ctx.strokeText(co.text, 0, 0);
        const tGrad = ctx.createLinearGradient(0, -fontSize * 0.5, 0, fontSize * 0.5);
        tGrad.addColorStop(0, co.accent || '#fffbe0');
        tGrad.addColorStop(1, co.colour || '#ffd94a');
        ctx.fillStyle = tGrad;
        ctx.fillText(co.text, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore(); // End zoomPunch transform
  }

  function drawMiniPiece(ctx, type, cx, cy, cellSize, rot) {
    const def = C.PIECES[type];
    if (!def) return;
    const offsets = def.rotations[((rot || 0) % 4 + 4) % 4];
    let minX = 99, maxX = -99, minY = 99, maxY = -99;
    for (let i = 0; i < offsets.length; i++) {
      if (offsets[i][0] < minX) minX = offsets[i][0];
      if (offsets[i][0] > maxX) maxX = offsets[i][0];
      if (offsets[i][1] < minY) minY = offsets[i][1];
      if (offsets[i][1] > maxY) maxY = offsets[i][1];
    }
    const pw = (maxX - minX + 1) * cellSize;
    const ph = (maxY - minY + 1) * cellSize;
    const ox = cx - pw / 2;
    const oy = cy - ph / 2;
    for (let i = 0; i < offsets.length; i++) {
      drawBlock(ctx, ox + (offsets[i][0] - minX) * cellSize, oy + (offsets[i][1] - minY) * cellSize, cellSize, def);
    }
  }

  function getPieceWidth(type) {
    const def = C.PIECES[type];
    if (!def) return 2;
    const offs = def.rotations[0];
    let minX = 99, maxX = -99;
    for (let i = 0; i < offs.length; i++) {
      if (offs[i][0] < minX) minX = offs[i][0];
      if (offs[i][0] > maxX) maxX = offs[i][0];
    }
    return maxX - minX + 1;
  }

  function drawGiftBox(ctx, cx, cy, size, widthClue, popScale, timeSec) {
    const sc = popScale || 1;
    const bx = -size / 2;
    const by = -size / 2;
    const bob = Math.sin((timeSec || 0) * 5.2) * 1.8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    // Glossy storybook gift box with bright red ribbon bow
    const gGrad = ctx.createLinearGradient(bx, by, bx + size, by + size);
    gGrad.addColorStop(0, '#fff0f6');
    gGrad.addColorStop(1, '#ffc2dc');
    roundRectPath(ctx, bx, by, size, size, 6);
    ctx.fillStyle = gGrad;
    ctx.fill();
    ctx.fillStyle = '#e83858';
    ctx.fillRect(-size * 0.12, by, size * 0.24, size);
    ctx.fillRect(bx, -size * 0.12, size, size * 0.24);
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    roundRectPath(ctx, bx, by, size, size, 6);
    ctx.stroke();

    // Big red ribbon bow perched on top
    ctx.fillStyle = '#ff3b5c';
    ctx.beginPath();
    ctx.ellipse(-size * 0.22, by - 1, size * 0.21, size * 0.13, -0.35, 0, Math.PI * 2);
    ctx.ellipse(size * 0.22, by - 1, size * 0.21, size * 0.13, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, by, size * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe052';
    ctx.fill();
    ctx.stroke();

    // Bobbing "?" sparkle badge on the box front
    ctx.font = `900 ${Math.max(10, Math.round(size * 0.48))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE;
    ctx.fillStyle = '#fffbe0';
    ctx.strokeText('?', 0, 1 + bob * 0.4);
    ctx.fillText('?', 0, 1 + bob * 0.4);

    if (widthClue > 0) {
      for (let i = 0; i < widthClue; i++) {
        const dx = (i - (widthClue - 1) / 2) * 8;
        drawStar(ctx, dx, by + size + 7, 3.8, 1.6, 4);
        ctx.fillStyle = '#ffe052';
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function renderNextQueue(canvas, player, timeSec, assets) {
    const info = prepCanvas(canvas);
    if (!info || !player || !player.board) return;
    const { ctx, w, h } = info;
    const board = player.board;
    const hasAnim = (board.mysteryRibbonPopTimer || 0) > 0 || (board.frostLockTimer || 0) > 0
      || !!(board.frostShatterFx && board.frostShatterFx.timer > 0)
      || (board.giggleTwistFx && board.giggleTwistFx.mode === 'next');
    const sig = `${w}x${h}_${board.nextQueue[0]}_${board.nextQueue[1]}_${board.nextQueue[2]}_${board.nextInitialRot || 0}_${board.mysteryRibbonRemaining || 0}_${board.mysteryRibbonKid ? 1 : 0}_${hasAnim ? 'A' : 'S'}`;
    if (!hasAnim && canvasDirtyCache.get(canvas) === sig) return;
    canvasDirtyCache.set(canvas, sig);

    ctx.clearRect(0, 0, w, h);

    const isHorizontal = w > h * 1.35;
    const slotW = w / 3;
    const slotH = h / 3;
    const cell = isHorizontal
      ? Math.max(6, Math.min(10, Math.floor(Math.min(slotW * 0.24, h * 0.30))))
      : Math.max(10, Math.min(16, Math.floor(Math.min(w * 0.27, slotH * 0.34))));
    const ribPopT = board.mysteryRibbonPopTimer > 0
      ? 1 - board.mysteryRibbonPopTimer / (board.mysteryRibbonPopMax || 0.58)
      : 1;
    const ribScale = ribPopT < 1
      ? (ribPopT < 0.35 ? 0.55 + (ribPopT / 0.35) * 0.65 : 1.2 - ((ribPopT - 0.35) / 0.65) * 0.2)
      : 1;
    const isFrozen = board.frostLockTimer > 0;

    for (let i = 0; i < 3; i++) {
      const type = board.nextQueue[i];
      if (!type) continue;
      const cx = isHorizontal ? slotW * (i + 0.5) : w / 2;
      const cy = isHorizontal ? h / 2 : slotH * (i + 0.5);
      // Frost Lock: NEXT pieces visibly shiver icy blue behind frosted glass!
      const shiverX = isFrozen ? Math.sin(timeSec * 44 + i * 2.1) * 2.2 : 0;
      const wrapped = i < (board.mysteryRibbonRemaining || 0);
      if (wrapped) {
        const clue = board.mysteryRibbonKid ? getPieceWidth(type) : 0;
        const dropOffY = ribPopT < 0.35 ? -(1 - ribPopT / 0.35) * 14 : 0;
        const boxSz = isHorizontal ? Math.min(slotW * 0.72, h * 0.72) : Math.min(w * 0.62, slotH * 0.62);
        drawGiftBox(ctx, cx + shiverX, cy + dropOffY - (clue ? 3 : 0), boxSz, clue, ribScale, timeSec);
        if (ribPopT < 0.85) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - ribPopT / 0.85);
          for (let s = 0; s < 4; s++) {
            const a = (s * Math.PI) / 2 + ribPopT * 2.5;
            drawStar(ctx, cx + Math.cos(a) * (12 + ribPopT * 14), cy + Math.sin(a) * (10 + ribPopT * 12), 4.5, 1.8, 4);
            ctx.fillStyle = s % 2 === 0 ? '#ff7096' : '#ffe45c';
            ctx.fill();
          }
          ctx.restore();
        }
      } else {
        const rot = i === 0 ? (board.nextInitialRot || 0) : 0;
        drawMiniPiece(ctx, type, cx + shiverX, cy, cell, rot);
      }
    }

    // Giggle Twist (Kid mode): cheeky dizzy stars swirling around top NEXT piece
    if (board.giggleTwistFx && board.giggleTwistFx.mode === 'next') {
      const gp = 1 - board.giggleTwistFx.timer / board.giggleTwistFx.maxTimer;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - gp * 0.8);
      for (let s = 0; s < 4; s++) {
        const a = gp * Math.PI * 4.5 + (s * Math.PI) / 2;
        drawStar(ctx, w / 2 + Math.cos(a) * 18, slotH * 0.5 + Math.sin(a) * 10, 5, 2, 4);
        ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#ff8ad4';
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Frost Lock: Frosty gust swirls over NEXT box as vfx_frost_icicles.webp slams shut around it!
    if (board.frostLockTimer > 0) {
      const maxT = board.frostLockMax || 4.0;
      const elapsed = Math.max(0, maxT - board.frostLockTimer);
      const slamIn = Math.min(1, elapsed / 0.22);
      const cover = slamIn;

      ctx.save();
      roundRectPath(ctx, 2, 2, w - 4, h - 4, 9);
      ctx.clip();
      const iceGrad = ctx.createLinearGradient(0, 0, w, h);
      iceGrad.addColorStop(0, board.frostLockKid ? 'rgba(175, 240, 255, 0.48)' : 'rgba(145, 228, 255, 0.72)');
      iceGrad.addColorStop(0.5, board.frostLockKid ? 'rgba(120, 218, 255, 0.40)' : 'rgba(92, 202, 255, 0.66)');
      iceGrad.addColorStop(1, board.frostLockKid ? 'rgba(195, 245, 255, 0.50)' : 'rgba(162, 236, 255, 0.76)');
      ctx.globalAlpha = cover;
      ctx.fillStyle = iceGrad;
      ctx.fillRect(0, 0, w, h);

      // Diagonal frosted glass sheen lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * 0.14);
      ctx.lineTo(w * 0.62, h * 0.34);
      ctx.moveTo(w * 0.26, h * 0.68);
      ctx.lineTo(w * 0.84, h * 0.86);
      ctx.stroke();

      // Glossy crystal-blue icicles (vfx_frost_icicles.webp) slamming shut around top & sides of NEXT box!
      const icicleImg = assets && assets.vfx_frost_icicles;
      if (icicleImg) {
        const dropY = -(1 - slamIn) * h * 0.35;
        ctx.drawImage(icicleImg, -3, dropY - 2, w + 6, h * 0.92);
      }

      // Drifting snowflakes
      const flkCount = currentQuality === 'low' ? 3 : 6;
      for (let f = 0; f < flkCount; f++) {
        const fx0 = ((f * 23 + Math.sin(timeSec * 2.6 + f) * 8) % (w - 10)) + 5;
        const fy0 = ((f * 29 + timeSec * 20) % (h - 10)) + 5;
        ctx.beginPath();
        ctx.arc(fx0, fy0, 2.2 + (f % 2), 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }

      // Swirling frosty gust ribbons during arrival
      if (board.frostWindFx && board.frostWindFx.timer > 0 && board.frostWindFx.timer <= board.frostWindFx.maxTimer) {
        const fp = 1 - board.frostWindFx.timer / board.frostWindFx.maxTimer;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - fp);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        for (let s = 0; s < 3; s++) {
          const sy = h * (0.20 + s * 0.28);
          ctx.beginPath();
          ctx.moveTo(w * (1.15 - fp * 1.5), sy);
          ctx.quadraticCurveTo(w * 0.5, sy - 11 + s * 6, w * (0.35 - fp * 1.1), sy + 5);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = cover;
      roundRectPath(ctx, 2, 2, w - 4, h - 4, 9);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#b8f3ff';
      ctx.stroke();
      ctx.restore();
    }

    // Frost Lock End: Ice shatters into sparkling crystal-blue shards!
    if (board.frostShatterFx && board.frostShatterFx.timer > 0) {
      const fs = board.frostShatterFx;
      const sp = 1 - fs.timer / fs.maxTimer; // 0 -> 1
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - sp);
      for (let i = 0; i < fs.shards.length; i++) {
        const sh = fs.shards[i];
        const sx = sh.x * w + sh.vx * sp;
        const sy = sh.y * h + sh.vy * sp + 110 * sp * sp;
        const sz = sh.size * (1 - sp * 0.35);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sh.rot + sh.vrot * sp);
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.65, 0);
        ctx.lineTo(0, sz * 0.9);
        ctx.lineTo(-sz * 0.55, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? '#a8ecff' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = '#2d7db3';
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function renderHoldPiece(canvas, holdType) {
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    const sig = `${w}x${h}_${holdType || ''}`;
    if (canvasDirtyCache.get(canvas) === sig) return;
    canvasDirtyCache.set(canvas, sig);
    ctx.clearRect(0, 0, w, h);
    if (!holdType) {
      // Subtle warm dotted HOLD hint box when empty
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(130, 82, 46, 0.34)';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, 5, 5, Math.max(8, w - 10), Math.max(8, h - 10), 6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(130, 82, 46, 0.42)';
      ctx.font = `800 ${Math.max(8, Math.min(10, Math.round(h * 0.22)))}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HOLD', w / 2, h / 2);
      ctx.restore();
      return;
    }
    const cell = Math.max(7, Math.min(12, Math.floor(Math.min(w, h) * 0.24)));
    drawMiniPiece(ctx, holdType, w / 2, h / 2, cell, 0);
  }

  function renderPetStage(canvas, player, assets, timeSec) {
    const info = prepCanvas(canvas);
    if (!info || !player) return;
    const isBusy = (player.petCastTimer || 0) > 0 || (player.petAtkTimer || 0) > 0
      || (player.petHopTimer || 0) > 0 || (player.petDanceTimer || 0) > 0 || (player.petRecoilTimer || 0) > 0;
    const qCfg = getQualityConfig();
    if (!isBusy && qCfg.petIdleStep > 1 && (renderFrameCounter % qCfg.petIdleStep) !== 0 && canvasDirtyCache.get(canvas) === `${info.w}x${info.h}_${player.petId}`) {
      return;
    }
    canvasDirtyCache.set(canvas, `${info.w}x${info.h}_${player.petId}`);
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);

    const pet = C.PETS[player.petId] || C.PETS.sparky;
    const isCasting = (player.petCastTimer || 0) > 0;
    const isDancing = (player.petDanceTimer || 0) > 0;
    const isRecoiling = (player.petRecoilTimer || 0) > 0;
    const danger = player.board ? B.getDangerLevel(player.board) : 'green';
    const isPanicking = danger === 'red' && !player.ko && !isCasting;
    const useAtk = isCasting || player.petAtkTimer > 0;
    const img = assets && (useAtk ? assets[`${pet.id}_atk`] : assets[`${pet.id}_idle`]) || (assets && assets[`${pet.id}_idle`]);

    // Gentle living idle breathing & periodic blink
    const breath = Math.sin(timeSec * 3.1);
    const blinkCycle = timeSec % 3.6;
    const isBlinking = !isCasting && !isPanicking && !player.ko && blinkCycle > 3.44;
    const bob = breath * 2.0;
    const hopProgress = player.petHopTimer > 0 ? player.petHopTimer / 0.55 : 0;
    const hop = hopProgress > 0 ? Math.sin(hopProgress * Math.PI) * 16 : 0;
    const danceSwing = isDancing ? Math.sin(timeSec * 16) * 0.14 : 0;
    const panicJitter = isPanicking ? Math.sin(timeSec * 34) * 2.6 : 0;
    const recoilX = isRecoiling ? Math.sin((player.petRecoilTimer / 0.55) * Math.PI) * 7 : 0;

    // Subtle head/body follow of the active falling piece horizontally!
    let followTilt = 0;
    if (player.board && player.board.active && !isCasting && !isDancing) {
      const pieceNorm = ((player.board.active.x + 1.5) / C.COLS) - 0.5; // -0.5..0.5
      followTilt = pieceNorm * 0.13;
    }

    const perchY = h - 12;
    const perchW = Math.min(w - 6, Math.max(66, w * 0.88));
    const perchX = (w - perchW) / 2;
    const spriteSize = Math.min(w * 0.86, h * 0.68);
    const sx = (w - spriteSize) / 2 + panicJitter + recoilX;
    const sy = perchY - spriteSize + 4 + bob - hop;

    ctx.save();
    // Cosy wooden perch shelf beneath the cheering Pet
    const pGrad = ctx.createLinearGradient(perchX, perchY - 4, perchX, perchY + 10);
    pGrad.addColorStop(0, '#e3a158');
    pGrad.addColorStop(0.55, '#b96d30');
    pGrad.addColorStop(1, '#87481c');
    roundRectPath(ctx, perchX, perchY - 3, perchW, 11, 5.5);
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    // Top highlight on wooden perch
    ctx.fillStyle = 'rgba(255, 236, 190, 0.55)';
    roundRectPath(ctx, perchX + 4, perchY - 1, perchW - 8, 2.5, 2);
    ctx.fill();

    // Soft pet shadow on perch (shrinks slightly during hop)
    const shScale = Math.max(0.55, 1 - hop / 32);
    ctx.fillStyle = 'rgba(76, 43, 26, 0.30)';
    ctx.beginPath();
    ctx.ellipse(w / 2, perchY + 1, Math.max(1, spriteSize * 0.32 * shScale), Math.max(1, 3.6 * shScale), 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft glowing Passive Bubble Shield around the Pet whenever armed!
    if (player.board && player.board.bubbleShield) {
      const pulse = (player.board.bubblePulseTimer || 0) > 0 ? Math.sin((player.board.bubblePulseTimer / 0.58) * Math.PI) * 5 : 0;
      const br = spriteSize * 0.52 + pulse;
      const bcx = w / 2;
      const bcy = sy + spriteSize * 0.50;
      ctx.save();
      ctx.beginPath();
      ctx.arc(bcx, bcy, br + 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(116, 228, 255, 0.32)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bcx, bcy, br, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(165, 238, 255, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 234, 255, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.ellipse(bcx - br * 0.38, bcy - br * 0.38, br * 0.22, br * 0.11, -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Cast-First glowing magic ring & charging sparkles behind Pet when casting! (zero shadowBlur!)
    if (isCasting) {
      const cp = Math.min(1, (player.petCastTimer || 0) / 0.52);
      const ringR = spriteSize * (0.42 + (1 - cp) * 0.14);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 217, 74, 0.34)';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(w / 2, sy + spriteSize * 0.52, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffe45c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(w / 2, sy + spriteSize * 0.52, ringR, 0, Math.PI * 2);
      ctx.stroke();
      for (let s = 0; s < 4; s++) {
        const a = timeSec * 9 + (s * Math.PI) / 2;
        drawStar(ctx, w / 2 + Math.cos(a) * spriteSize * 0.46, sy + spriteSize * 0.48 + Math.sin(a) * spriteSize * 0.36, 5.5, 2.2, 4);
        ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw living Pet with breathing squash/stretch, blinking, piece-follow tilt, cast lean, or dance!
    const castScale = isCasting ? 1.09 : 1.0;
    const scaleX = castScale * (1 - breath * 0.024) * (isRecoiling ? 0.92 : 1);
    const scaleY = castScale * (1 + breath * 0.028) * (isBlinking ? 0.94 : 1);
    const rot = (isCasting ? -0.11 : 0) + danceSwing + followTilt + (isRecoiling ? 0.16 : 0);

    ctx.save();
    ctx.translate(sx + spriteSize / 2, sy + spriteSize * 0.85);
    ctx.rotate(rot);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-(sx + spriteSize / 2), -(sy + spriteSize * 0.85));
    if (img) {
      ctx.drawImage(img, sx, sy, spriteSize, spriteSize);
    } else {
      ctx.font = `${Math.round(spriteSize * 0.65)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pet.badge, w / 2, sy + spriteSize / 2);
    }
    ctx.restore();

    // Cute panic sweat drop when stack climbs dangerously high!
    if (isPanicking) {
      const dropY = sy + spriteSize * 0.22 + ((timeSec * 22) % 8);
      const dropX = sx + spriteSize * 0.78;
      ctx.save();
      ctx.fillStyle = '#7adfff';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(dropX, dropY - 5);
      ctx.quadraticCurveTo(dropX + 5, dropY + 2, dropX, dropY + 5);
      ctx.quadraticCurveTo(dropX - 5, dropY + 2, dropX, dropY - 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Glowing Star Crown Bounty perched cleanly above Pet's head (layered halo, zero shadowBlur!)
    if (player.hasStarCrown && !player.ko) {
      const crownY = Math.max(24, sy + spriteSize * 0.08 + Math.sin(timeSec * 5.2) * 1.8);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, crownY, Math.max(12, spriteSize * 0.18), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 217, 74, 0.32)';
      ctx.fill();
      ctx.font = `${Math.max(18, Math.round(spriteSize * 0.30))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑', w / 2, crownY);
      ctx.restore();
    }

    // Cheeky white flag on KO
    if (player.whiteFlag || player.ko) {
      const fx = sx + spriteSize * 0.72;
      const fy = sy + spriteSize * 0.28;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(fx, fy + 16);
      ctx.lineTo(fx, fy - 4);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(fx, fy - 4);
      ctx.lineTo(fx + 14, fy + 1 + Math.sin(timeSec * 8) * 2);
      ctx.lineTo(fx, fy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Cheer speech bubble clamped inside top of Pet canvas
    const bubbleText = player.petBubble;
    if (bubbleText && player.petBubbleTimer > 0) {
      ctx.font = '800 11px "Trebuchet MS", "Nunito", sans-serif';
      const tw = ctx.measureText(bubbleText).width;
      const bw = Math.min(w - 4, Math.max(46, tw + 14));
      const bh = 22;
      const bx = Math.max(2, Math.min(w - bw - 2, (w - bw) / 2));
      const by = Math.max(2, sy - bh - (player.hasStarCrown ? 8 : 4));

      roundRectPath(ctx, bx, by, bw, bh, 9);
      ctx.fillStyle = '#fff9e6';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      ctx.fillStyle = OUTLINE;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bubbleText, bx + bw / 2, by + bh / 2 + 0.5, bw - 8);
    }
    ctx.restore();
  }

  function renderRivalBoard(canvas, player, timeSec, rivalIndex) {
    const info = prepCanvas(canvas);
    if (!info || !player || !player.board) return;
    const qCfg = getQualityConfig();
    const idx = rivalIndex || 0;
    const board = player.board;
    const hasFx = !!(
      (board.dragonBlastFx && board.dragonBlastFx.timer > 0) ||
      board.thunderFlashTimer > 0 ||
      board.slimeSplatTimer > 0 ||
      player.rescueFlashTimer > 0 ||
      (player.hitShakeTimer || 0) > 0 ||
      (player.edgeFlashTimer || 0) > 0
    );
    const lastState = canvasDirtyCache.get(canvas);
    if (lastState && lastState.w === info.w && lastState.h === info.h && !hasFx) {
      if ((renderFrameCounter + idx) % qCfg.rivalStep !== 0) return;
      const quickSig = `${player.ko ? 1 : 0}_${board.piecesPlaced || 0}_${board.linesClearedTotal || 0}_${board.active ? `${board.active.x},${board.active.y},${board.active.rot}` : 'n'}_${board.bubbleShield ? 1 : 0}_${board.frostLockTimer > 0 ? 1 : 0}_${board.mirrorFlipTimer > 0 ? 1 : 0}`;
      if (lastState.sig === quickSig && !player.remoteSilhouette) return;
      lastState.sig = quickSig;
    } else {
      canvasDirtyCache.set(canvas, { w: info.w, h: info.h, sig: '' });
    }
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);

    const sil = player.remoteSilhouette || B.getSilhouette(player.board);
    const pad = 3;
    const cell = Math.max(2, Math.min((w - pad * 2) / C.COLS, (h - pad * 2) / C.VISIBLE_ROWS));
    const gw = cell * C.COLS;
    const gh = cell * C.VISIBLE_ROWS;
    const shakeX = (player.hitShakeTimer || 0) > 0 ? Math.sin(timeSec * 56) * 3.2 * Math.min(1, player.hitShakeTimer / 0.35) : 0;
    const shakeY = (player.hitShakeTimer || 0) > 0 ? Math.cos(timeSec * 48) * 2.0 * Math.min(1, player.hitShakeTimer / 0.35) : 0;
    const ox = (w - gw) / 2 + shakeX;
    const oy = (h - gh) / 2 + shakeY;

    roundRectPath(ctx, ox - 2, oy - 2, gw + 4, gh + 4, 4);
    ctx.fillStyle = '#231a30';
    ctx.fill();

    for (let vy = 0; vy < C.VISIBLE_ROWS; vy++) {
      const base = vy * C.COLS;
      for (let x = 0; x < C.COLS; x++) {
        const code = sil[base + x];
        if (!code) continue;
        const st = C.CODE_TO_STYLE[code] || C.GARBAGE_STYLE;
        ctx.fillStyle = st.fill;
        ctx.fillRect(ox + x * cell + 0.3, oy + vy * cell + 0.3, Math.max(1.2, cell - 0.6), Math.max(1.2, cell - 0.6));
      }
    }

    if (board.dragonBlastFx && board.dragonBlastFx.timer > 0) {
      const mp = 1 - board.dragonBlastFx.timer / board.dragonBlastFx.maxTimer;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - mp);
      ctx.fillStyle = 'rgba(255, 138, 71, 0.52)';
      ctx.fillRect(ox, oy, gw, gh);
      ctx.beginPath();
      ctx.arc(ox + gw * 0.5, oy + gh * 0.55, gw * (0.22 + mp * 0.55), 0, Math.PI * 2);
      ctx.strokeStyle = '#ffe45c';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
    if ((player.edgeFlashTimer || 0) > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, (player.edgeFlashTimer / C.EDGE_FLASH_SEC) * 0.9);
      ctx.fillStyle = 'rgba(255, 250, 210, 0.32)';
      ctx.fillRect(ox, oy, gw, gh);
      ctx.strokeStyle = '#ffe45c';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(ox, oy, gw, gh);
      ctx.restore();
    }
    if (board.thunderFlashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, board.thunderFlashTimer * 1.2);
      ctx.strokeStyle = '#ffe45c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ox + gw * 0.55, oy);
      ctx.lineTo(ox + gw * 0.35, oy + gh * 0.45);
      ctx.lineTo(ox + gw * 0.65, oy + gh * 0.52);
      ctx.lineTo(ox + gw * 0.42, oy + gh);
      ctx.stroke();
      ctx.restore();
    }
    if (board.slimeSplatTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = board.slimeColour || '#6ce058';
      ctx.beginPath();
      ctx.arc(ox + gw * (board.slimeCorner === 'left' ? 0.3 : 0.7), oy + gh * 0.32, gw * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (board.frostLockTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#8ce2ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox, oy, gw, gh);
      ctx.restore();
    }
    if (board.mirrorFlipTimer > 0 || board.mirrorSheenTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#d39bff';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox, oy, gw, gh);
      ctx.restore();
    }
    if (board.bubbleShield) {
      ctx.save();
      ctx.strokeStyle = '#74e4ff';
      ctx.lineWidth = 2;
      roundRectPath(ctx, ox - 1, oy - 1, gw + 2, gh + 2, 4);
      ctx.stroke();
      ctx.restore();
    }

    if (player.ko) {
      ctx.fillStyle = 'rgba(30, 18, 36, 0.62)';
      ctx.fillRect(ox, oy, gw, gh);
      ctx.fillStyle = '#fff9e6';
      ctx.font = `800 ${Math.max(10, Math.round(gw * 0.25))}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🏳️ KO!', ox + gw / 2, oy + gh / 2);
    } else if (player.rescueFlashTimer > 0) {
      ctx.fillStyle = `rgba(255, 240, 140, ${0.35 + 0.25 * Math.sin(timeSec * 14)})`;
      ctx.fillRect(ox, oy, gw, gh);
    }
  }

  function renderSpellArcs(canvas, spellArcs, impactBursts, flyingCoins, anchors, timeSec, extraFx) {
    const hasAny = Boolean(
      (spellArcs && spellArcs.length) ||
      (impactBursts && impactBursts.length) ||
      (flyingCoins && flyingCoins.length) ||
      (extraFx && extraFx.bossDamagePopups && extraFx.bossDamagePopups.length) ||
      (extraFx && extraFx.bossSplashParticles && extraFx.bossSplashParticles.length) ||
      (extraFx && (extraFx.bossImpactFlash || 0) > 0) ||
      (extraFx && extraFx.victoryConfetti && extraFx.victoryConfetti.length)
    );
    if (!hasAny) {
      if (canvasDirtyCache.get(canvas) === 'empty') return;
      const info = prepCanvas(canvas);
      if (info) info.ctx.clearRect(0, 0, info.w, info.h);
      canvasDirtyCache.set(canvas, 'empty');
      return;
    }
    canvasDirtyCache.set(canvas, 'active');
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);
    if (!anchors) return;

    // 1. Brighter curved flying spell arcs & Slime King lobbed turquoise slime blobs
    if (spellArcs && spellArcs.length) {
      for (let i = 0; i < spellArcs.length; i++) {
        const arc = spellArcs[i];
        if (arc.timer < 0) continue; // Cast-First lead time: Pet strikes casting pose before spell launches!
        const from = anchors[arc.fromId];
        const to = anchors[arc.toId];
        if (!from || !to) continue;

        const t = Math.max(0, Math.min(1, arc.timer / arc.duration));
        const isSlimeBlob = arc.kind === 'slime_blob';
        const isThrownBlock = arc.kind === 'boss_thrown_block';
        const isBossStrike = arc.kind === 'player_boss_strike';
        const horizSpan = Math.abs(to.x - from.x);
        const curveSwing = arc.isBoomerang
          ? (from.x <= to.x ? -118 : 118)
          : (isThrownBlock
            ? (arc.spread || 0) + (from.x <= to.x ? 34 : -34)
            : (isSlimeBlob ? (from.x <= to.x ? 26 : -26) : (horizSpan < 80 ? -96 : (from.x <= to.x ? -42 : 42))));
        const midX = (from.x + to.x) / 2 + curveSwing;
        const midY = isThrownBlock
          ? (Math.min(from.y, to.y) - 68)
          : (isSlimeBlob ? (Math.min(from.y, to.y) - 24) : (Math.min(from.y, to.y) - (arc.isBoomerang ? 84 : 58)));

        const pointAt = (u) => {
          const inv = 1 - u;
          return {
            x: inv * inv * from.x + 2 * inv * u * midX + u * u * to.x,
            y: inv * inv * from.y + 2 * inv * u * midY + u * u * to.y,
          };
        };

        ctx.save();
        if (isThrownBlock) {
          // Tumbling colourful random block hurled from the Boss onto the player's board!
          const cur = pointAt(t);
          const bCol = arc.blockColour || arc.colour || '#ff9d47';
          for (let d = 1; d <= 4; d++) {
            const dp = pointAt(Math.max(0, t - d * 0.055));
            ctx.beginPath();
            ctx.arc(dp.x, dp.y, Math.max(2.5, 7.5 - d * 1.3), 0, Math.PI * 2);
            ctx.fillStyle = arc.colour || '#ffd94a';
            ctx.globalAlpha = Math.max(0.12, 0.72 - d * 0.14);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          const bScale = 0.85 + Math.sin(t * Math.PI) * 0.42;
          const size = 20 * bScale;
          ctx.translate(cur.x, cur.y);
          ctx.rotate((arc.rot || 0) + (arc.vrot || 10) * arc.timer);
          roundRectPath(ctx, -size * 0.62, -size * 0.62, size * 1.24, size * 1.24, 6);
          ctx.fillStyle = 'rgba(255, 240, 160, 0.36)';
          ctx.fill();
          roundRectPath(ctx, -size / 2, -size / 2, size, size, 4.5);
          ctx.fillStyle = bCol;
          ctx.fill();
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
          roundRectPath(ctx, -size * 0.34, -size * 0.34, size * 0.56, size * 0.24, 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
          ctx.fill();
          ctx.restore();
          continue;
        }
        if (isBossStrike) {
          // Bright player line-clear energy strike slamming into the Boss!
          const cur = pointAt(t);
          ctx.lineCap = 'round';
          for (let s = 0; s < 7; s++) {
            const u0 = Math.max(0, t - (s + 1) * 0.055);
            const u1 = Math.max(0, t - s * 0.055);
            const p0 = pointAt(u0);
            const p1 = pointAt(u1);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = arc.colour || '#ffd94a';
            ctx.globalAlpha = Math.max(0, (1 - s / 7) * 0.92);
            ctx.lineWidth = Math.max(3, 13 - s * 1.4);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = '#ffffff';
            ctx.globalAlpha = Math.max(0, (1 - s / 7) * 0.85);
            ctx.lineWidth = Math.max(1.5, 5.5 - s * 0.6);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          drawStar(ctx, cur.x, cur.y, 16, 7.5, 5);
          ctx.fillStyle = '#ffe45c';
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
          ctx.restore();
          continue;
        }
        if (isSlimeBlob) {
          // Glowing turquoise slime blob lobbed straight down from Slime King!
          const cur = pointAt(t);
          for (let d = 1; d <= 5; d++) {
            const dp = pointAt(Math.max(0, t - d * 0.065));
            ctx.beginPath();
            ctx.arc(dp.x + Math.sin(timeSec * 14 + d) * 4, dp.y, Math.max(2.5, 9 - d * 1.4), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(77, 230, 200, 0.72)';
            ctx.fill();
          }
          const wob = Math.sin(timeSec * 18 + i) * 2.4;
          // Soft outer slime halo (zero shadowBlur!)
          ctx.beginPath();
          ctx.ellipse(cur.x, cur.y, 21 + wob, 18.5 - wob * 0.6, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(77, 230, 200, 0.34)';
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(cur.x, cur.y, 16 + wob, 13.5 - wob * 0.6, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#4de6c8';
          ctx.fill();
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.beginPath();
          ctx.ellipse(cur.x - 5, cur.y - 4, 4.5, 2.4, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        // Bright double-core glowing trail segments
        ctx.lineCap = 'round';
        for (let s = 0; s < 8; s++) {
          const u0 = Math.max(0, t - (s + 1) * 0.048);
          const u1 = Math.max(0, t - s * 0.048);
          const p0 = pointAt(u0);
          const p1 = pointAt(u1);
          // Outer bright colour halo
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = arc.colour || '#ffd94a';
          ctx.globalAlpha = Math.max(0, (1 - s / 8) * 0.92);
          ctx.lineWidth = Math.max(3, 14 - s * 1.5);
          ctx.stroke();
          // Inner sparkling cream-white core
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = '#fffbe0';
          ctx.globalAlpha = Math.max(0, (1 - s / 8) * 0.85);
          ctx.lineWidth = Math.max(1.5, 6 - s * 0.65);
          ctx.stroke();
        }

        // Main projectile orb + icon (extra bold coloured Skill Orb for 2-4P Mischief Skills, zero shadowBlur!)
        const cur = pointAt(t);
        const orbR = arc.isSkillOrb ? 21 : 16.5;
        ctx.globalAlpha = 1;
        // Layered outer glow halo
        ctx.beginPath();
        ctx.arc(cur.x, cur.y, orbR + 6, 0, Math.PI * 2);
        ctx.fillStyle = arc.colour || '#ffd94a';
        ctx.globalAlpha = 0.35;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(cur.x, cur.y, orbR, 0, Math.PI * 2);
        ctx.fillStyle = arc.isSkillOrb ? (arc.colour || '#ff8a47') : '#fff9e6';
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
        if (arc.isSkillOrb) {
          ctx.beginPath();
          ctx.arc(cur.x, cur.y, orbR - 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#fff9e6';
          ctx.fill();
        }

        ctx.font = arc.isSkillOrb ? '20px sans-serif' : '17px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(arc.icon || '✨', cur.x, cur.y + 1);

        // Trailing sparkles
        for (let k = 0; k < 4; k++) {
          const sp = pointAt(Math.max(0, t - 0.05 * (k + 1)));
          drawStar(ctx, sp.x + Math.sin(timeSec * 14 + k * 2) * 8, sp.y + Math.cos(timeSec * 14 + k * 2) * 8, 5.2, 2.0, 4);
          ctx.fillStyle = k % 2 === 0 ? '#ffe45c' : '#ffffff';
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 2. Playful starburst impact bursts on target arrival (bold comic burst on rival mini-boards!)
    if (impactBursts && impactBursts.length) {
      const burstImg = extraFx && extraFx.assets && extraFx.assets.vfx_comic_burst;
      for (let i = 0; i < impactBursts.length; i++) {
        const b = impactBursts[i];
        const pt = anchors[b.targetId];
        if (!pt) continue;
        const t = Math.max(0, Math.min(1, b.timer / b.duration));
        const alpha = Math.max(0, 1 - t);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (b.isSkillOrb && burstImg) {
          const bs = (52 + t * 28);
          ctx.drawImage(burstImg, pt.x - bs / 2, pt.y - bs / 2, bs, bs);
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, (b.isSkillOrb ? 14 : 10) + t * (b.isSkillOrb ? 42 : 34), 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1.5, 5.5 * (1 - t));
        ctx.strokeStyle = b.colour || '#ffd94a';
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + t * 0.9;
          const dist = 10 + t * (b.isSkillOrb ? 38 : 32);
          drawStar(ctx, pt.x + Math.cos(a) * dist, pt.y + Math.sin(a) * dist, 6.5 * (1 - t * 0.4), 2.5, 4);
          ctx.fillStyle = k % 2 === 0 ? '#ffe45c' : (b.colour || '#ff8a47');
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 3. Shiny gold coins flying out of cleared lines into the Match Coin pouch
    if (flyingCoins && flyingCoins.length && anchors.boardRect && anchors.coinPouch) {
      const br = anchors.boardRect;
      const pouch = anchors.coinPouch;
      for (let i = 0; i < flyingCoins.length; i++) {
        const fc = flyingCoins[i];
        if (fc.timer < 0) continue;
        const t = Math.max(0, Math.min(1, fc.timer / fc.duration));
        const ease = 1 - Math.pow(1 - t, 2.2);
        const startX = br.x + br.w * (0.5 + (fc.colOffset || 0));
        const startY = br.y + br.h * Math.max(0.15, Math.min(0.92, (fc.row + 0.5) / C.VISIBLE_ROWS));
        const ctrlX = (startX + pouch.x) / 2 + (fc.colOffset >= 0 ? 32 : -32);
        const ctrlY = Math.min(startY, pouch.y) - 46;
        const inv = 1 - ease;
        const cx = inv * inv * startX + 2 * inv * ease * ctrlX + ease * ease * pouch.x;
        const cy = inv * inv * startY + 2 * inv * ease * ctrlY + ease * ease * pouch.y;
        const scale = t > 0.85 ? 1 - (t - 0.85) * 2.5 : 1;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(Math.max(0.4, scale), Math.max(0.4, scale));
        ctx.beginPath();
        ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 210, 60, 0.32)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd94a';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#c47a00';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath();
        ctx.arc(-2.5, -2.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. Boss Hit Impact Ring + Starburst & themed splash droplets!
    const bossPt = anchors.boss;
    if (extraFx && (extraFx.bossImpactFlash || 0) > 0 && bossPt) {
      const fProg = 1 - Math.max(0, Math.min(1, extraFx.bossImpactFlash / 0.36));
      const alpha = Math.max(0, 1 - fProg);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(bossPt.x, bossPt.y, 18 + fProg * 52, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2, 7 * (1 - fProg));
      ctx.strokeStyle = '#ffe45c';
      ctx.stroke();
      const burstImg = extraFx.assets && extraFx.assets.vfx_comic_burst;
      if (burstImg) {
        const bs = 56 + fProg * 36;
        ctx.drawImage(burstImg, bossPt.x - bs / 2, bossPt.y - bs / 2, bs, bs);
      } else {
        drawStar(ctx, bossPt.x, bossPt.y, 28 + fProg * 18, 12 + fProg * 6, 8);
        ctx.fillStyle = '#fff5b8';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }
      ctx.restore();
    }
    if (extraFx && extraFx.bossSplashParticles && extraFx.bossSplashParticles.length && bossPt) {
      ctx.save();
      for (let i = 0; i < extraFx.bossSplashParticles.length; i++) {
        const sp = extraFx.bossSplashParticles[i];
        const t = Math.max(0, Math.min(1, sp.timer / sp.duration));
        const px = bossPt.x + sp.vx * sp.timer;
        const py = bossPt.y + sp.vy * sp.timer + 120 * sp.timer * sp.timer;
        const rr = Math.max(2.0, sp.r * (1 - t * 0.35));
        ctx.globalAlpha = Math.max(0, 1 - t);
        if (sp.isStar) {
          drawStar(ctx, px, py, rr * 1.45, rr * 0.65, 5);
          ctx.fillStyle = sp.colour || '#ffe45c';
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
          continue;
        }
        ctx.beginPath();
        ctx.arc(px, py, rr + 1.5, 0, Math.PI * 2);
        ctx.fillStyle = OUTLINE;
        ctx.fill();
      }
      for (let i = 0; i < extraFx.bossSplashParticles.length; i++) {
        const sp = extraFx.bossSplashParticles[i];
        if (sp.isStar) continue;
        const t = Math.max(0, Math.min(1, sp.timer / sp.duration));
        const px = bossPt.x + sp.vx * sp.timer;
        const py = bossPt.y + sp.vy * sp.timer + 120 * sp.timer * sp.timer;
        const rr = Math.max(2.0, sp.r * (1 - t * 0.35));
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, Math.PI * 2);
        ctx.fillStyle = sp.colour || '#4de6c8';
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Chunky floating Boss damage numbers ("-10!", "-25!") nudged cleanly clear of "Slime King", "HP 72 / 160" & "x2 DMG"!
    const hpPt = anchors.bossHp || bossPt;
    if (extraFx && extraFx.bossDamagePopups && extraFx.bossDamagePopups.length && hpPt) {
      const isMobile = w < 900;
      for (let i = 0; i < extraFx.bossDamagePopups.length; i++) {
        const dp = extraFx.bossDamagePopups[i];
        const t = Math.max(0, Math.min(1, dp.timer / dp.duration));
        const popScale = t < 0.16 ? 0.55 + (t / 0.16) * 0.65 : (t < 0.32 ? 1.2 - ((t - 0.16) / 0.16) * 0.2 : 1.0);
        const alpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
        // On mobile portrait, float neatly above-right of the HP bar (clear of "Slime King", "HP 72 / 160", and "x2 DMG" below!)
        // On desktop, float cleanly to the upper-right of Slime King's sprite — 100% clear of "Slime King" title & HP bar!
        const mobileBaseX = (hpPt.right != null ? hpPt.right - 6 : hpPt.x + 56);
        const desktopBaseX = bossPt ? Math.min(w - 34, bossPt.x + 76) : (hpPt.right != null ? hpPt.right - 18 : hpPt.x + 68);
        const desktopBaseY = bossPt ? Math.max(58, bossPt.y - 26) : Math.max(58, hpPt.y - 64);
        const px = isMobile
          ? Math.min(w - 28, mobileBaseX + (dp.dx || 0) * 0.2)
          : desktopBaseX + (dp.dx || 0) * 0.2;
        const py = isMobile
          ? Math.max(36, hpPt.y - 14 - t * 18)
          : Math.max(54, desktopBaseY - t * 20);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(px, py);
        ctx.scale(popScale, popScale);
        const fSize = dp.big ? (isMobile ? 20 : 24) : 18;
        ctx.font = `900 ${fSize}px "Trebuchet MS", "Nunito", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = OUTLINE;
        ctx.strokeText(dp.text, 0, 0);
        ctx.fillStyle = dp.colour || '#ffe45c';
        ctx.fillText(dp.text, 0, 0);
        ctx.restore();
      }
    }

    // 6. Victory Pop stars & colourful confetti burst when Slime King is defeated
    if (extraFx && extraFx.victoryConfetti && extraFx.victoryConfetti.length) {
      const origin = bossPt || { x: w / 2, y: h * 0.22 };
      for (let i = 0; i < extraFx.victoryConfetti.length; i++) {
        const cf = extraFx.victoryConfetti[i];
        const t = Math.max(0, Math.min(1, cf.timer / cf.duration));
        const px = origin.x + cf.vx * cf.timer;
        const py = origin.y + cf.vy * cf.timer + 110 * cf.timer * cf.timer;
        ctx.save();
        ctx.globalAlpha = t > 0.75 ? Math.max(0, 1 - (t - 0.75) / 0.25) : 1;
        ctx.translate(px, py);
        ctx.rotate(cf.rot + cf.vrot * cf.timer);
        ctx.fillStyle = cf.colour;
        if (cf.isStar) {
          drawStar(ctx, 0, 0, cf.size, cf.size * 0.45, 5);
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        } else {
          ctx.fillRect(-cf.size * 0.5, -cf.size * 0.3, cf.size, cf.size * 0.6);
        }
        ctx.restore();
      }
    }
  }

  function renderSkillCutIn(canvas, match, localId, assets, timeSec) {
    if (!match || !match.cutIns || !match.cutIns.length) {
      if (canvasDirtyCache.get(canvas) === 'empty') return;
      const info = prepCanvas(canvas);
      if (info) info.ctx.clearRect(0, 0, info.w, info.h);
      canvasDirtyCache.set(canvas, 'empty');
      return;
    }
    canvasDirtyCache.set(canvas, 'active');
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);

    // Pick the most recent cut-in relevant to the local player (prioritise Boss Skill Pop-Out, then Pet Ultimate!)
    let cutIn = null;
    for (let i = match.cutIns.length - 1; i >= 0; i--) {
      const c = match.cutIns[i];
      if (c.kind === 'boss_skill') {
        cutIn = c;
        break;
      }
    }
    if (!cutIn) {
      for (let i = match.cutIns.length - 1; i >= 0; i--) {
        const c = match.cutIns[i];
        if (c.kind === 'pet_ultimate' && (c.casterId === localId || match.mode === 'coop_boss')) {
          cutIn = c;
          break;
        }
      }
    }
    if (!cutIn) {
      for (let i = match.cutIns.length - 1; i >= 0; i--) {
        const c = match.cutIns[i];
        if (c.casterId === localId || c.targetId === localId || match.mode === 'coop_boss') {
          cutIn = c;
          break;
        }
      }
    }
    if (!cutIn) return;

    // Dramatic Centre-Screen Pet Ultimate Showcase (unique themed FX per Pet!)
    if (cutIn.kind === 'pet_ultimate') {
      const t = Math.max(0, Math.min(1, cutIn.timer / Math.max(0.1, cutIn.duration)));
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = t > 0.78 ? Math.max(0, 1 - (t - 0.78) / 0.22) : 1;
      const alpha = fadeIn * fadeOut;
      const isDesktop = w >= 900;
      const cx = w * 0.5;
      const cy = isDesktop ? h * 0.45 : h * 0.42;
      const popRaw = Math.min(1, t / 0.24);
      const springScale = popRaw < 1
        ? 0.45 + 0.68 * Math.sin(popRaw * Math.PI * 0.68)
        : 1.0 + Math.sin(t * 22) * 0.035;
      const accent = cutIn.colour || '#ff7b3b';
      const petId = cutIn.petId || 'sparky';

      ctx.save();
      ctx.globalAlpha = alpha;

      // Warm golden-tinted radial focus backdrop
      const bgGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, Math.max(w, h) * 0.55);
      bgGrad.addColorStop(0, 'rgba(56, 32, 16, 0.50)');
      bgGrad.addColorStop(0.65, 'rgba(32, 20, 44, 0.28)');
      bgGrad.addColorStop(1, 'rgba(20, 14, 30, 0.05)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Spinning hero starburst rays
      ctx.save();
      ctx.translate(cx, cy - 14);
      ctx.rotate(-t * 1.4);
      const rayCount = 14;
      const rayOuter = isDesktop ? 230 : Math.min(w * 0.52, 190);
      for (let r = 0; r < rayCount; r++) {
        const a0 = (r / rayCount) * Math.PI * 2;
        const a1 = a0 + (Math.PI / rayCount) * 0.82;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rayOuter, a0, a1);
        ctx.closePath();
        ctx.fillStyle = r % 2 === 0 ? accent : '#ffe45c';
        ctx.globalAlpha = alpha * (r % 2 === 0 ? 0.38 : 0.30);
        ctx.fill();
      }
      ctx.restore();

      // Pet-specific signature elemental FX rings behind/around the medallion!
      ctx.save();
      ctx.translate(cx, cy - 14);
      if (petId === 'rexy') {
        // Emerald Dino Stomp seismic shockwave rings!
        for (let k = 0; k < 3; k++) {
          const rp = (t * 1.5 + k * 0.33) % 1;
          ctx.beginPath();
          ctx.arc(0, 0, 72 + rp * (isDesktop ? 130 : 105), 0, Math.PI * 2);
          ctx.lineWidth = Math.max(2, 8 * (1 - rp));
          ctx.strokeStyle = k % 2 === 0 ? '#63d46d' : '#ffe45c';
          ctx.globalAlpha = alpha * (1 - rp) * 0.85;
          ctx.stroke();
        }
      } else if (petId === 'bloop') {
        // Sparkling Royal Surge bubbles & aqua splash rings!
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + t * 2.2;
          const dist = (isDesktop ? 98 : 80) + Math.sin(t * 10 + k) * 24 + t * 38;
          const br = 9 + (k % 3) * 5;
          const bx = Math.cos(ang) * dist;
          const by = Math.sin(ang) * dist * 0.82;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fillStyle = k % 2 === 0 ? 'rgba(130, 232, 255, 0.55)' : 'rgba(255, 228, 92, 0.45)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.25, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }
      } else if (petId === 'sparky') {
        // Fiery Dragon Nova flame orbs & ember ring!
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 + t * 3.2;
          const dist = (isDesktop ? 105 : 86) + t * 44;
          const fx = Math.cos(ang) * dist;
          const fy = Math.sin(ang) * dist * 0.84;
          ctx.beginPath();
          ctx.arc(fx, fy, 11 - (k % 3) * 2, 0, Math.PI * 2);
          ctx.fillStyle = k % 2 === 0 ? '#ff6a2b' : '#ffe45c';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        }
      } else {
        // Mocha Starlight Fix: orbiting golden star shower!
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 - t * 2.8;
          const dist = (isDesktop ? 114 : 92) + Math.sin(t * 14 + k) * 14;
          drawStar(ctx, Math.cos(ang) * dist, Math.sin(ang) * dist * 0.82, 13, 5.5, 5);
          ctx.fillStyle = k % 2 === 0 ? '#ffe45c' : '#fff8d6';
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        }
      }
      ctx.restore();

      // Golden glowing Pet Medallion
      ctx.save();
      ctx.translate(cx, cy - 16);
      ctx.scale(springScale, springScale);
      const medR = isDesktop ? 98 : 80;
      ctx.beginPath();
      ctx.arc(0, 0, medR + 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe45c';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      const medGrad = ctx.createRadialGradient(0, -12, 10, 0, 0, medR);
      medGrad.addColorStop(0, '#ffffff');
      medGrad.addColorStop(0.65, '#fff5cc');
      medGrad.addColorStop(1, accent);
      ctx.beginPath();
      ctx.arc(0, 0, medR, 0, Math.PI * 2);
      ctx.fillStyle = medGrad;
      ctx.fill();

      // Huge Pet Attack Sprite popping out!
      const petAtkImg = assets && (assets[`${petId}_atk`] || assets[`${petId}_idle`]);
      const petSize = isDesktop ? 204 : 166;
      if (petAtkImg) {
        const hopY = -Math.abs(Math.sin(t * Math.PI * 3)) * 12;
        ctx.drawImage(petAtkImg, -petSize / 2, -petSize / 2 + hopY, petSize, petSize);
      }
      ctx.restore();

      // Bold Storybook Ultimate Ribbon below the Pet
      const ribW = isDesktop ? 420 : Math.min(w - 28, 336);
      const ribH = isDesktop ? 82 : 74;
      const rx = cx - ribW / 2;
      const ry = cy + (isDesktop ? 82 : 66);

      roundRectPath(ctx, rx + 2, ry + 6, ribW, ribH, 20);
      ctx.fillStyle = 'rgba(42, 22, 10, 0.40)';
      ctx.fill();
      const ribGrad = ctx.createLinearGradient(rx, ry, rx, ry + ribH);
      ribGrad.addColorStop(0, '#fffdf0');
      ribGrad.addColorStop(0.55, accent);
      ribGrad.addColorStop(1, '#ffe066');
      roundRectPath(ctx, rx, ry, ribW, ribH, 20);
      ctx.fillStyle = ribGrad;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      // Top eyebrow pill: "🐉 SPARKY ULTIMATE!"
      const tagText = `${cutIn.petBadge || '🌟'} ${(cutIn.petName || 'PET').toUpperCase()} ULTIMATE!`;
      ctx.font = `900 ${isDesktop ? 13 : 11.5}px "Trebuchet MS", "Nunito", sans-serif`;
      const tagW = Math.min(ribW - 24, ctx.measureText(tagText).width + 26);
      roundRectPath(ctx, cx - tagW / 2, ry - 15, tagW, 24, 12);
      ctx.fillStyle = '#4c2b1a';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe45c';
      ctx.fillText(tagText, cx, ry - 3);

      // Main Ultimate Name
      const titleSize = isDesktop ? 28 : 23;
      ctx.font = `900 ${titleSize}px "Trebuchet MS", "Nunito", sans-serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = OUTLINE;
      const ultTitle = `${cutIn.icon || '🌟'} ${cutIn.bannerText}`;
      ctx.strokeText(ultTitle, cx, ry + ribH * 0.44);
      ctx.fillStyle = '#fffef0';
      ctx.fillText(ultTitle, cx, ry + ribH * 0.44);

      // Plain-English effect subtitle
      ctx.font = `800 ${isDesktop ? 12 : 10.5}px "Trebuchet MS", "Nunito", sans-serif`;
      ctx.fillStyle = OUTLINE;
      ctx.fillText(cutIn.subtitle || '', cx, ry + ribH * 0.80);

      ctx.restore();
      return;
    }

    // Dramatic Centre-Screen Boss Skill Pop-Out Showcase (shown to ALL players before effect lands!)
    if (cutIn.kind === 'boss_skill') {
      const t = Math.max(0, Math.min(1, cutIn.timer / Math.max(0.1, cutIn.duration)));
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = t > 0.80 ? Math.max(0, 1 - (t - 0.80) / 0.20) : 1;
      const alpha = fadeIn * fadeOut;
      const isDesktop = w >= 900;
      const cx = w * 0.5;
      const cy = isDesktop ? h * 0.45 : h * 0.42;
      const popRaw = Math.min(1, t / 0.24);
      const springScale = popRaw < 1
        ? 0.45 + 0.68 * Math.sin(popRaw * Math.PI * 0.68)
        : 1.0 + Math.sin(t * 20) * 0.03;
      const accent = cutIn.colour || '#4de6c8';

      ctx.save();
      ctx.globalAlpha = alpha;

      const bgGrad = ctx.createRadialGradient(cx, cy, 30, cx, cy, Math.max(w, h) * 0.58);
      bgGrad.addColorStop(0, 'rgba(34, 18, 46, 0.58)');
      bgGrad.addColorStop(0.65, 'rgba(26, 14, 34, 0.34)');
      bgGrad.addColorStop(1, 'rgba(26, 14, 34, 0.08)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(cx, cy - 12);
      ctx.rotate(t * 1.15);
      const rayCount = 12;
      const rayOuter = isDesktop ? 235 : Math.min(w * 0.52, 195);
      for (let r = 0; r < rayCount; r++) {
        const a0 = (r / rayCount) * Math.PI * 2;
        const a1 = a0 + (Math.PI / rayCount) * 0.85;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rayOuter, a0, a1);
        ctx.closePath();
        ctx.fillStyle = r % 2 === 0 ? accent : '#ffe45c';
        ctx.globalAlpha = alpha * (r % 2 === 0 ? 0.36 : 0.28);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy - 16);
      ctx.scale(springScale, springScale);
      const medR = isDesktop ? 104 : 84;
      ctx.beginPath();
      ctx.arc(0, 0, medR + 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe45c';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      const medGrad = ctx.createRadialGradient(0, -14, 12, 0, 0, medR);
      medGrad.addColorStop(0, '#fffdf2');
      medGrad.addColorStop(0.7, '#fff2c2');
      medGrad.addColorStop(1, accent);
      ctx.beginPath();
      ctx.arc(0, 0, medR, 0, Math.PI * 2);
      ctx.fillStyle = medGrad;
      ctx.fill();

      const bossAtkImg = assets && (
        assets[`boss_${cutIn.bossId}_attack`] ||
        assets[`boss_${cutIn.bossId}_idle`]
      );
      const bossSize = isDesktop ? 212 : 172;
      if (bossAtkImg) {
        const wobRot = Math.sin(t * 24) * 0.055;
        ctx.save();
        ctx.rotate(wobRot);
        ctx.drawImage(bossAtkImg, -bossSize / 2, -bossSize / 2 - 4, bossSize, bossSize);
        ctx.restore();
      }
      ctx.restore();

      for (let s = 0; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2 + t * 2.4;
        const dist = (isDesktop ? 132 : 106) + Math.sin(t * 14 + s) * 8;
        drawStar(ctx, cx + Math.cos(ang) * dist, (cy - 16) + Math.sin(ang) * dist * 0.78, 9, 4, 5);
        ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }

      const ribW = isDesktop ? 420 : Math.min(w - 28, 336);
      const ribH = isDesktop ? 82 : 74;
      const rx = cx - ribW / 2;
      const ry = cy + (isDesktop ? 86 : 68);

      roundRectPath(ctx, rx + 2, ry + 6, ribW, ribH, 20);
      ctx.fillStyle = 'rgba(42, 22, 10, 0.42)';
      ctx.fill();
      const ribGrad = ctx.createLinearGradient(rx, ry, rx, ry + ribH);
      ribGrad.addColorStop(0, '#fff9e6');
      ribGrad.addColorStop(0.55, accent);
      ribGrad.addColorStop(1, '#ffcf5c');
      roundRectPath(ctx, rx, ry, ribW, ribH, 20);
      ctx.fillStyle = ribGrad;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      const tagText = `${cutIn.bossBadge || '👑'} ${(cutIn.bossName || 'BOSS').toUpperCase()} CASTS!`;
      ctx.font = `900 ${isDesktop ? 13 : 11.5}px "Trebuchet MS", "Nunito", sans-serif`;
      const tagW = Math.min(ribW - 24, ctx.measureText(tagText).width + 26);
      roundRectPath(ctx, cx - tagW / 2, ry - 15, tagW, 24, 12);
      ctx.fillStyle = '#4c2b1a';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe45c';
      ctx.fillText(tagText, cx, ry - 3);

      const titleSize = isDesktop ? 28 : 23;
      ctx.font = `900 ${titleSize}px "Trebuchet MS", "Nunito", sans-serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = OUTLINE;
      const moveTitle = `${cutIn.icon || '💥'} ${cutIn.bannerText}`;
      ctx.strokeText(moveTitle, cx, ry + ribH * 0.44);
      ctx.fillStyle = '#fffef0';
      ctx.fillText(moveTitle, cx, ry + ribH * 0.44);

      ctx.font = `800 ${isDesktop ? 13 : 11.5}px "Trebuchet MS", "Nunito", sans-serif`;
      ctx.fillStyle = OUTLINE;
      ctx.fillText(cutIn.subtitle || 'Hurling random blocks!', cx, ry + ribH * 0.80);

      ctx.restore();
      return;
    }

    // v2.2 Compact Side/Bottom Callout: NEVER dims or covers the playable board!
    const t = Math.max(0, Math.min(1, cutIn.timer / cutIn.duration));
    const fadeIn = Math.min(1, t / 0.16);
    const fadeOut = t > 0.78 ? Math.max(0, 1 - (t - 0.78) / 0.22) : 1;
    const alpha = fadeIn * fadeOut;
    const isDesktop = w >= 900;
    const enterSlide = (1 - Math.pow(1 - Math.min(1, t / 0.22), 3));

    const pillW = isDesktop ? 250 : Math.min(226, w - 144);
    const pillH = isDesktop ? 38 : 48;
    // On desktop, tuck cleanly in the open top-left sky ABOVE the Star Player & Controls cards (100% clear of every card & board!)
    // On mobile portrait, align cleanly with the bottom of the wooden board (100% clear of Skill buttons!)
    const px = isDesktop
      ? 24 + (enterSlide - 1) * 44
      : 16;
    const py = isDesktop
      ? 46
      : (match.isSkillLab ? 62 : Math.round(h * 0.665) + (1 - enterSlide) * 14);

    ctx.save();
    ctx.globalAlpha = alpha;

    // Glossy storybook compact callout pill (zero shadowBlur!)
    const grad = ctx.createLinearGradient(px, py, px + pillW, py + pillH);
    grad.addColorStop(0, '#fff9e6');
    grad.addColorStop(0.55, cutIn.colour || '#ffd94a');
    grad.addColorStop(1, '#fff4b8');
    roundRectPath(ctx, px + 1, py + 4, pillW, pillH, pillH / 2);
    ctx.fillStyle = 'rgba(42, 22, 10, 0.28)';
    ctx.fill();
    roundRectPath(ctx, px, py, pillW, pillH, pillH / 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Mini Pet badge on left
    const petImg = assets && (assets[`${cutIn.petId}_atk`] || assets[`${cutIn.petId}_idle`]);
    const propImg = cutIn.fxAsset && assets ? assets[cutIn.fxAsset] : null;
    const iconS = pillH - 8;
    if (petImg) {
      ctx.drawImage(petImg, px + 6, py + 4, iconS, iconS);
    }
    // Painted spell icon on right
    if (propImg) {
      ctx.drawImage(propImg, px + pillW - iconS - 6, py + 4, iconS, iconS);
    }

    // Bold compact Skill callout text in the centre of the pill
    const fontSize = isDesktop ? 15.5 : 15;
    ctx.font = `900 ${fontSize}px "Trebuchet MS", "Nunito", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(cutIn.bannerText, px + pillW / 2, py + pillH * 0.42);
    ctx.fillStyle = '#fffbe0';
    ctx.fillText(cutIn.bannerText, px + pillW / 2, py + pillH * 0.42);

    // Caster subtitle
    ctx.font = `800 ${isDesktop ? 10 : 10}px "Trebuchet MS", sans-serif`;
    ctx.fillStyle = OUTLINE;
    ctx.fillText(cutIn.casterName || '', px + pillW / 2, py + pillH * 0.78);

    ctx.restore();
  }

  return {
    loadAssets,
    beginRenderFrame,
    invalidateLayoutCache,
    setQuality,
    getQuality,
    getActiveParticleCount,
    renderMeadowBackdrop,
    renderMainBoard,
    renderNextQueue,
    renderHoldPiece,
    renderPetStage,
    renderRivalBoard,
    renderSpellArcs,
    renderSkillCutIn,
  };
});
