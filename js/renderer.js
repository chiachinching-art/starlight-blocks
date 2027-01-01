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
    const map = {};
    await Promise.all(entries.map(async ([k, src]) => {
      map[k] = await loadImage(src);
    }));
    return map;
  }

  function prepCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || canvas.width || 1));
    const h = Math.max(1, Math.round(rect.height || canvas.height || 1));
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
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

  function drawBlock(ctx, x, y, size, style, opts) {
    if (!size || size < 3) return;
    const o = opts || {};
    const pad = Math.max(0.8, size * 0.045);
    const bx = x + pad;
    const by = y + pad;
    const bs = Math.max(1, size - pad * 2);
    const r = Math.max(1.5, bs * 0.22);

    ctx.save();
    if (o.squish && o.squish > 0) {
      const sq = Math.sin(o.squish * Math.PI) * 0.14;
      ctx.translate(x + size / 2, y + size);
      ctx.scale(1 + sq, 1 - sq);
      ctx.translate(-(x + size / 2), -(y + size));
    }

    const fill = o.rainbowFill || style.fill;
    const shade = o.rainbowFill ? 'rgba(76, 43, 26, 0.28)' : style.shade;
    const highlight = o.rainbowFill ? 'rgba(255, 255, 255, 0.65)' : style.highlight;

    // Chunky base fill
    roundRectPath(ctx, bx, by, bs, bs, r);
    ctx.fillStyle = fill;
    ctx.fill();

    // Bottom bevel shadow
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shade;
    ctx.fillRect(bx, by + bs * 0.72, bs, bs * 0.3);
    ctx.fillRect(bx + bs * 0.80, by, bs * 0.22, bs);

    // Glossy top-left bevel highlight
    ctx.fillStyle = highlight;
    roundRectPath(ctx, bx + bs * 0.1, by + bs * 0.08, bs * 0.74, bs * 0.28, r * 0.7);
    ctx.fill();

    // Specular pill dot
    if (bs > 4) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(bx + bs * 0.24, by + bs * 0.22, Math.max(0.5, bs * 0.11), Math.max(0.5, bs * 0.06), -0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp warm dark-brown storybook outline
    roundRectPath(ctx, bx, by, bs, bs, r);
    ctx.lineWidth = Math.max(1.2, Math.min(2.2, size * 0.095));
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Helper 1x1 star emblem
    if (style.isHelper) {
      drawStar(ctx, x + size / 2, y + size / 2, bs * 0.28, bs * 0.11, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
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
    const pulse = 0.72 + Math.sin(timeSec * 5.2) * 0.18;

    ctx.save();
    roundRectPath(ctx, bx, by, bs, bs, r);
    ctx.fillStyle = style.glow || 'rgba(255, 224, 110, 0.35)';
    ctx.globalAlpha = 0.36 * pulse;
    ctx.fill();

    ctx.globalAlpha = 0.95 * pulse;
    ctx.lineWidth = Math.max(1.8, size * 0.1);
    ctx.strokeStyle = style.highlight || '#fff7cf';
    ctx.shadowColor = style.fill || '#ffd94a';
    ctx.shadowBlur = 7;
    ctx.stroke();
    ctx.restore();
  }

  function drawWoodenFrame(ctx, fx, fy, fw, fh, frameW, dangerLevel, timeSec) {
    ctx.save();
    // Soft diorama drop shadow
    ctx.shadowColor = 'rgba(42, 22, 10, 0.42)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;

    const grad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
    grad.addColorStop(0, '#d8924d');
    grad.addColorStop(0.5, '#b66c31');
    grad.addColorStop(1, '#8c4c1f');

    roundRectPath(ctx, fx, fy, fw, fh, 13);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // Inner bevel shine
    roundRectPath(ctx, fx + 2, fy + 2, fw - 4, fh - 4, 11);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 229, 179, 0.55)';
    ctx.stroke();

    // Danger glow halo around wooden frame
    if (dangerLevel === 'red' || dangerLevel === 'amber') {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * (dangerLevel === 'red' ? 7 : 4));
      roundRectPath(ctx, fx, fy, fw, fh, 13);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = dangerLevel === 'red'
        ? `rgba(255, 82, 82, ${0.45 + 0.45 * pulse})`
        : `rgba(255, 191, 64, ${0.35 + 0.35 * pulse})`;
      ctx.stroke();
    }

    // Crisp outer dark-brown outline
    roundRectPath(ctx, fx, fy, fw, fh, 13);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // 4 cute brass wooden frame corner rivets
    const inset = frameW * 0.5;
    const rivets = [
      [fx + inset, fy + inset],
      [fx + fw - inset, fy + inset],
      [fx + inset, fy + fh - inset],
      [fx + fw - inset, fy + fh - inset],
    ];
    for (let i = 0; i < rivets.length; i++) {
      ctx.beginPath();
      ctx.arc(rivets[i][0], rivets[i][1], Math.max(2.3, frameW * 0.24), 0, Math.PI * 2);
      ctx.fillStyle = '#ffe082';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }

    // Warm lantern gems embedded along left & right wooden rails (pulse amber/red on high stack)
    const gemPulse = dangerLevel === 'red'
      ? 0.55 + 0.45 * Math.sin(timeSec * 8.5)
      : dangerLevel === 'amber'
        ? 0.55 + 0.45 * Math.sin(timeSec * 4.8)
        : 0.72 + 0.28 * Math.sin(timeSec * 2.2);
    const gemFill = dangerLevel === 'red'
      ? '#ff4d63'
      : dangerLevel === 'amber'
        ? '#ffb72b'
        : '#ffe26a';
    const gemGlow = dangerLevel === 'red'
      ? `rgba(255, 70, 92, ${0.65 + 0.35 * gemPulse})`
      : dangerLevel === 'amber'
        ? `rgba(255, 184, 42, ${0.55 + 0.35 * gemPulse})`
        : `rgba(255, 224, 102, ${0.42 + 0.25 * gemPulse})`;
    const gemPositions = [
      [fx + inset, fy + fh * 0.28],
      [fx + fw - inset, fy + fh * 0.28],
      [fx + inset, fy + fh * 0.68],
      [fx + fw - inset, fy + fh * 0.68],
    ];
    const gemR = Math.max(3.0, frameW * 0.34);
    for (let i = 0; i < gemPositions.length; i++) {
      const [gx0, gy0] = gemPositions[i];
      ctx.save();
      ctx.shadowColor = gemGlow;
      ctx.shadowBlur = dangerLevel === 'green' ? 6 : 11 * gemPulse;
      ctx.beginPath();
      ctx.arc(gx0, gy0, gemR, 0, Math.PI * 2);
      ctx.fillStyle = gemFill;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(gx0 - gemR * 0.28, gy0 - gemR * 0.28, gemR * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function renderMeadowBackdrop(canvas, timeSec, reducedMotion, sunsetFever, arenaId) {
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);
    const t = reducedMotion ? 0 : timeSec;
    const arena = arenaId || 'windmill_meadow';

    // Warm sunset sky wash during Final 45-Second Sunset Fever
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
      // Gentle drifting snowflakes across Arctic Pairs
      const flakes = isDesktop ? 34 : 22;
      for (let i = 0; i < flakes; i++) {
        const seed = i * 2.13 + 0.7;
        const speedY = 16 + (i % 5) * 6;
        const sx = ((seed * 113.7 + Math.sin(t * 0.8 + seed) * 26 + t * 5) % (w + 20) + (w + 20)) % (w + 20) - 10;
        const sy = ((seed * 97.1 + t * speedY) % (h + 20)) - 10;
        const r = 2.0 + (i % 3) * 1.4;
        ctx.save();
        ctx.globalAlpha = 0.48 + 0.38 * (0.5 + 0.5 * Math.sin(t * 2.2 + seed));
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#b8ecff';
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    if (arena === 'mushroom_forest') {
      // Soft glowing fireflies drifting across Mushroom Forest
      const flies = isDesktop ? 26 : 16;
      for (let i = 0; i < flies; i++) {
        const seed = i * 1.91 + 0.4;
        const sx = ((seed * 149.3 + Math.sin(t * 0.65 + seed * 2) * 34 + t * 4) % (w + 24) + (w + 24)) % (w + 24) - 12;
        const sy = ((seed * 107.7 + Math.cos(t * 0.55 + seed) * 28) % (h * 0.88)) + h * 0.06;
        const glow = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * 2.8 + seed * 3.7));
        const r = 2.2 + (i % 3) * 1.2;
        ctx.save();
        ctx.globalAlpha = glow * 0.85;
        ctx.fillStyle = i % 3 === 0 ? '#b8ff9e' : '#ffe878';
        ctx.shadowColor = i % 3 === 0 ? '#78ff6e' : '#ffd94a';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    // Gently turning storybook windmill blades tucked into the upper-left meadow sky
    const wx = isDesktop ? w * 0.26 : w * 0.12;
    const wy = isDesktop ? h * 0.17 : h * 0.20;
    const bladeLen = isDesktop ? 56 : 36;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(t * 0.38);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      // Warm wooden sail arm
      ctx.strokeStyle = 'rgba(122, 68, 30, 0.55)';
      ctx.lineWidth = isDesktop ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -bladeLen);
      ctx.stroke();
      // Cream lattice sail
      ctx.fillStyle = 'rgba(255, 248, 224, 0.58)';
      ctx.strokeStyle = 'rgba(116, 66, 30, 0.45)';
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, 2, -bladeLen + 2, isDesktop ? 13 : 9, bladeLen * 0.72, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Windmill hub
    ctx.beginPath();
    ctx.arc(0, 0, isDesktop ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe082';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(76, 43, 26, 0.65)';
    ctx.stroke();
    ctx.restore();

    // Soft drifting sunlit sparkles across the meadow
    const count = isDesktop ? 18 : 11;
    for (let i = 0; i < count; i++) {
      const seed = i * 1.73 + 0.5;
      const sx = ((seed * 137.5 + t * (8 + (i % 4) * 3)) % (w + 24)) - 12;
      const sy = ((seed * 89.3 + Math.sin(t * 0.9 + seed) * 14) % (h * 0.85)) + h * 0.06;
      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + seed * 3.1));
      const r = 2.6 + (i % 3) * 1.3;
      ctx.save();
      ctx.globalAlpha = twinkle * 0.7;
      drawStar(ctx, sx, sy, r * 1.4, r * 0.48, 4);
      ctx.fillStyle = i % 2 === 0 ? '#fff9cc' : '#ffe37a';
      ctx.fill();
      ctx.restore();
    }
  }

  function renderMainBoard(canvas, player, assets, timeSec) {
    const info = prepCanvas(canvas);
    if (!info || !player || !player.board) return;
    const { ctx, w, h } = info;
    const board = player.board;
    ctx.clearRect(0, 0, w, h);

    const frameW = Math.max(7, Math.min(11, Math.round(Math.min(w, h) * 0.034)));
    const warnBarSpace = 13; // Dedicated glowing vertical warning bar beside the wooden board
    const availW = w - frameW * 2 - warnBarSpace - 4;
    const availH = h - frameW * 2 - 8;
    const cell = Math.floor(Math.min(availW / C.COLS, availH / C.VISIBLE_ROWS));
    const gridW = cell * C.COLS;
    const gridH = cell * C.VISIBLE_ROWS;
    const thumpOffset = board.thumpTimer > 0
      ? Math.sin((board.thumpTimer / C.BOARD_THUMP_SEC) * Math.PI) * 3.6
      : 0;
    const gx = Math.round((w - gridW + warnBarSpace) / 2);
    const gy = Math.round((h - gridH) / 2 + thumpOffset);
    const fx = gx - frameW;
    const fy = gy - frameW;
    const fw = gridW + frameW * 2;
    const fh = gridH + frameW * 2;

    drawWoodenFrame(ctx, fx, fy, fw, fh, frameW, B.getDangerLevel(board), timeSec);

    // Inner storybook board recess
    ctx.save();
    roundRectPath(ctx, gx, gy, gridW, gridH, 5);
    const bgGrad = ctx.createLinearGradient(gx, gy, gx, gy + gridH);
    bgGrad.addColorStop(0, '#2a2138');
    bgGrad.addColorStop(1, '#1d1629');
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.clip();

    // Subtle column & row grid lines
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.08)';
    ctx.lineWidth = 1;
    for (let c = 1; c < C.COLS; c++) {
      const lx = gx + c * cell + 0.5;
      ctx.beginPath();
      ctx.moveTo(lx, gy);
      ctx.lineTo(lx, gy + gridH);
      ctx.stroke();
    }
    for (let r = 1; r < C.VISIBLE_ROWS; r++) {
      const ly = gy + r * cell + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, ly);
      ctx.lineTo(gx + gridW, ly);
      ctx.stroke();
    }

    // Apply Mirror Flip visual transform inside grid clip
    const mirrored = board.mirrorFlipTimer > 0;
    if (mirrored) {
      ctx.translate(gx + gridW / 2, 0);
      ctx.scale(-1, 1);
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
        ctx.globalAlpha = alpha * 0.42;
        ctx.fillStyle = grad;
        ctx.fillRect(sx + cell * 0.14, syTop, cell * 0.72, Math.max(cell, syBot - syTop));
        ctx.restore();
      }
    }

    // Locked blocks
    for (let vy = 0; vy < C.VISIBLE_ROWS; vy++) {
      const gyIdx = vy + C.BUFFER_ROWS;
      const row = board.grid[gyIdx];
      for (let x = 0; x < C.COLS; x++) {
        const code = row[x];
        if (!code) continue;
        const style = C.CODE_TO_STYLE[code] || C.GARBAGE_STYLE;
        const rainbowFill = rainbowActive
          ? RAINBOW_PALETTE[(x + vy + Math.floor(timeSec * 8)) % RAINBOW_PALETTE.length]
          : null;
        drawBlock(ctx, gx + x * cell, gy + vy * cell, cell, style, {
          squish: squishSet.has(`${x},${gyIdx}`) ? squishProgress : 0,
          rainbowFill,
        });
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

      // Active falling piece
      const activeCells = B.getActiveCells(board.active);
      for (let i = 0; i < activeCells.length; i++) {
        const vy = activeCells[i].y - C.BUFFER_ROWS;
        if (vy >= 0 && vy < C.VISIBLE_ROWS) {
          const rainbowFill = rainbowActive
            ? RAINBOW_PALETTE[(activeCells[i].x + vy + Math.floor(timeSec * 10)) % RAINBOW_PALETTE.length]
            : null;
          drawBlock(ctx, gx + activeCells[i].x * cell, gy + vy * cell, cell, def, { rainbowFill });
        }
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

    // Rainbow Beam vertical laser down zapped column + shower of stars
    if (board.rainbowBeamFx && board.rainbowBeamFx.timer > 0) {
      const fx = board.rainbowBeamFx;
      const life = fx.timer / fx.maxTimer; // 1 -> 0
      const bx = gx + fx.col * cell;
      const bw = cell;
      ctx.save();
      ctx.globalAlpha = Math.min(1, life * 1.35);
      const rGrad = ctx.createLinearGradient(bx, gy, bx + bw, gy);
      rGrad.addColorStop(0, '#ff6b9d');
      rGrad.addColorStop(0.25, '#ffd94a');
      rGrad.addColorStop(0.5, '#6ce077');
      rGrad.addColorStop(0.75, '#4fd2ff');
      rGrad.addColorStop(1, '#c27dff');
      ctx.fillStyle = rGrad;
      ctx.shadowColor = '#fff6b8';
      ctx.shadowBlur = 14;
      ctx.fillRect(bx + 1, gy, bw - 2, gridH);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(bx + bw * 0.35, gy, bw * 0.3, gridH);
      for (let s = 0; s < 6; s++) {
        const sy = gy + ((s + 0.5) / 6) * gridH + Math.sin(timeSec * 14 + s) * 8;
        drawStar(ctx, bx + bw * 0.5 + Math.cos(s * 2 + timeSec * 10) * (bw * 0.5), sy, 6 * life + 2, 2.2, 4);
        ctx.fillStyle = '#fffbe0';
        ctx.fill();
      }
      ctx.restore();
    }

    // Thunder Zap cartoon golden lightning flash across target board
    if (board.thunderFlashTimer > 0) {
      const alpha = Math.min(0.85, board.thunderFlashTimer * 1.1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(255, 232, 92, 0.25)';
      ctx.fillRect(gx, gy, gridW, gridH);
      ctx.strokeStyle = '#ffe45c';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#ffae00';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(gx + gridW * 0.55, gy);
      ctx.lineTo(gx + gridW * 0.36, gy + gridH * 0.35);
      ctx.lineTo(gx + gridW * 0.58, gy + gridH * 0.42);
      ctx.lineTo(gx + gridW * 0.32, gy + gridH * 0.85);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // End inner grid clip (and mirror transform)

    // Slime Splat wobbly patch over small corner (Kid: smaller & translucent!)
    if (board.slimeSplatTimer > 0) {
      const isKid = board.slimeSplatKid;
      const sw = cell * (isKid ? 3.1 : 4.2);
      const sh = cell * (isKid ? 3.1 : 5.0);
      const sx = board.slimeCorner === 'left' ? gx + cell * 0.4 : gx + gridW - sw - cell * 0.4;
      const sy = gy + cell * 2.0;
      const wob = Math.sin(timeSec * 6.5) * 2.5;
      ctx.save();
      ctx.globalAlpha = isKid ? 0.52 : 0.84;
      ctx.beginPath();
      ctx.ellipse(sx + sw * 0.5, sy + sh * 0.44, sw * 0.48 + wob, sh * 0.42 - wob * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + sw * 0.25, sy + sh * 0.72, sw * 0.22, sh * 0.24, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + sw * 0.72, sy + sh * 0.76, sw * 0.18, sh * 0.22, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#6ce058';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      // Cute glossy shine
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.ellipse(sx + sw * 0.36, sy + sh * 0.28, sw * 0.14, sh * 0.08, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Mirror Flip sparkling lavender frame indicator
    if (mirrored) {
      ctx.save();
      roundRectPath(ctx, gx - 2, gy - 2, gridW + 4, gridH + 4, 7);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#d39bff';
      ctx.shadowColor = '#b882ff';
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();
    }

    // Bubble Shield shimmering rim
    if (board.bubbleShield || player.shieldPopTimer > 0) {
      const pop = player.shieldPopTimer > 0;
      ctx.save();
      roundRectPath(ctx, fx - 2, fy - 2, fw + 4, fh + 4, 15);
      ctx.lineWidth = pop ? 5 : 3.5;
      ctx.strokeStyle = pop ? 'rgba(255, 255, 255, 0.9)' : 'rgba(116, 228, 255, 0.9)';
      ctx.shadowColor = '#5cd6ff';
      ctx.shadowBlur = 12;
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
      const segH = Math.max(12, Math.floor((barH - 6 - (maxRows - 1) * segGap) / maxRows));
      ctx.shadowColor = glowCol;
      ctx.shadowBlur = progress >= 0.68 ? 12 : 8;
      for (let i = 0; i < clamped; i++) {
        const sy = barY + barH - 3 - (i + 1) * segH - i * segGap;
        roundRectPath(ctx, barX + 1.5, sy, barW - 3, segH, 3);
        ctx.fillStyle = fillCol;
        ctx.fill();
        ctx.fillStyle = hiCol;
        ctx.fillRect(barX + 2.5, sy + 2, 2, Math.max(4, segH - 4));
      }
      ctx.shadowBlur = 0;

      // Crisp "+N" count badge right above the active pips
      const badgeY = Math.max(barY + 10, barY + barH - 6 - clamped * (segH + segGap) - 8);
      ctx.font = '900 10px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = OUTLINE;
      ctx.strokeText(`+${pendingTotal}`, barX + barW / 2, badgeY);
      ctx.fillStyle = fillCol;
      ctx.fillText(`+${pendingTotal}`, barX + barW / 2, badgeY);
    }
    ctx.restore();

    // Crisp incoming-attack edge warning flash
    if (player.edgeFlashTimer > 0) {
      const fAlpha = Math.min(0.75, (player.edgeFlashTimer / C.EDGE_FLASH_SEC) * 0.85);
      ctx.save();
      roundRectPath(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 14);
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(255, 92, 108, ${fAlpha})`;
      ctx.shadowColor = '#ff5468';
      ctx.shadowBlur = 14;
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

  function drawGiftBox(ctx, cx, cy, size, widthClue) {
    const bx = cx - size / 2;
    const by = cy - size / 2;
    ctx.save();
    roundRectPath(ctx, bx, by, size, size, 6);
    ctx.fillStyle = '#ffd1e8';
    ctx.fill();
    ctx.fillStyle = '#ff6b9d';
    ctx.fillRect(cx - size * 0.11, by, size * 0.22, size);
    ctx.fillRect(bx, cy - size * 0.11, size, size * 0.22);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = OUTLINE;
    roundRectPath(ctx, bx, by, size, size, 6);
    ctx.stroke();

    if (widthClue > 0) {
      for (let i = 0; i < widthClue; i++) {
        const dx = cx + (i - (widthClue - 1) / 2) * 8;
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

  function renderNextQueue(canvas, player, timeSec) {
    const info = prepCanvas(canvas);
    if (!info || !player || !player.board) return;
    const { ctx, w, h } = info;
    const board = player.board;
    ctx.clearRect(0, 0, w, h);

    const slotH = h / 3;
    const cell = Math.max(8, Math.min(13, Math.floor(Math.min(w * 0.22, slotH * 0.26))));

    for (let i = 0; i < 3; i++) {
      const type = board.nextQueue[i];
      if (!type) continue;
      const cy = slotH * (i + 0.5);
      const wrapped = i < (board.mysteryRibbonRemaining || 0);
      if (wrapped) {
        const clue = board.mysteryRibbonKid ? getPieceWidth(type) : 0;
        drawGiftBox(ctx, w / 2, cy - (clue ? 3 : 0), Math.min(w * 0.62, slotH * 0.62), clue);
      } else {
        const rot = i === 0 ? (board.nextInitialRot || 0) : 0;
        drawMiniPiece(ctx, type, w / 2, cy, cell, rot);
      }
    }

    // Frost Lock icy overlay
    if (board.frostLockTimer > 0) {
      ctx.save();
      roundRectPath(ctx, 2, 2, w - 4, h - 4, 9);
      ctx.fillStyle = board.frostLockKid
        ? 'rgba(155, 232, 255, 0.42)'
        : 'rgba(128, 222, 255, 0.84)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('❄️', w / 2, h / 2 + Math.sin(timeSec * 5) * 3);
      ctx.restore();
    }
  }

  function renderHoldPiece(canvas, holdType) {
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);
    if (!holdType) return;
    const cell = Math.max(7, Math.min(12, Math.floor(Math.min(w, h) * 0.24)));
    drawMiniPiece(ctx, holdType, w / 2, h / 2, cell, 0);
  }

  function renderPetStage(canvas, player, assets, timeSec) {
    const info = prepCanvas(canvas);
    if (!info || !player) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);

    const pet = C.PETS[player.petId] || C.PETS.sparky;
    const useAtk = player.petAtkTimer > 0;
    const img = assets && (useAtk ? assets[`${pet.id}_atk`] : assets[`${pet.id}_idle`]) || (assets && assets[`${pet.id}_idle`]);

    const bob = Math.sin(timeSec * 3.4) * 2.2;
    const hopProgress = player.petHopTimer > 0 ? player.petHopTimer / 0.55 : 0;
    const hop = hopProgress > 0 ? Math.sin(hopProgress * Math.PI) * 16 : 0;
    const perchY = h - 12;
    const perchW = Math.min(w - 6, Math.max(66, w * 0.88));
    const perchX = (w - perchW) / 2;
    const spriteSize = Math.min(w * 0.86, h * 0.68);
    const sx = (w - spriteSize) / 2;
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

    if (img) {
      ctx.drawImage(img, sx, sy, spriteSize, spriteSize);
    } else {
      ctx.font = `${Math.round(spriteSize * 0.65)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pet.badge, w / 2, sy + spriteSize / 2);
    }

    // Glowing Star Crown Bounty perched cleanly above Pet's head (+1 outgoing attack row for this match only)
    if (player.hasStarCrown && !player.ko) {
      const crownY = sy + spriteSize * 0.08 + Math.sin(timeSec * 5.2) * 1.8;
      ctx.save();
      ctx.shadowColor = 'rgba(255, 217, 74, 0.95)';
      ctx.shadowBlur = 12;
      ctx.font = `${Math.max(18, Math.round(spriteSize * 0.30))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑', w / 2, Math.max(24, crownY));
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

  function renderRivalBoard(canvas, player, timeSec) {
    const info = prepCanvas(canvas);
    if (!info || !player || !player.board) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);

    const sil = player.remoteSilhouette || B.getSilhouette(player.board);
    const pad = 3;
    const cell = Math.max(2, Math.min((w - pad * 2) / C.COLS, (h - pad * 2) / C.VISIBLE_ROWS));
    const gw = cell * C.COLS;
    const gh = cell * C.VISIBLE_ROWS;
    const ox = (w - gw) / 2;
    const oy = (h - gh) / 2;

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

  function renderSpellArcs(canvas, spellArcs, impactBursts, flyingCoins, anchors, timeSec) {
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);
    if (!anchors) return;

    // 1. Brighter curved flying spell arcs
    if (spellArcs && spellArcs.length) {
      for (let i = 0; i < spellArcs.length; i++) {
        const arc = spellArcs[i];
        const from = anchors[arc.fromId];
        const to = anchors[arc.toId];
        if (!from || !to) continue;

        const t = Math.max(0, Math.min(1, arc.timer / arc.duration));
        const horizSpan = Math.abs(to.x - from.x);
        const curveSwing = arc.isBoomerang
          ? (from.x <= to.x ? -118 : 118)
          : (horizSpan < 80 ? -96 : (from.x <= to.x ? -42 : 42));
        const midX = (from.x + to.x) / 2 + curveSwing;
        const midY = Math.min(from.y, to.y) - (arc.isBoomerang ? 84 : 58);

        const pointAt = (u) => {
          const inv = 1 - u;
          return {
            x: inv * inv * from.x + 2 * inv * u * midX + u * u * to.x,
            y: inv * inv * from.y + 2 * inv * u * midY + u * u * to.y,
          };
        };

        // Bright double-core glowing trail segments
        ctx.save();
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

        // Main projectile orb + icon
        const cur = pointAt(t);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(cur.x, cur.y, 16.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fff9e6';
        ctx.shadowColor = arc.colour || '#ffd94a';
        ctx.shadowBlur = 18;
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = '17px sans-serif';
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

    // 2. Playful starburst impact bursts on target arrival
    if (impactBursts && impactBursts.length) {
      for (let i = 0; i < impactBursts.length; i++) {
        const b = impactBursts[i];
        const pt = anchors[b.targetId];
        if (!pt) continue;
        const t = Math.max(0, Math.min(1, b.timer / b.duration));
        const alpha = Math.max(0, 1 - t);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10 + t * 34, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1.5, 5 * (1 - t));
        ctx.strokeStyle = b.colour || '#ffd94a';
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + t * 0.9;
          const dist = 8 + t * 32;
          drawStar(ctx, pt.x + Math.cos(a) * dist, pt.y + Math.sin(a) * dist, 6 * (1 - t * 0.4), 2.4, 4);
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
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd94a';
        ctx.shadowColor = 'rgba(255, 210, 60, 0.85)';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
        ctx.shadowBlur = 0;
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
  }

  function renderSkillCutIn(canvas, match, localId, assets, timeSec) {
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);
    if (!match || !match.cutIns || !match.cutIns.length) return;

    // Pick the most recent cut-in relevant to the local player (or any team skill in Co-op Boss)
    let cutIn = null;
    for (let i = match.cutIns.length - 1; i >= 0; i--) {
      const c = match.cutIns[i];
      if (c.casterId === localId || c.targetId === localId || match.mode === 'coop_boss') {
        cutIn = c;
        break;
      }
    }
    if (!cutIn) return;

    const t = Math.max(0, Math.min(1, cutIn.timer / cutIn.duration));
    const fadeIn = Math.min(1, t / 0.14);
    const fadeOut = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1;
    const alpha = fadeIn * fadeOut;
    const isDesktop = w >= 900;
    const cx = w / 2;
    const cy = isDesktop ? h * 0.46 : h * 0.44;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Soft translucent storybook vignette (keeps board visible underneath!)
    ctx.fillStyle = 'rgba(28, 15, 42, 0.42)';
    ctx.fillRect(0, 0, w, h);

    // Dynamic diagonal comic speed ribbon behind the cut-in
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.07);
    const stripH = isDesktop ? 154 : 132;
    const stripGrad = ctx.createLinearGradient(-w * 0.6, 0, w * 0.6, 0);
    stripGrad.addColorStop(0, 'rgba(255, 249, 230, 0.15)');
    stripGrad.addColorStop(0.25, cutIn.colour || '#ffd94a');
    stripGrad.addColorStop(0.75, '#fff4b8');
    stripGrad.addColorStop(1, 'rgba(255, 249, 230, 0.15)');
    ctx.fillStyle = stripGrad;
    ctx.fillRect(-w * 0.65, -stripH / 2, w * 1.3, stripH);
    ctx.lineWidth = 4;
    ctx.strokeStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-w * 0.65, -stripH / 2);
    ctx.lineTo(w * 0.65, -stripH / 2);
    ctx.moveTo(-w * 0.65, stripH / 2);
    ctx.lineTo(w * 0.65, stripH / 2);
    ctx.stroke();
    ctx.restore();

    // Caster's Pet zooming up large & swooping
    const petImg = assets && (assets[`${cutIn.petId}_atk`] || assets[`${cutIn.petId}_idle`]);
    const propImg = cutIn.fxAsset && assets ? assets[cutIn.fxAsset] : null;
    const spriteSize = isDesktop ? 168 : 132;

    if (cutIn.isOffensive) {
      // Phase 1 (0..0.52): Pet zooms in from left & swoops right; Phase 2 (0.35..1): Spell prop bursts large!
      const petPhase = Math.min(1, t / 0.55);
      const petX = cx - (isDesktop ? 140 : 88) + petPhase * (isDesktop ? 64 : 34);
      const petY = cy + 8 + Math.sin(t * 14) * 5;
      const petScale = 0.72 + Math.sin(petPhase * Math.PI * 0.65) * 0.36;
      if (petImg) {
        ctx.save();
        ctx.translate(petX, petY);
        ctx.scale(petScale, petScale);
        ctx.shadowColor = 'rgba(255, 240, 160, 0.85)';
        ctx.shadowBlur = 16;
        ctx.drawImage(petImg, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
        ctx.restore();
      }

      const propT = Math.max(0, Math.min(1, (t - 0.16) / 0.45));
      const propScale = propT > 0 ? (0.45 + Math.sin(propT * Math.PI * 0.65) * 0.72) : 0;
      const propX = cx + (isDesktop ? 105 : 68);
      const propY = cy - 4 + Math.cos(t * 18) * 4;
      if (propImg && propScale > 0.05) {
        ctx.save();
        ctx.translate(propX, propY);
        ctx.scale(propScale, propScale);
        ctx.shadowColor = cutIn.colour || '#ffd94a';
        ctx.shadowBlur = 22;
        ctx.drawImage(propImg, -spriteSize * 0.55, -spriteSize * 0.55, spriteSize * 1.1, spriteSize * 1.1);
        ctx.restore();
      } else if (cutIn.skillId === 'slime_splat' && propScale > 0.05) {
        // Bouncy cartoon green slime splash
        ctx.save();
        ctx.translate(propX, propY);
        ctx.scale(propScale, propScale);
        ctx.fillStyle = '#6ce058';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 44, 36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let d = 0; d < 5; d++) {
          const a = (d * Math.PI * 2) / 5 + t * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 52, Math.sin(a) * 44, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      // Defensive Skills: Pet swoops across with Rainbow Wand, Bubble Shield, or Golden 1x1!
      const petX = cx - (isDesktop ? 76 : 54) + Math.sin(t * Math.PI) * 26;
      const petY = cy + 6;
      if (petImg) {
        ctx.save();
        ctx.translate(petX, petY);
        ctx.scale(1.04, 1.04);
        ctx.shadowColor = '#fff6b8';
        ctx.shadowBlur = 16;
        ctx.drawImage(petImg, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
        ctx.restore();
      }
      const propX = cx + (isDesktop ? 88 : 58);
      const propY = cy - 4;
      if (propImg) {
        ctx.save();
        ctx.translate(propX, propY);
        ctx.rotate(Math.sin(t * 10) * 0.16);
        ctx.shadowColor = '#fff4a8';
        ctx.shadowBlur = 20;
        ctx.drawImage(propImg, -spriteSize * 0.52, -spriteSize * 0.52, spriteSize * 1.04, spriteSize * 1.04);
        ctx.restore();
      } else if (cutIn.skillId === 'bubble_shield') {
        ctx.save();
        ctx.translate(propX, propY);
        ctx.beginPath();
        ctx.arc(0, 0, 48 + Math.sin(t * 10) * 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(116, 228, 255, 0.45)';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ffffff';
        ctx.shadowColor = '#5cd6ff';
        ctx.shadowBlur = 18;
        ctx.stroke();
        ctx.restore();
      } else if (cutIn.skillId === 'golden_drop') {
        ctx.save();
        ctx.translate(propX - 32, propY - 32);
        drawBlock(ctx, 0, 0, 64, C.PIECES.H1, {});
        ctx.restore();
      }
    }

    // Sparkling stars around the cut-in
    for (let s = 0; s < 8; s++) {
      const a = (s * Math.PI) / 4 + t * 1.8;
      const dist = (isDesktop ? 130 : 94) + Math.sin(t * 12 + s) * 14;
      drawStar(ctx, cx + Math.cos(a) * dist * 1.35, cy + Math.sin(a) * dist * 0.65, 9, 3.6, 4);
      ctx.fillStyle = s % 2 === 0 ? '#ffe45c' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }

    // Big bold Skill Banner across upper-middle of cut-in
    const bannerY = cy - (isDesktop ? 92 : 80);
    const popScale = t < 0.16 ? 0.65 + (t / 0.16) * 0.45 : (t < 0.28 ? 1.1 - ((t - 0.16) / 0.12) * 0.1 : 1.0);
    ctx.save();
    ctx.translate(cx, bannerY);
    ctx.scale(popScale, popScale);
    const fontSize = isDesktop ? 38 : 28;
    ctx.font = `900 ${fontSize}px "Trebuchet MS", "Nunito", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(cutIn.bannerText, 0, 0);
    const bGrad = ctx.createLinearGradient(0, -fontSize / 2, 0, fontSize / 2);
    bGrad.addColorStop(0, '#fffbe0');
    bGrad.addColorStop(1, cutIn.colour || '#ffd94a');
    ctx.fillStyle = bGrad;
    ctx.fillText(cutIn.bannerText, 0, 0);
    ctx.restore();

    ctx.restore();
  }

  return {
    loadAssets,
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
