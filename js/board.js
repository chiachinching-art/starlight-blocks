/* js/board.js — Pure 10x20 Tetris Board Engine for Starlight Blocks */
(function (root, factory) {
  const C = typeof module === 'object' && module.exports
    ? require('./constants.js')
    : root.StarlightBlocksConstants;
  const api = factory(C);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksBoard = api;
})(typeof window !== 'undefined' ? window : globalThis, function (C) {
  'use strict';

  function createEmptyGrid() {
    const g = new Array(C.TOTAL_ROWS);
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      g[y] = new Array(C.COLS).fill(0);
    }
    return g;
  }

  function shuffleBag(rng) {
    const bag = C.BAG_TYPES.slice();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }
    return bag;
  }

  function getActiveCells(piece) {
    if (!piece) return [];
    const def = C.PIECES[piece.type];
    if (!def) return [];
    const rot = ((piece.rot % 4) + 4) % 4;
    const offsets = def.rotations[rot];
    const cells = new Array(offsets.length);
    for (let i = 0; i < offsets.length; i++) {
      cells[i] = { x: piece.x + offsets[i][0], y: piece.y + offsets[i][1] };
    }
    return cells;
  }

  function canPlace(board, piece) {
    const cells = getActiveCells(piece);
    for (let i = 0; i < cells.length; i++) {
      const cx = cells[i].x;
      const cy = cells[i].y;
      if (cx < 0 || cx >= C.COLS || cy >= C.TOTAL_ROWS) return false;
      if (cy >= 0 && board.grid[cy][cx] !== 0) return false;
    }
    return true;
  }

  function getStackHeight(board) {
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0) return C.TOTAL_ROWS - y;
      }
    }
    return 0;
  }

  function getDangerLevel(board) {
    const h = getStackHeight(board);
    if (h >= 14) return 'red';
    if (h >= 9) return 'amber';
    return 'green';
  }

  function pullFromBag(board) {
    if (!board.bag.length) board.bag = shuffleBag(board.rng);
    return board.bag.pop();
  }

  function ensureNextQueue(board) {
    const diff = C.DIFFICULTIES[board.difficulty] || C.DIFFICULTIES.family;
    while (board.nextQueue.length < 5) {
      board.queuedCounter++;
      let nextType = null;
      if (diff.helperCadence > 0) {
        const lastQueued = board.nextQueue.length ? board.nextQueue[board.nextQueue.length - 1] : null;
        if (board.queuedCounter % diff.helperCadence === 0 && lastQueued !== 'H1') {
          nextType = 'H1';
        }
      }
      if (!nextType) nextType = pullFromBag(board);
      board.nextQueue.push(nextType);
    }
  }

  function getSpawnY(type, rot) {
    const def = C.PIECES[type];
    const offsets = def ? def.rotations[((rot || 0) % 4 + 4) % 4] : [[0, 0]];
    let minOffY = offsets[0][1];
    for (let i = 1; i < offsets.length; i++) {
      if (offsets[i][1] < minOffY) minOffY = offsets[i][1];
    }
    // Place top row of piece at row 0 of visible grid so first falling piece is immediately visible!
    return C.BUFFER_ROWS - minOffY;
  }

  function spawnPieceOfType(board, type, initialRot) {
    const rot = ((initialRot || 0) % 4 + 4) % 4;
    const x = 3;
    const baseY = getSpawnY(type, rot);
    const tries = [baseY, baseY - 1, baseY - 2];
    for (let i = 0; i < tries.length; i++) {
      const candidate = { type, rot, x, y: tries[i] };
      if (canPlace(board, candidate)) {
        board.active = candidate;
        board.gravityTimer = 0;
        board.lockTimer = 0;
        board.lockResets = 0;
        return { spawned: true, toppedOut: false };
      }
    }
    board.active = null;
    return { spawned: false, toppedOut: true };
  }

  function spawnNextPiece(board) {
    const diff = C.DIFFICULTIES[board.difficulty] || C.DIFFICULTIES.family;
    ensureNextQueue(board);
    // Kid extra-care safety: if stack height >= 10 and neither active nor next is H1, help out
    if (
      diff.helperCadence > 0 &&
      getStackHeight(board) >= 10 &&
      board.lastSpawnedType !== 'H1' &&
      board.nextQueue[0] !== 'H1'
    ) {
      board.nextQueue[0] = 'H1';
    }
    const type = board.nextQueue.shift();
    ensureNextQueue(board);
    board.lastSpawnedType = type;
    board.holdUsedThisTurn = false;
    const initRot = board.nextInitialRot || 0;
    board.nextInitialRot = 0;
    if (board.mysteryRibbonRemaining > 0) {
      board.mysteryRibbonRemaining = Math.max(0, board.mysteryRibbonRemaining - 1);
    }
    return spawnPieceOfType(board, type, initRot);
  }

  function createBoard(opts) {
    const o = opts || {};
    const rng = typeof o.rng === 'function' ? o.rng : Math.random;
    const difficulty = C.DIFFICULTIES[o.difficulty] ? o.difficulty : 'family';
    const board = {
      difficulty,
      pureClassic: !!o.pureClassic,
      rng,
      grid: createEmptyGrid(),
      bag: [],
      nextQueue: [],
      queuedCounter: 0,
      lastSpawnedType: null,
      active: null,
      holdType: null,
      holdUsedThisTurn: false,
      gravityTimer: 0,
      lockTimer: 0,
      lockResets: 0,
      elapsedSec: 0,
      linesClearedTotal: 0,
      piecesPlaced: 0,
      sunsetSpeedMult: 1.0,
      starlightSpeedMult: 1.0,
      combo: 0,
      score: 0,
      pendingGarbage: [],
      bubbleShield: false,
      bubbleExpandTimer: 0,
      bubbleExpandMax: 0.52,
      rescueImmunityTimer: 0,
      frostLockTimer: 0,
      frostLockMax: 0,
      frostLockKid: false,
      slimeSplatTimer: 0,
      slimeSplatMax: 0,
      slimeSplatKid: false,
      slimeCorner: 'right',
      slimeColour: '#6ce058',
      slimeImpactTimer: 0,
      mirrorFlipTimer: 0,
      mirrorSheenTimer: 0,
      mirrorSheenMax: 0.65,
      mirrorSheenKid: false,
      rainbowWaveTimer: 0,
      thunderFlashTimer: 0,
      thunderFx: null,
      meteorFx: null,
      starSweepFx: null,
      goldenDropFx: null,
      rainbowBeamFx: null,
      giggleTwistFx: null,
      magnetFixFx: null,
      rowScrambleFx: null,
      mysteryRibbonRemaining: 0,
      mysteryRibbonKid: false,
      mysteryRibbonPopTimer: 0,
      mysteryRibbonPopMax: 0.58,
      nextInitialRot: 0,
      squishTimer: 0,
      squishCells: [],
      thumpTimer: 0,
      joltTimer: 0,
      joltMax: 0.34,
      garbageRiseTimer: 0,
      garbageRiseMax: 0.36,
      garbageRiseRows: 0,
      garbageRiseStyle: 'normal',
      dropStreaks: [],
      callouts: [],
      clearFlashTimer: 0,
      clearFlashRows: [],
      sparkleBursts: [],
      lastLockY: C.TOTAL_ROWS - 1,
    };
    ensureNextQueue(board);
    spawnNextPiece(board);
    return board;
  }

  function computeGhostPiece(board) {
    if (!board.active) return { cells: [], dropDistance: 0 };
    const test = {
      type: board.active.type,
      rot: board.active.rot,
      x: board.active.x,
      y: board.active.y,
    };
    let dist = 0;
    while (canPlace(board, { type: test.type, rot: test.rot, x: test.x, y: test.y + 1 })) {
      test.y++;
      dist++;
    }
    return { cells: getActiveCells(test), dropDistance: dist };
  }

  function isGrounded(board) {
    if (!board.active) return false;
    return !canPlace(board, {
      type: board.active.type,
      rot: board.active.rot,
      x: board.active.x,
      y: board.active.y + 1,
    });
  }

  function resetLockIfAllowed(board) {
    if (board.lockTimer > 0 && board.lockResets < C.MAX_LOCK_RESETS) {
      board.lockTimer = 0;
      board.lockResets++;
    }
  }

  function movePiece(board, dx, dy) {
    if (!board.active) return false;
    const candidate = {
      type: board.active.type,
      rot: board.active.rot,
      x: board.active.x + dx,
      y: board.active.y + dy,
    };
    if (!canPlace(board, candidate)) return false;
    board.active = candidate;
    if (dx !== 0) resetLockIfAllowed(board);
    if (dy > 0) board.gravityTimer = 0;
    return true;
  }

  function rotatePiece(board, dir) {
    if (!board.active) return false;
    if (board.active.type === 'O' || board.active.type === 'H1') return true;
    const oldRot = board.active.rot;
    const newRot = ((oldRot + (dir < 0 ? -1 : 1)) % 4 + 4) % 4;
    const key = `${oldRot}>${newRot}`;
    const table = board.active.type === 'I' ? C.I_KICKS : C.SRS_KICKS;
    const kicks = table[key] || [[0, 0]];
    for (let i = 0; i < kicks.length; i++) {
      const candidate = {
        type: board.active.type,
        rot: newRot,
        x: board.active.x + kicks[i][0],
        y: board.active.y + kicks[i][1],
      };
      if (canPlace(board, candidate)) {
        board.active = candidate;
        resetLockIfAllowed(board);
        return true;
      }
    }
    return false;
  }

  function canSpawnType(board, type, initialRot) {
    const rot = ((initialRot || 0) % 4 + 4) % 4;
    const x = 3;
    const baseY = getSpawnY(type, rot);
    return (
      canPlace(board, { type, rot, x, y: baseY }) ||
      canPlace(board, { type, rot, x, y: baseY - 1 }) ||
      canPlace(board, { type, rot, x, y: baseY - 2 })
    );
  }

  function nudgeActiveAboveCollisions(board) {
    while (board.active && !canPlace(board, board.active) && board.active.y > 0) {
      board.active.y -= 1;
    }
  }

  function holdPiece(board) {
    if (!board.active || board.holdUsedThisTurn) return false;
    const currentType = board.active.type;
    if (board.holdType) {
      if (!canSpawnType(board, board.holdType, 0)) return false;
      const swapType = board.holdType;
      board.holdType = currentType;
      board.holdUsedThisTurn = true;
      spawnPieceOfType(board, swapType, 0);
      return true;
    }
    ensureNextQueue(board);
    const nextType = board.nextQueue[0];
    if (!nextType || !canSpawnType(board, nextType, board.nextInitialRot || 0)) return false;
    board.holdType = currentType;
    const next = spawnNextPiece(board);
    board.holdUsedThisTurn = true;
    return next.spawned;
  }

  function getPendingGarbageTotal(board) {
    let sum = 0;
    for (let i = 0; i < board.pendingGarbage.length; i++) {
      sum += board.pendingGarbage[i].rows;
    }
    return sum;
  }

  function queueGarbage(board, rows, opts) {
    const o = opts || {};
    let amount = Math.max(0, Math.floor(rows || 0));
    if (amount <= 0) return { queued: 0, blockedByShield: false };
    if (board.rescueImmunityTimer > 0) return { queued: 0, blockedByShield: false };
    if (board.bubbleShield) {
      board.bubbleShield = false;
      return { queued: 0, blockedByShield: true };
    }
    const diff = C.DIFFICULTIES[board.difficulty] || C.DIFFICULTIES.family;
    if (diff.halveIncoming && !o.skipKidHalving) {
      amount = Math.floor(amount / 2);
      if (amount <= 0) return { queued: 0, blockedByShield: false };
    }
    // Global Breathing Room: cap total incoming warning garbage at MAX_PENDING_GARBAGE (4 rows)
    const maxPending = C.MAX_PENDING_GARBAGE || 4;
    const currentPending = getPendingGarbageTotal(board);
    const room = Math.max(0, maxPending - currentPending);
    amount = Math.min(amount, room);
    if (amount <= 0) return { queued: 0, blockedByShield: false };
    const delay = o.delay != null ? o.delay : C.WARNING_DELAY_SEC;
    board.pendingGarbage.push({
      rows: amount,
      timer: delay,
      maxTimer: delay,
      gapWidth: diff.easyGapWidth || 1,
      fromId: o.fromId || null,
      style: o.style || 'normal',
    });
    return { queued: amount, blockedByShield: false };
  }

  function cancelPendingGarbage(board, attackRows) {
    let remaining = attackRows;
    let cancelled = 0;
    while (remaining > 0 && board.pendingGarbage.length > 0) {
      const head = board.pendingGarbage[0];
      if (head.rows <= remaining) {
        cancelled += head.rows;
        remaining -= head.rows;
        board.pendingGarbage.shift();
      } else {
        head.rows -= remaining;
        cancelled += remaining;
        remaining = 0;
      }
    }
    return { cancelled, surplus: remaining };
  }

  function applyPendingGarbage(board) {
    let totalAdded = 0;
    let toppedOut = false;
    let riseStyle = 'normal';
    while (board.pendingGarbage.length > 0 && board.pendingGarbage[0].timer <= 0) {
      const item = board.pendingGarbage.shift();
      if (item.style && item.style !== 'normal') riseStyle = item.style;
      const gapWidth = Math.max(1, Math.min(2, item.gapWidth || 1));
      const maxStart = C.COLS - gapWidth;
      const gapCol = Math.floor(board.rng() * (maxStart + 1));
      for (let r = 0; r < item.rows; r++) {
        // Check if top buffer row has occupied cells pushed off
        if (board.grid[0].some((v) => v !== 0)) toppedOut = true;
        board.grid.shift();
        const newRow = new Array(C.COLS).fill(C.GARBAGE_STYLE.code);
        for (let g = 0; g < gapWidth; g++) newRow[gapCol + g] = 0;
        board.grid.push(newRow);
        totalAdded++;
      }
    }
    if (totalAdded > 0) {
      board.garbageRiseTimer = 0.36;
      board.garbageRiseMax = 0.36;
      board.garbageRiseRows = totalAdded;
      board.garbageRiseStyle = riseStyle;
      board.thumpTimer = C.BOARD_THUMP_SEC;
      if (riseStyle === 'thunder' || riseStyle === 'meteor' || riseStyle === 'slime') {
        board.joltTimer = 0.34;
        board.joltMax = 0.34;
      }
      nudgeActiveAboveCollisions(board);
    }
    return { addedRows: totalAdded, toppedOut };
  }

  function lockActivePiece(board) {
    if (!board.active) {
      return {
        locked: false,
        linesCleared: 0,
        attackSent: 0,
        cancelledRows: 0,
        countered: false,
        coinsEarned: 0,
        combo: board.combo,
        toppedOut: false,
      };
    }

    const def = C.PIECES[board.active.type];
    const cells = getActiveCells(board.active);
    let maxY = 0;
    let allAboveVisible = true;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.y >= 0 && c.y < C.TOTAL_ROWS && c.x >= 0 && c.x < C.COLS) {
        board.grid[c.y][c.x] = def.code;
        if (c.y >= C.BUFFER_ROWS) allAboveVisible = false;
        if (c.y > maxY) maxY = c.y;
      }
    }

    board.squishTimer = C.LAND_SQUISH_SEC;
    board.squishCells = cells.map((c) => ({ x: c.x, y: c.y }));
    board.lastLockY = maxY;
    board.active = null;
    board.piecesPlaced = (board.piecesPlaced || 0) + 1;

    // Detect full lines
    const fullRows = [];
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      let full = true;
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] === 0) {
          full = false;
          break;
        }
      }
      if (full) fullRows.push(y);
    }

    const linesCleared = fullRows.length;
    let attackSent = 0;
    let cancelledRows = 0;
    let countered = false;
    let counterTargetId = null;
    let lineCoins = 0;
    const pieceCoins = (!board.pureClassic && (board.piecesPlaced % (C.PIECES_PER_COIN || 3) === 0)) ? 1 : 0;

    if (linesCleared > 0) {
      board.clearFlashTimer = C.CLEAR_FLASH_SEC;
      board.clearFlashRows = fullRows.slice();
      for (let i = 0; i < fullRows.length; i++) {
        board.sparkleBursts.push({
          row: fullRows[i] - C.BUFFER_ROWS,
          timer: 0.48,
          maxTimer: 0.48,
        });
      }
      for (let i = fullRows.length - 1; i >= 0; i--) {
        board.grid.splice(fullRows[i], 1);
      }
      while (board.grid.length < C.TOTAL_ROWS) {
        board.grid.unshift(new Array(C.COLS).fill(0));
      }

      board.combo++;
      board.linesClearedTotal += linesCleared;
      board.score += [0, 100, 300, 500, 800][Math.min(4, linesCleared)] * Math.max(1, board.combo);

      // Chunky bouncy arcade callouts for multi-line clears & combos
      const clearRowAvg = fullRows.reduce((s, r) => s + (r - C.BUFFER_ROWS), 0) / fullRows.length;
      if (linesCleared >= 4) {
        board.callouts.push({ text: 'STARLIGHT!', colour: '#ffd94a', accent: '#ff7086', row: clearRowAvg, timer: C.CALLOUT_SEC, maxTimer: C.CALLOUT_SEC, big: true });
      } else if (linesCleared === 3) {
        board.callouts.push({ text: 'TRIPLE!', colour: '#ff9d47', accent: '#fff3a8', row: clearRowAvg, timer: C.CALLOUT_SEC, maxTimer: C.CALLOUT_SEC, big: true });
      } else if (linesCleared === 2) {
        board.callouts.push({ text: 'DOUBLE!', colour: '#5cc9ff', accent: '#fff9e6', row: clearRowAvg, timer: C.CALLOUT_SEC, maxTimer: C.CALLOUT_SEC, big: false });
      }
      if (board.combo >= 2) {
        board.callouts.push({
          text: `COMBO x${board.combo}!`,
          colour: '#6ce077',
          accent: '#fffbe0',
          row: Math.max(2, clearRowAvg - (linesCleared >= 2 ? 2.2 : 0.6)),
          timer: C.CALLOUT_SEC,
          maxTimer: C.CALLOUT_SEC,
          big: board.combo >= 3,
        });
      }

      const baseAttack = C.LINE_ATTACK_TABLE[Math.min(4, linesCleared)] || 0;
      const comboBonus = board.combo >= 3 ? Math.min(2, board.combo - 2) : (board.combo === 2 && linesCleared === 1 ? 1 : 0);
      const rawAttack = baseAttack + comboBonus;

      // Rival Tennis Bounce-Back: clearing any line in time cancels incoming warning rows & bounces surplus straight back!
      const diff = C.DIFFICULTIES[board.difficulty] || C.DIFFICULTIES.family;
      if (diff.counterCancel && board.pendingGarbage.length > 0) {
        counterTargetId = board.pendingGarbage[0].fromId || null;
        const cancelPower = Math.max(rawAttack, linesCleared);
        const res = cancelPendingGarbage(board, cancelPower);
        cancelledRows = res.cancelled;
        attackSent = Math.max(0, rawAttack - cancelledRows);
        countered = cancelledRows > 0;
        if (countered) {
          board.callouts.push({
            text: 'COUNTER!',
            colour: '#5cc9ff',
            accent: '#fffbe0',
            row: Math.max(3, clearRowAvg - 1.2),
            timer: C.CALLOUT_SEC,
            maxTimer: C.CALLOUT_SEC,
            big: true,
          });
        }
      } else {
        attackSent = rawAttack;
      }
      if (board.callouts.length > 3) board.callouts.splice(0, board.callouts.length - 3);

      if (!board.pureClassic) {
        const baseCoins = C.LINE_COIN_TABLE[Math.min(4, linesCleared)] || 0;
        const comboCoins = board.combo >= 2 ? 1 : 0;
        lineCoins = baseCoins + comboCoins;
      }
    } else {
      board.combo = 0;
      // Ready garbage rises on non-clearing lock
      const garb = applyPendingGarbage(board);
      if (garb.toppedOut) allAboveVisible = true;
    }

    const coinsEarned = lineCoins + pieceCoins;
    const spawned = spawnNextPiece(board);
    const toppedOut = allAboveVisible || spawned.toppedOut;

    return {
      locked: true,
      linesCleared,
      clearedRows: fullRows.map((r) => r - C.BUFFER_ROWS),
      attackSent,
      cancelledRows,
      countered,
      counterTargetId,
      lineCoins,
      pieceCoins,
      coinsEarned,
      combo: board.combo,
      toppedOut,
    };
  }

  function hardDrop(board) {
    if (!board.active) return lockActivePiece(board);
    const def = C.PIECES[board.active.type];
    const startCells = getActiveCells(board.active);
    const ghost = computeGhostPiece(board);
    if (ghost.dropDistance >= 2 && def) {
      const cols = new Map();
      for (let i = 0; i < startCells.length; i++) {
        const c = startCells[i];
        const topVis = Math.max(0, c.y - C.BUFFER_ROWS);
        const botVis = Math.min(C.VISIBLE_ROWS - 1, c.y + ghost.dropDistance - C.BUFFER_ROWS);
        const prev = cols.get(c.x);
        if (!prev) cols.set(c.x, { topVis, botVis });
        else {
          prev.topVis = Math.min(prev.topVis, topVis);
          prev.botVis = Math.max(prev.botVis, botVis);
        }
      }
      cols.forEach((span, colX) => {
        board.dropStreaks.push({
          x: colX,
          yStart: span.topVis,
          yEnd: span.botVis,
          colour: def.fill,
          highlight: def.highlight,
          timer: C.DROP_STREAK_SEC,
          maxTimer: C.DROP_STREAK_SEC,
        });
      });
      if (board.dropStreaks.length > 16) board.dropStreaks.splice(0, board.dropStreaks.length - 16);
    }
    board.active.y += ghost.dropDistance;
    board.score += ghost.dropDistance * 2;
    board.thumpTimer = C.BOARD_THUMP_SEC;
    return lockActivePiece(board);
  }

  function getFallInterval(board) {
    const diff = C.DIFFICULTIES[board.difficulty] || C.DIFFICULTIES.family;
    const minutes = board.elapsedSec / 60;
    const base = Math.max(diff.minFallSec, diff.fallSec - minutes * diff.rampPerMin);
    return base * (board.sunsetSpeedMult || 1.0) * (board.starlightSpeedMult || 1.0);
  }

  function stepBoard(board, dt, softDropHeld) {
    const safeDt = Math.max(0, Math.min(0.1, dt || 0));
    board.elapsedSec += safeDt;

    if (board.squishTimer > 0) board.squishTimer = Math.max(0, board.squishTimer - safeDt);
    if (board.thumpTimer > 0) board.thumpTimer = Math.max(0, board.thumpTimer - safeDt);
    if (board.joltTimer > 0) board.joltTimer = Math.max(0, board.joltTimer - safeDt);
    if (board.garbageRiseTimer > 0) board.garbageRiseTimer = Math.max(0, board.garbageRiseTimer - safeDt);
    if (board.clearFlashTimer > 0) board.clearFlashTimer = Math.max(0, board.clearFlashTimer - safeDt);
    if (board.rescueImmunityTimer > 0) board.rescueImmunityTimer = Math.max(0, board.rescueImmunityTimer - safeDt);
    if (board.bubbleExpandTimer > 0) board.bubbleExpandTimer = Math.max(0, board.bubbleExpandTimer - safeDt);
    if (board.frostLockTimer > 0) board.frostLockTimer = Math.max(0, board.frostLockTimer - safeDt);
    if (board.slimeSplatTimer > 0) board.slimeSplatTimer = Math.max(0, board.slimeSplatTimer - safeDt);
    if (board.slimeImpactTimer > 0) board.slimeImpactTimer = Math.max(0, board.slimeImpactTimer - safeDt);
    if (board.mirrorFlipTimer > 0) board.mirrorFlipTimer = Math.max(0, board.mirrorFlipTimer - safeDt);
    if (board.mirrorSheenTimer > 0) board.mirrorSheenTimer = Math.max(0, board.mirrorSheenTimer - safeDt);
    if (board.rainbowWaveTimer > 0) board.rainbowWaveTimer = Math.max(0, board.rainbowWaveTimer - safeDt);
    if (board.thunderFlashTimer > 0) board.thunderFlashTimer = Math.max(0, board.thunderFlashTimer - safeDt);
    if (board.mysteryRibbonPopTimer > 0) board.mysteryRibbonPopTimer = Math.max(0, board.mysteryRibbonPopTimer - safeDt);
    if (board.rainbowBeamFx) {
      board.rainbowBeamFx.timer -= safeDt;
      if (board.rainbowBeamFx.timer <= 0) board.rainbowBeamFx = null;
    }
    if (board.meteorFx) {
      board.meteorFx.timer -= safeDt;
      if (board.meteorFx.timer <= 0) board.meteorFx = null;
    }
    if (board.starSweepFx) {
      board.starSweepFx.timer -= safeDt;
      if (board.starSweepFx.timer <= 0) board.starSweepFx = null;
    }
    if (board.goldenDropFx) {
      board.goldenDropFx.timer -= safeDt;
      if (board.goldenDropFx.timer <= 0) board.goldenDropFx = null;
    }
    if (board.thunderFx) {
      board.thunderFx.timer -= safeDt;
      if (board.thunderFx.timer <= 0) board.thunderFx = null;
    }
    if (board.giggleTwistFx) {
      board.giggleTwistFx.timer -= safeDt;
      if (board.giggleTwistFx.timer <= 0) board.giggleTwistFx = null;
    }
    if (board.magnetFixFx) {
      board.magnetFixFx.timer -= safeDt;
      if (board.magnetFixFx.timer <= 0) board.magnetFixFx = null;
    }
    if (board.rowScrambleFx) {
      board.rowScrambleFx.timer -= safeDt;
      if (board.rowScrambleFx.timer <= 0) board.rowScrambleFx = null;
    }

    for (let i = board.dropStreaks.length - 1; i >= 0; i--) {
      board.dropStreaks[i].timer -= safeDt;
      if (board.dropStreaks[i].timer <= 0) board.dropStreaks.splice(i, 1);
    }
    for (let i = board.callouts.length - 1; i >= 0; i--) {
      board.callouts[i].timer -= safeDt;
      if (board.callouts[i].timer <= 0) board.callouts.splice(i, 1);
    }
    for (let i = board.sparkleBursts.length - 1; i >= 0; i--) {
      board.sparkleBursts[i].timer -= safeDt;
      if (board.sparkleBursts[i].timer <= 0) board.sparkleBursts.splice(i, 1);
    }

    for (let i = 0; i < board.pendingGarbage.length; i++) {
      if (board.pendingGarbage[i].timer > 0) {
        board.pendingGarbage[i].timer = Math.max(0, board.pendingGarbage[i].timer - safeDt);
      }
    }

    if (!board.active) return { locked: false };

    const baseInterval = getFallInterval(board);
    const interval = softDropHeld ? Math.min(0.055, baseInterval * 0.14) : baseInterval;

    if (isGrounded(board)) {
      board.lockTimer += safeDt * (softDropHeld ? 2.2 : 1);
      if (board.lockTimer >= C.LOCK_DELAY_SEC) {
        return lockActivePiece(board);
      }
    } else {
      board.lockTimer = 0;
      board.gravityTimer += safeDt;
      while (board.gravityTimer >= interval) {
        board.gravityTimer -= interval;
        if (movePiece(board, 0, 1)) {
          if (softDropHeld) board.score += 1;
        } else {
          break;
        }
      }
    }

    return { locked: false };
  }

  function applyStarSweep(board) {
    let clearedRows = 0;
    const poppedBlocks = [];
    for (let i = 0; i < 2; i++) {
      const bottom = board.grid[C.TOTAL_ROWS - 1];
      if (bottom.some((v) => v !== 0)) {
        const visRow = C.VISIBLE_ROWS - 1 - i;
        for (let x = 0; x < C.COLS; x++) {
          if (bottom[x] !== 0) {
            poppedBlocks.push({ x, row: visRow, code: bottom[x] });
          }
        }
        board.grid.pop();
        board.grid.unshift(new Array(C.COLS).fill(0));
        clearedRows++;
      }
    }
    board.starSweepFx = {
      timer: 0.78,
      maxTimer: 0.78,
      poppedBlocks,
      dropRows: clearedRows,
    };
    if (clearedRows > 0) {
      board.thumpTimer = C.BOARD_THUMP_SEC;
      board.sparkleBursts.push({ row: C.VISIBLE_ROWS - 1, timer: 0.55, maxTimer: 0.55 });
      board.sparkleBursts.push({ row: C.VISIBLE_ROWS - 2, timer: 0.55, maxTimer: 0.55 });
    }
    return { clearedRows };
  }

  function applyGoldenDrop(board) {
    ensureNextQueue(board);
    board.nextQueue.unshift('H1');
    board.goldenDropFx = { timer: 0.82, maxTimer: 0.82 };
    return true;
  }

  function applyRainbowBeam(board) {
    // Find tallest occupied column (lowest y index with a block)
    let bestCol = -1;
    let bestTopY = C.TOTAL_ROWS;
    for (let x = 0; x < C.COLS; x++) {
      for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
        if (board.grid[y][x] !== 0) {
          if (y < bestTopY) {
            bestTopY = y;
            bestCol = x;
          }
          break;
        }
      }
    }
    if (bestCol === -1) {
      const col = Math.floor(C.COLS / 2);
      board.rainbowBeamFx = { col, timer: 0.85, maxTimer: 0.85, zappedBlocks: [] };
      return { zapped: 0, col };
    }
    let zapped = 0;
    const zappedBlocks = [];
    for (let y = bestTopY; y < C.TOTAL_ROWS && zapped < 4; y++) {
      if (board.grid[y][bestCol] !== 0) {
        const prevCode = board.grid[y][bestCol];
        board.grid[y][bestCol] = 0;
        zappedBlocks.push({ col: bestCol, row: y - C.BUFFER_ROWS, code: prevCode, order: zapped });
        zapped++;
      }
    }
    board.rainbowBeamFx = { col: bestCol, timer: 0.92, maxTimer: 0.92, zappedBlocks };
    if (zappedBlocks.length) {
      board.sparkleBursts.push({ row: zappedBlocks[0].row, timer: 0.55, maxTimer: 0.55 });
    }
    return { zapped, col: bestCol };
  }

  function applyMagnetFix(board) {
    let movedCells = 0;
    const moves = [];
    const topY = Math.max(C.BUFFER_ROWS, C.TOTAL_ROWS - 6);
    for (let x = 0; x < C.COLS; x++) {
      // Compact occupied cells downward within the bottom 6 rows
      let writeY = C.TOTAL_ROWS - 1;
      for (let y = C.TOTAL_ROWS - 1; y >= topY; y--) {
        const val = board.grid[y][x];
        if (val !== 0) {
          if (y !== writeY) {
            board.grid[writeY][x] = val;
            board.grid[y][x] = 0;
            moves.push({ x, fromRow: y - C.BUFFER_ROWS, toRow: writeY - C.BUFFER_ROWS, code: val });
            movedCells++;
          }
          writeY--;
        }
      }
    }
    nudgeActiveAboveCollisions(board);
    board.magnetFixFx = { timer: 0.68, maxTimer: 0.68, moves };
    board.sparkleBursts.push({ row: C.VISIBLE_ROWS - 2, timer: 0.5, maxTimer: 0.5 });
    return { movedCells };
  }

  function applyRowScrambler(board, isKid) {
    const occupiedRows = [];
    for (let y = C.TOTAL_ROWS - 1; y >= C.BUFFER_ROWS; y--) {
      if (board.grid[y].some((v) => v !== 0)) occupiedRows.push(y);
      if (occupiedRows.length >= 3) break;
    }
    if (!occupiedRows.length) return { rowsScrambled: 0 };
    const count = isKid ? 1 : Math.min(occupiedRows.length, occupiedRows.length >= 3 ? 3 : 2);
    const fxRows = [];
    for (let i = 0; i < count; i++) {
      const y = occupiedRows[i];
      const shift = i % 2 === 0 ? 1 : -1;
      const row = board.grid[y].slice();
      for (let x = 0; x < C.COLS; x++) {
        const nx = (x + shift + C.COLS) % C.COLS;
        board.grid[y][nx] = row[x];
      }
      fxRows.push({ row: y - C.BUFFER_ROWS, shift });
    }
    board.rowScrambleFx = { timer: 0.64, maxTimer: 0.64, rows: fxRows };
    nudgeActiveAboveCollisions(board);
    return { rowsScrambled: count };
  }

  function applyGiggleTwist(board, isKid) {
    if (isKid) {
      board.nextInitialRot = ((board.nextInitialRot || 0) + 1) % 4;
      board.giggleTwistFx = { timer: 0.72, maxTimer: 0.72, mode: 'next' };
      return { twisted: true, mode: 'next' };
    }
    if (!board.active) return { twisted: false, mode: 'active' };
    const ok = rotatePiece(board, 1);
    board.giggleTwistFx = { timer: 0.72, maxTimer: 0.72, mode: 'active' };
    return { twisted: ok, mode: 'active' };
  }

  function applyRescueClear(board) {
    const h = getStackHeight(board);
    const toClear = Math.max(1, Math.min(10, Math.ceil(h / 2)));
    for (let i = 0; i < toClear; i++) {
      board.grid.pop();
      board.grid.unshift(new Array(C.COLS).fill(0));
    }
    board.pendingGarbage = [];
    board.rescueImmunityTimer = C.RESCUE_IMMUNITY_SEC;
    board.slimeSplatTimer = 0;
    board.frostLockTimer = 0;
    board.mirrorFlipTimer = 0;
    if (!board.active) {
      spawnNextPiece(board);
    }
    board.sparkleBursts.push({ row: C.VISIBLE_ROWS - 3, timer: 0.65, maxTimer: 0.65 });
    return { clearedRows: toClear };
  }

  function getSilhouette(board) {
    const out = new Uint8Array(C.COLS * C.VISIBLE_ROWS);
    for (let vy = 0; vy < C.VISIBLE_ROWS; vy++) {
      const gy = vy + C.BUFFER_ROWS;
      const row = board.grid[gy];
      const base = vy * C.COLS;
      for (let x = 0; x < C.COLS; x++) {
        out[base + x] = row[x];
      }
    }
    if (board.active) {
      const def = C.PIECES[board.active.type];
      const cells = getActiveCells(board.active);
      for (let i = 0; i < cells.length; i++) {
        const vy = cells[i].y - C.BUFFER_ROWS;
        if (vy >= 0 && vy < C.VISIBLE_ROWS && cells[i].x >= 0 && cells[i].x < C.COLS) {
          out[vy * C.COLS + cells[i].x] = def.code;
        }
      }
    }
    return out;
  }

  function hydrateBoardFromSilhouette(board, sil) {
    if (!board || !sil || sil.length < C.COLS * C.VISIBLE_ROWS) return false;
    for (let y = 0; y < C.BUFFER_ROWS; y++) board.grid[y].fill(0);
    for (let vy = 0; vy < C.VISIBLE_ROWS; vy++) {
      const gy = vy + C.BUFFER_ROWS;
      const base = vy * C.COLS;
      for (let x = 0; x < C.COLS; x++) {
        board.grid[gy][x] = sil[base + x] || 0;
      }
    }
    if (!board.active || !canPlace(board, board.active)) {
      spawnNextPiece(board);
    }
    return true;
  }

  return {
    createBoard,
    spawnNextPiece,
    getActiveCells,
    canPlace,
    computeGhostPiece,
    movePiece,
    rotatePiece,
    holdPiece,
    hardDrop,
    stepBoard,
    queueGarbage,
    cancelPendingGarbage,
    applyPendingGarbage,
    getPendingGarbageTotal,
    applyStarSweep,
    applyGoldenDrop,
    applyRainbowBeam,
    applyMagnetFix,
    applyRowScrambler,
    applyGiggleTwist,
    applyRescueClear,
    getStackHeight,
    getDangerLevel,
    getSilhouette,
    hydrateBoardFromSilhouette,
  };
});
