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
    const entries = [['meadow', 'assets/map_windmill_meadow.webp']];
    Object.values(C.PETS).forEach((pet) => {
      entries.push([`${pet.id}_idle`, pet.idleSrc]);
      entries.push([`${pet.id}_atk`, pet.atkSrc]);
    });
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
    const o = opts || {};
    const pad = Math.max(0.8, size * 0.045);
    const bx = x + pad;
    const by = y + pad;
    const bs = size - pad * 2;
    const r = Math.max(2.5, bs * 0.22);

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
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(bx + bs * 0.24, by + bs * 0.22, bs * 0.11, bs * 0.06, -0.45, 0, Math.PI * 2);
    ctx.fill();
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
    const pad = Math.max(1, size * 0.06);
    const bx = x + pad;
    const by = y + pad;
    const bs = size - pad * 2;
    const r = Math.max(2.5, bs * 0.22);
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
    ctx.restore();
  }

  function renderMainBoard(canvas, player, assets, timeSec) {
    const info = prepCanvas(canvas);
    if (!info || !player || !player.board) return;
    const { ctx, w, h } = info;
    const board = player.board;
    ctx.clearRect(0, 0, w, h);

    const frameW = Math.max(7, Math.min(11, Math.round(Math.min(w, h) * 0.036)));
    const availW = w - frameW * 2 - 4;
    const availH = h - frameW * 2 - 4;
    const cell = Math.floor(Math.min(availW / C.COLS, availH / C.VISIBLE_ROWS));
    const gridW = cell * C.COLS;
    const gridH = cell * C.VISIBLE_ROWS;
    const gx = Math.round((w - gridW) / 2);
    const gy = Math.round((h - gridH) / 2);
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

    // Pending Incoming Garbage Warning Pips on left wooden rail
    const pendingTotal = B.getPendingGarbageTotal(board);
    if (pendingTotal > 0) {
      const pips = Math.min(10, pendingTotal);
      const pipH = Math.max(6, Math.floor((gridH - 12) / 14));
      const pipW = Math.max(5, frameW - 3);
      for (let i = 0; i < pips; i++) {
        const py = gy + gridH - 6 - (i + 1) * (pipH + 2);
        roundRectPath(ctx, fx + 1.5, py, pipW, pipH, 2.5);
        ctx.fillStyle = i >= 4 ? '#ff5468' : '#ffad42';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }
    }

    // Inner grid crisp border
    roundRectPath(ctx, gx, gy, gridW, gridH, 5);
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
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

    const bob = Math.sin(timeSec * 3.4) * 2.5;
    const hop = player.petHopTimer > 0 ? Math.sin((player.petHopTimer / 0.55) * Math.PI) * 14 : 0;
    const spriteSize = Math.min(w * 0.88, h * 0.66);
    const sx = (w - spriteSize) / 2;
    const sy = h - spriteSize - 6 + bob - hop;

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(76, 43, 26, 0.24)';
    ctx.beginPath();
    ctx.ellipse(w / 2, h - 7, spriteSize * 0.34, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (img) {
      ctx.drawImage(img, sx, sy, spriteSize, spriteSize);
    } else {
      ctx.font = `${Math.round(spriteSize * 0.65)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pet.badge, w / 2, sy + spriteSize / 2);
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
      const by = Math.max(2, sy - bh - 4);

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

  function renderSpellArcs(canvas, spellArcs, anchors, timeSec) {
    const info = prepCanvas(canvas);
    if (!info) return;
    const { ctx, w, h } = info;
    ctx.clearRect(0, 0, w, h);
    if (!spellArcs || !spellArcs.length || !anchors) return;

    for (let i = 0; i < spellArcs.length; i++) {
      const arc = spellArcs[i];
      const from = anchors[arc.fromId];
      const to = anchors[arc.toId];
      if (!from || !to) continue;

      const t = Math.max(0, Math.min(1, arc.timer / arc.duration));
      // Quadratic Bézier control point curving gracefully across the arena
      const horizSpan = Math.abs(to.x - from.x);
      const curveSwing = horizSpan < 80 ? -92 : (from.x <= to.x ? -36 : 36);
      const midX = (from.x + to.x) / 2 + curveSwing;
      const midY = Math.min(from.y, to.y) - 52;

      const pointAt = (u) => {
        const inv = 1 - u;
        return {
          x: inv * inv * from.x + 2 * inv * u * midX + u * u * to.x,
          y: inv * inv * from.y + 2 * inv * u * midY + u * u * to.y,
        };
      };

      // Glowing trail segments
      ctx.save();
      ctx.lineCap = 'round';
      for (let s = 0; s < 6; s++) {
        const u0 = Math.max(0, t - (s + 1) * 0.055);
        const u1 = Math.max(0, t - s * 0.055);
        const p0 = pointAt(u0);
        const p1 = pointAt(u1);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = arc.colour || '#ffd94a';
        ctx.globalAlpha = Math.max(0, (1 - s / 6) * 0.85);
        ctx.lineWidth = Math.max(2, 10 - s * 1.4);
        ctx.stroke();
      }

      // Main projectile orb + icon
      const cur = pointAt(t);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(cur.x, cur.y, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#fff9e6';
      ctx.shadowColor = arc.colour || '#ffd94a';
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arc.icon || '✨', cur.x, cur.y + 1);

      // Trailing sparkles
      for (let k = 0; k < 3; k++) {
        const sp = pointAt(Math.max(0, t - 0.06 * (k + 1)));
        drawStar(ctx, sp.x + Math.sin(timeSec * 12 + k) * 6, sp.y + Math.cos(timeSec * 12 + k) * 6, 4.5, 1.8, 4);
        ctx.fillStyle = '#ffe45c';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  return {
    loadAssets,
    renderMainBoard,
    renderNextQueue,
    renderHoldPiece,
    renderPetStage,
    renderRivalBoard,
    renderSpellArcs,
  };
});
