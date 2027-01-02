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

  function createEmptyPaintGrid() {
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
        // Reset visual lean & rotate spring so new piece spawns crisp & column-accurate!
        board.moveLean = 0;
        board.rotSpring = 0;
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
      paintGrid: createEmptyPaintGrid(),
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
      skillLinesCleared: 0,
      inputBuffer: [],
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
      slimeColour: '#4de6c8',
      slimeImpactTimer: 0,
      slimeSplashFx: [],
      mirrorFlipTimer: 0,
      mirrorSheenTimer: 0,
      mirrorSheenMax: 0.65,
      mirrorSheenKid: false,
      rainbowWaveTimer: 0,
      thunderFlashTimer: 0,
      thunderFx: null,
      dragonBlastFx: null,
      starSweepFx: null,
      goldenDropFx: null,
      rainbowBeamFx: null,
      giggleTwistFx: null,
      magnetFixFx: null,
      rowScrambleFx: null,
      sparkBombLobFx: null,
      activeBombs: [],
      bombBlastFx: [],
      paintbrushFx: null,
      paintChainFx: [],
      frostWindFx: null,
      frostShatterFx: null,
      bubbleDomeFx: null,
      bubblePopFx: null,
      blockImpulses: [],
      flyingBlocks: [],
      skillFrameGlow: null,
      mysteryRibbonRemaining: 0,
      mysteryRibbonKid: false,
      mysteryRibbonPopTimer: 0,
      mysteryRibbonPopMax: 0.58,
      nextInitialRot: 0,
      moveLean: 0,
      rotSpring: 0,
      rotSpringDir: 1,
      lockGlowTimer: 0,
      lockGlowCells: [],
      hardDropDust: [],
      peelingRows: [],
      rowDropBounce: null,
      lineConfetti: [],
      hitPauseTimer: 0,
      zoomPunchTimer: 0,
      zoomPunchMax: 0.28,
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
    if (dx !== 0) {
      resetLockIfAllowed(board);
      board.moveLean = Math.max(-1, Math.min(1, dx > 0 ? 1 : -1));
    }
    if (dy > 0) board.gravityTimer = 0;
    return true;
  }

  function rotatePiece(board, dir) {
    if (!board.active) return false;
    if (board.active.type === 'O' || board.active.type === 'H1' || board.active.type === 'BOMB') return true;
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
        board.rotSpring = 1.0;
        board.rotSpringDir = dir < 0 ? -1 : 1;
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
        if (board.paintGrid) {
          board.paintGrid.shift();
          board.paintGrid.push(new Array(C.COLS).fill(0));
        }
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
    const isBombPiece = board.active.type === 'BOMB';
    const cells = getActiveCells(board.active);
    let maxY = 0;
    let allAboveVisible = true;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.y >= 0 && c.y < C.TOTAL_ROWS && c.x >= 0 && c.x < C.COLS) {
        if (isBombPiece) {
          board.activeBombs.push({
            x: c.x,
            y: c.y,
            timer: C.BOMB_FUSE_SEC || 0.78,
            maxTimer: C.BOMB_FUSE_SEC || 0.78,
          });
        } else {
          board.grid[c.y][c.x] = def.code;
        }
        if (c.y >= C.BUFFER_ROWS) allAboveVisible = false;
        if (c.y > maxY) maxY = c.y;
      }
    }

    board.squishTimer = C.LAND_SQUISH_SEC;
    board.squishCells = cells.map((c) => ({ x: c.x, y: c.y }));
    board.lockGlowTimer = 0.22;
    board.lockGlowCells = cells.map((c) => ({ x: c.x, y: c.y, colour: def ? def.highlight : '#fffbe0' }));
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
    let paintChainPopped = 0;
    let garbageLanded = 0;
    const pieceCoins = (!board.pureClassic && (board.piecesPlaced % (C.PIECES_PER_COIN || 2) === 0)) ? 1 : 0;

    if (linesCleared > 0) {
      board.clearFlashTimer = C.CLEAR_FLASH_SEC;
      board.clearFlashRows = fullRows.slice();

      // Check if any cleared line touches (or is adjacent to) a Magic Paintbrush rainbow patch!
      let touchesPaint = false;
      if (board.paintGrid) {
        for (let i = 0; i < fullRows.length && !touchesPaint; i++) {
          const ry = fullRows[i];
          for (let dy = -1; dy <= 1 && !touchesPaint; dy++) {
            const cy = ry + dy;
            if (cy < 0 || cy >= C.TOTAL_ROWS) continue;
            for (let x = 0; x < C.COLS; x++) {
              if (board.paintGrid[cy][x]) { touchesPaint = true; break; }
            }
          }
        }
      }

      // Capture peeling row blocks BEFORE splicing so they peel left-to-right & tumble into stars!
      for (let i = 0; i < fullRows.length; i++) {
        const ry = fullRows[i];
        const visRow = ry - C.BUFFER_ROWS;
        const blocks = [];
        for (let x = 0; x < C.COLS; x++) {
          if (board.grid[ry][x] !== 0) {
            blocks.push({ x, code: board.grid[ry][x] });
          }
        }
        board.peelingRows.push({ row: visRow, blocks, timer: 0.46, maxTimer: 0.46 });
        board.sparkleBursts.push({
          row: visRow,
          timer: 0.48,
          maxTimer: 0.48,
        });
      }
      if (board.peelingRows.length > 8) board.peelingRows.splice(0, board.peelingRows.length - 8);

      for (let i = fullRows.length - 1; i >= 0; i--) {
        board.grid.splice(fullRows[i], 1);
        if (board.paintGrid) board.paintGrid.splice(fullRows[i], 1);
      }
      while (board.grid.length < C.TOTAL_ROWS) {
        board.grid.unshift(new Array(C.COLS).fill(0));
        if (board.paintGrid) board.paintGrid.unshift(new Array(C.COLS).fill(0));
      }

      // Magic Paintbrush chain-pop: explode every remaining painted block in rainbow confetti!
      if (touchesPaint && board.paintGrid) {
        const popped = [];
        for (let y = 0; y < C.TOTAL_ROWS; y++) {
          for (let x = 0; x < C.COLS; x++) {
            if (board.paintGrid[y][x]) {
              board.paintGrid[y][x] = 0;
              if (board.grid[y][x] !== 0) {
                popped.push({ x, row: y - C.BUFFER_ROWS, code: board.grid[y][x] });
                board.grid[y][x] = 0;
                paintChainPopped++;
              }
            }
          }
        }
        if (popped.length > 0) {
          board.paintChainFx.push({ timer: 0.68, maxTimer: 0.68, blocks: popped });
          const refRow = fullRows.length ? (fullRows[0] - C.BUFFER_ROWS) : popped[0].row;
          for (let pi = 0; pi < popped.length; pi++) {
            const pb = popped[pi];
            const dist = Math.abs(pb.row - refRow);
            addFlyingBlock(board, pb.x, pb.row, pb.code, {
              vx: (pb.x - 4.5) * 0.65 + (board.rng() - 0.5) * 2.2,
              vy: -6.2 - board.rng() * 3.0,
              vrot: (board.rng() - 0.5) * 14,
              delay: Math.min(0.24, dist * 0.055 + pi * 0.025),
              maxTimer: 0.52,
              flashCol: '#ff7ad9',
              confetti: true,
            });
          }
          triggerSkillImpactPunch(board, '#ff7ad9', { hitStop: 0.055, jolt: 0.24 });
          board.score += popped.length * 40;
          board.callouts.push({
            text: 'RAINBOW POP!',
            colour: '#ff7ad9',
            accent: '#fffbe0',
            row: Math.max(4, popped[0].row),
            timer: C.CALLOUT_SEC,
            maxTimer: C.CALLOUT_SEC,
            big: true,
          });
        }
      }

      // Smooth bouncy upper-stack drop
      const topClearedVis = Math.max(0, fullRows[0] - C.BUFFER_ROWS);
      board.rowDropBounce = {
        rowsDropped: linesCleared,
        cutoffVisRow: topClearedVis,
        timer: 0.28,
        maxTimer: 0.28,
      };

      // 4-line STARLIGHT! celebration: brief hit-pause, zoom punch & confetti
      if (linesCleared >= 4) {
        board.hitPauseTimer = C.TETRIS_HITPAUSE_SEC || 0.12;
        board.zoomPunchTimer = 0.28;
        board.zoomPunchMax = 0.28;
        const colours = ['#ffd94a', '#ff7597', '#4fd2ff', '#6ce077', '#c27dff', '#ff9d47'];
        for (let k = 0; k < 22; k++) {
          const ang = (k / 22) * Math.PI * 2 + board.rng() * 0.3;
          const spd = 2.4 + board.rng() * 4.2;
          board.lineConfetti.push({
            x: 5 + (board.rng() - 0.5) * 4,
            y: Math.max(4, fullRows[0] - C.BUFFER_ROWS + 1.5),
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 2.6,
            rot: board.rng() * Math.PI * 2,
            vrot: (board.rng() - 0.5) * 12,
            colour: colours[k % colours.length],
            isStar: k % 3 === 0,
            timer: 0.95,
            maxTimer: 0.95,
          });
        }
        if (board.lineConfetti.length > 32) {
          board.lineConfetti.splice(0, board.lineConfetti.length - 32);
        }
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
      garbageLanded = garb.addedRows || 0;
      if (garb.toppedOut) allAboveVisible = true;
    }

    // Golden 1x1 Helper Cube landing ripple through touching blocks!
    if (board.active && board.active.type === 'H1' && board.lockGlowCells && board.lockGlowCells.length) {
      const lc = board.lockGlowCells[0];
      triggerGoldenRipple(board, lc.x, lc.y - C.BUFFER_ROWS);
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
      paintChainPopped,
      garbageLanded,
      isBombArmed: isBombPiece,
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
    // Kick up a cute dust burst at the landing cells
    const landCells = getActiveCells(board.active);
    for (let i = 0; i < landCells.length; i++) {
      const lc = landCells[i];
      const vy = lc.y - C.BUFFER_ROWS;
      if (vy >= 0 && vy < C.VISIBLE_ROWS) {
        for (let d = 0; d < 2; d++) {
          board.hardDropDust.push({
            x: lc.x + 0.5 + (d === 0 ? -0.35 : 0.35),
            y: vy + 0.95,
            vx: (d === 0 ? -1 : 1) * (1.2 + board.rng() * 1.4),
            vy: -(0.7 + board.rng() * 1.2),
            colour: def ? def.highlight : '#fff9e6',
            timer: 0.28,
            maxTimer: 0.28,
          });
        }
      }
    }
    if (board.hardDropDust.length > 18) board.hardDropDust.splice(0, board.hardDropDust.length - 18);
    return lockActivePiece(board);
  }

  function getFallInterval(board) {
    const diff = C.DIFFICULTIES[board.difficulty] || C.DIFFICULTIES.family;
    const minutes = board.elapsedSec / 60;
    const base = Math.max(diff.minFallSec, diff.fallSec - minutes * diff.rampPerMin);
    return base * (board.sunsetSpeedMult || 1.0) * (board.starlightSpeedMult || 1.0);
  }

  function triggerSkillImpactPunch(board, colour, opts) {
    const o = opts || {};
    board.skillFrameGlow = {
      colour: colour || '#ffd94a',
      accent: o.accent || '#fffbe0',
      timer: o.glowSec || 0.46,
      maxTimer: o.glowSec || 0.46,
    };
    board.thumpTimer = C.BOARD_THUMP_SEC;
    const j = o.jolt != null ? o.jolt : 0.28;
    if (j > 0) {
      board.joltTimer = Math.max(board.joltTimer || 0, j);
      board.joltMax = Math.max(board.joltMax || 0.28, j);
    }
    const hs = o.hitStop != null ? o.hitStop : 0.065;
    if (hs > 0) {
      board.hitPauseTimer = Math.max(board.hitPauseTimer || 0, hs);
    }
  }

  function addBlockImpulse(board, x, visRow, opts) {
    if (!board.blockImpulses) board.blockImpulses = [];
    const o = opts || {};
    const maxT = o.maxTimer || 0.54;
    board.blockImpulses.push({
      x,
      vy: visRow,
      mode: o.mode || 'hop',
      delay: o.delay || 0,
      timer: maxT,
      maxTimer: maxT,
      hopH: o.hopH != null ? o.hopH : 0.85,
      dx: o.dx || 0,
      dy: o.dy || 0,
      rot: o.rot || 0,
      scaleX: o.scaleX || 1,
      scaleY: o.scaleY || 1,
      flashCol: o.flashCol || '#ffe45c',
    });
    if (board.blockImpulses.length > 48) {
      board.blockImpulses.splice(0, board.blockImpulses.length - 48);
    }
  }

  function addFlyingBlock(board, x, visRow, code, opts) {
    if (!board.flyingBlocks) board.flyingBlocks = [];
    const o = opts || {};
    const maxT = o.maxTimer || 0.62;
    board.flyingBlocks.push({
      x,
      y: visRow,
      vx: o.vx || 0,
      vy: o.vy != null ? o.vy : -7.5,
      rot: o.rot || 0,
      vrot: o.vrot != null ? o.vrot : 9,
      gravity: o.gravity != null ? o.gravity : 24,
      code,
      delay: o.delay || 0,
      timer: maxT,
      maxTimer: maxT,
      flashCol: o.flashCol || null,
      smoke: !!o.smoke,
      confetti: !!o.confetti,
      starTrail: !!o.starTrail,
    });
    if (board.flyingBlocks.length > 32) {
      board.flyingBlocks.splice(0, board.flyingBlocks.length - 32);
    }
  }

  function applyDragonBlastImpact(board) {
    const stackH = getStackHeight(board);
    const impactRow = Math.max(5, C.VISIBLE_ROWS - Math.max(3, Math.min(10, stackH)));
    board.dragonBlastFx = {
      timer: 1.05,
      maxTimer: 1.05,
      impactRow,
    };
    let count = 0;
    for (let vy = Math.max(0, impactRow - 3); vy < C.VISIBLE_ROWS && count < 28; vy++) {
      const gy = vy + C.BUFFER_ROWS;
      for (let x = 0; x < C.COLS && count < 28; x++) {
        if (board.grid[gy][x] !== 0) {
          addBlockImpulse(board, x, vy, {
            mode: 'hop',
            delay: 0.14 + (x / C.COLS) * 0.16,
            maxTimer: 0.56,
            hopH: 0.72 + (board.rng() * 0.55),
            dx: (x - 4.5) * 0.08,
            rot: (board.rng() < 0.5 ? -1 : 1) * (0.22 + board.rng() * 0.18),
            flashCol: '#ffe45c',
          });
          count++;
        }
      }
    }
    triggerSkillImpactPunch(board, '#ff8a47', { hitStop: 0.07, jolt: 0.34 });
  }

  function applyThunderZapImpact(board) {
    const boltCols = [2, 5, 8];
    board.thunderFlashTimer = 1.02;
    board.thunderFx = { timer: 1.02, maxTimer: 1.02, cols: boltCols };
    for (let b = 0; b < boltCols.length; b++) {
      const col = boltCols[b];
      const waveDelay = 0.08 + b * 0.09;
      let hitInCol = 0;
      for (let vy = 0; vy < C.VISIBLE_ROWS && hitInCol < 6; vy++) {
        const gy = vy + C.BUFFER_ROWS;
        for (let dx = -1; dx <= 1; dx++) {
          const tx = col + dx;
          if (tx < 0 || tx >= C.COLS) continue;
          if (board.grid[gy][tx] !== 0) {
            addBlockImpulse(board, tx, vy, {
              mode: 'jolt',
              delay: waveDelay + Math.abs(dx) * 0.03,
              maxTimer: 0.48,
              hopH: dx === 0 ? 1.05 : 0.62,
              rot: (dx === 0 ? (b % 2 === 0 ? 0.24 : -0.24) : dx * 0.22),
              flashCol: '#fff6a8',
            });
            hitInCol++;
          }
        }
      }
    }
    triggerSkillImpactPunch(board, '#ffd94a', { hitStop: 0.065, jolt: 0.38 });
  }

  function applySlimeSplatImpact(board, isKid, corner) {
    const xStart = corner === 'left' ? 0 : 5;
    const xEnd = corner === 'left' ? 4 : 9;
    let count = 0;
    for (let vy = 2; vy < C.VISIBLE_ROWS && count < 18; vy++) {
      const gy = vy + C.BUFFER_ROWS;
      for (let x = xStart; x <= xEnd && count < 18; x++) {
        if (board.grid[gy][x] !== 0) {
          addBlockImpulse(board, x, vy, {
            mode: 'squash',
            delay: 0.12 + count * 0.012,
            maxTimer: 0.58,
            scaleX: 1.32,
            scaleY: 0.44,
            dy: 0.26,
            flashCol: '#4de6c8',
          });
          count++;
        }
      }
    }
    if (!board.slimeSplashFx) board.slimeSplashFx = [];
    const cx = corner === 'left' ? 2.4 : 7.6;
    const cy = 4.6;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + board.rng() * 0.4;
      const spd = 2.8 + board.rng() * 4.4;
      board.slimeSplashFx.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.6,
        r: 0.22 + board.rng() * 0.22,
        timer: 0.58,
        maxTimer: 0.58,
      });
    }
    if (board.slimeSplashFx.length > 20) board.slimeSplashFx.splice(0, board.slimeSplashFx.length - 20);
    triggerSkillImpactPunch(board, '#4de6c8', { hitStop: 0.06, jolt: 0.28 });
  }

  function triggerBubbleShieldPop(board) {
    const bubbles = [];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + (board.rng() - 0.5) * 0.35;
      bubbles.push({
        x: 0.5 + Math.cos(ang) * 0.38,
        y: 0.5 + Math.sin(ang) * 0.38,
        vx: Math.cos(ang) * (0.28 + board.rng() * 0.32),
        vy: -0.35 - board.rng() * 0.48,
        r: 8 + board.rng() * 11,
        hue: i % 3,
      });
    }
    board.bubblePopFx = { timer: 0.78, maxTimer: 0.78, bubbles };
    triggerSkillImpactPunch(board, '#5cd6ff', { hitStop: 0.06, jolt: 0.24 });
  }

  function triggerGoldenRipple(board, originX, originVisRow) {
    const ox = originX != null ? originX : 4.5;
    let oy = originVisRow;
    if (oy == null) {
      const h = getStackHeight(board);
      oy = Math.max(4, C.VISIBLE_ROWS - Math.max(2, h));
    }
    let count = 0;
    for (let vy = Math.max(0, Math.floor(oy) - 3); vy < C.VISIBLE_ROWS && count < 20; vy++) {
      const gy = vy + C.BUFFER_ROWS;
      for (let x = 0; x < C.COLS && count < 20; x++) {
        if (board.grid[gy][x] !== 0) {
          const dist = Math.abs(x - ox) + Math.abs(vy - oy);
          if (dist <= 5) {
            addBlockImpulse(board, x, vy, {
              mode: 'ripple',
              delay: 0.06 + dist * 0.055,
              maxTimer: 0.48,
              hopH: Math.max(0.28, 0.72 - dist * 0.09),
              flashCol: '#ffe45c',
            });
            count++;
          }
        }
      }
    }
  }

  function triggerFrostShatter(board) {
    const shards = [];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + (board.rng() - 0.5) * 0.4;
      const spd = 48 + board.rng() * 75;
      shards.push({
        x: 0.15 + board.rng() * 0.7,
        y: 0.12 + board.rng() * 0.76,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        rot: board.rng() * Math.PI * 2,
        vrot: (board.rng() - 0.5) * 14,
        size: 6 + board.rng() * 7,
      });
    }
    board.frostShatterFx = { timer: 0.56, maxTimer: 0.56, shards };
  }

  function detonateSparkBomb(board, bomb) {
    let blasted = 0;
    const blastedBlocks = [];
    const bombVisRow = bomb.y - C.BUFFER_ROWS;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = bomb.x + dx;
        const ty = bomb.y + dy;
        if (tx < 0 || tx >= C.COLS || ty < 0 || ty >= C.TOTAL_ROWS) continue;
        if (board.grid[ty][tx] !== 0) {
          const code = board.grid[ty][tx];
          const visR = ty - C.BUFFER_ROWS;
          blastedBlocks.push({ x: tx, row: visR, code });
          addFlyingBlock(board, tx, visR, code, {
            vx: (dx === 0 ? (board.rng() - 0.5) * 3.5 : dx * (4.2 + board.rng() * 2.8)),
            vy: -5.8 + dy * 1.8 - board.rng() * 2.6,
            vrot: (dx >= 0 ? 1 : -1) * (8 + board.rng() * 8),
            maxTimer: 0.64,
            flashCol: '#ffe45c',
            smoke: true,
          });
          board.grid[ty][tx] = 0;
          if (board.paintGrid) board.paintGrid[ty][tx] = 0;
          blasted++;
        }
      }
    }
    // Shockwave wobble on neighbouring blocks surrounding the 3x3 crater!
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) continue;
        const tx = bomb.x + dx;
        const ty = bomb.y + dy;
        if (tx < 0 || tx >= C.COLS || ty < C.BUFFER_ROWS || ty >= C.TOTAL_ROWS) continue;
        if (board.grid[ty][tx] !== 0) {
          addBlockImpulse(board, tx, ty - C.BUFFER_ROWS, {
            mode: 'wobble',
            delay: 0.04,
            maxTimer: 0.52,
            dx: dx * 0.24,
            dy: dy * 0.16,
            rot: (dx >= 0 ? 1 : -1) * 0.24,
            flashCol: '#ffd24a',
          });
        }
      }
    }
    board.bombBlastFx.push({
      x: bomb.x,
      row: bombVisRow,
      blocks: blastedBlocks,
      timer: 0.68,
      maxTimer: 0.68,
    });
    if (board.bombBlastFx.length > 4) board.bombBlastFx.shift();
    triggerSkillImpactPunch(board, '#ffd24a', { hitStop: 0.075, jolt: 0.36 });
    board.score += blasted * 35;
    board.callouts.push({
      text: 'BOOM!',
      colour: '#ffd24a',
      accent: '#fffbe0',
      row: Math.max(3, bombVisRow),
      timer: C.CALLOUT_SEC,
      maxTimer: C.CALLOUT_SEC,
      big: true,
    });
    return blasted;
  }

  function stepBoard(board, dt, softDropHeld) {
    const safeDt = Math.max(0, Math.min(0.1, dt || 0));
    board.elapsedSec += safeDt;

    // Smoothly decay piece lean & rotation spring
    if (Math.abs(board.moveLean || 0) > 0.005) {
      board.moveLean *= Math.max(0, 1 - safeDt * 14);
      if (Math.abs(board.moveLean) < 0.01) board.moveLean = 0;
    }
    if ((board.rotSpring || 0) > 0) {
      board.rotSpring = Math.max(0, board.rotSpring - safeDt * 6.5);
    }
    if ((board.lockGlowTimer || 0) > 0) board.lockGlowTimer = Math.max(0, board.lockGlowTimer - safeDt);
    if ((board.zoomPunchTimer || 0) > 0) board.zoomPunchTimer = Math.max(0, board.zoomPunchTimer - safeDt);
    if (board.rowDropBounce) {
      board.rowDropBounce.timer -= safeDt;
      if (board.rowDropBounce.timer <= 0) board.rowDropBounce = null;
    }
    for (let i = (board.hardDropDust || []).length - 1; i >= 0; i--) {
      const p = board.hardDropDust[i];
      p.timer -= safeDt;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.vy += 4.5 * safeDt;
      if (p.timer <= 0) board.hardDropDust.splice(i, 1);
    }
    for (let i = (board.peelingRows || []).length - 1; i >= 0; i--) {
      board.peelingRows[i].timer -= safeDt;
      if (board.peelingRows[i].timer <= 0) board.peelingRows.splice(i, 1);
    }
    for (let i = (board.lineConfetti || []).length - 1; i >= 0; i--) {
      const cf = board.lineConfetti[i];
      cf.timer -= safeDt;
      cf.x += cf.vx * safeDt;
      cf.y += cf.vy * safeDt;
      cf.vy += 7.5 * safeDt;
      cf.rot += cf.vrot * safeDt;
      if (cf.timer <= 0) board.lineConfetti.splice(i, 1);
    }
    for (let i = (board.bombBlastFx || []).length - 1; i >= 0; i--) {
      board.bombBlastFx[i].timer -= safeDt;
      if (board.bombBlastFx[i].timer <= 0) board.bombBlastFx.splice(i, 1);
    }
    for (let i = (board.paintChainFx || []).length - 1; i >= 0; i--) {
      board.paintChainFx[i].timer -= safeDt;
      if (board.paintChainFx[i].timer <= 0) board.paintChainFx.splice(i, 1);
    }
    if (board.sparkBombLobFx) {
      board.sparkBombLobFx.timer -= safeDt;
      if (board.sparkBombLobFx.timer <= 0) board.sparkBombLobFx = null;
    }
    if (board.paintbrushFx) {
      board.paintbrushFx.timer -= safeDt;
      if (board.paintbrushFx.timer <= 0) board.paintbrushFx = null;
    }
    if (board.frostWindFx) {
      board.frostWindFx.timer -= safeDt;
      if (board.frostWindFx.timer <= 0) board.frostWindFx = null;
    }
    if (board.bubbleDomeFx) {
      board.bubbleDomeFx.timer -= safeDt;
      if (board.bubbleDomeFx.timer <= 0) board.bubbleDomeFx = null;
    }
    if (board.bubblePopFx) {
      board.bubblePopFx.timer -= safeDt;
      if (board.bubblePopFx.timer <= 0) board.bubblePopFx = null;
    }
    if (board.frostShatterFx) {
      board.frostShatterFx.timer -= safeDt;
      if (board.frostShatterFx.timer <= 0) board.frostShatterFx = null;
    }
    if (board.skillFrameGlow) {
      board.skillFrameGlow.timer -= safeDt;
      if (board.skillFrameGlow.timer <= 0) board.skillFrameGlow = null;
    }
    for (let i = (board.blockImpulses || []).length - 1; i >= 0; i--) {
      const imp = board.blockImpulses[i];
      if (imp.delay > 0) {
        imp.delay = Math.max(0, imp.delay - safeDt);
      } else {
        imp.timer -= safeDt;
        if (imp.timer <= 0) board.blockImpulses.splice(i, 1);
      }
    }
    for (let i = (board.flyingBlocks || []).length - 1; i >= 0; i--) {
      const fb = board.flyingBlocks[i];
      if (fb.delay > 0) {
        fb.delay = Math.max(0, fb.delay - safeDt);
      } else {
        fb.timer -= safeDt;
        fb.x += fb.vx * safeDt;
        fb.y += fb.vy * safeDt;
        fb.vy += fb.gravity * safeDt;
        fb.rot += fb.vrot * safeDt;
        if (fb.timer <= 0) board.flyingBlocks.splice(i, 1);
      }
    }
    for (let i = (board.slimeSplashFx || []).length - 1; i >= 0; i--) {
      const sp = board.slimeSplashFx[i];
      sp.timer -= safeDt;
      sp.x += sp.vx * safeDt;
      sp.y += sp.vy * safeDt;
      sp.vy += 12 * safeDt;
      if (sp.timer <= 0) board.slimeSplashFx.splice(i, 1);
    }

    // Tick armed Starlight Spark Bombs (3... 2... 1... -> 3x3 crater blast!)
    let bombBlasted = false;
    let bombBlastedCount = 0;
    for (let i = (board.activeBombs || []).length - 1; i >= 0; i--) {
      const bm = board.activeBombs[i];
      bm.timer -= safeDt;
      if (bm.timer <= 0) {
        bombBlastedCount += detonateSparkBomb(board, bm);
        bombBlasted = true;
        board.activeBombs.splice(i, 1);
      }
    }

    if (board.squishTimer > 0) board.squishTimer = Math.max(0, board.squishTimer - safeDt);
    if (board.thumpTimer > 0) board.thumpTimer = Math.max(0, board.thumpTimer - safeDt);
    if (board.joltTimer > 0) board.joltTimer = Math.max(0, board.joltTimer - safeDt);
    if (board.garbageRiseTimer > 0) board.garbageRiseTimer = Math.max(0, board.garbageRiseTimer - safeDt);
    if (board.clearFlashTimer > 0) board.clearFlashTimer = Math.max(0, board.clearFlashTimer - safeDt);
    if (board.rescueImmunityTimer > 0) board.rescueImmunityTimer = Math.max(0, board.rescueImmunityTimer - safeDt);
    if (board.bubbleExpandTimer > 0) board.bubbleExpandTimer = Math.max(0, board.bubbleExpandTimer - safeDt);
    if (board.frostLockTimer > 0) {
      board.frostLockTimer = Math.max(0, board.frostLockTimer - safeDt);
      if (board.frostLockTimer === 0) triggerFrostShatter(board);
    }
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
    if (board.dragonBlastFx) {
      board.dragonBlastFx.timer -= safeDt;
      if (board.dragonBlastFx.timer <= 0) board.dragonBlastFx = null;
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

    if ((board.hitPauseTimer || 0) > 0) {
      board.hitPauseTimer = Math.max(0, board.hitPauseTimer - safeDt);
      return { locked: false, bombBlasted, bombBlastedCount };
    }

    if (!board.active) return { locked: false, bombBlasted, bombBlastedCount };

    if (board.devPauseFalling) {
      return { locked: false, bombBlasted, bombBlastedCount };
    }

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

    return { locked: false, bombBlasted, bombBlastedCount };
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
            const code = bottom[x];
            poppedBlocks.push({ x, row: visRow, code });
            // Flick each block upward to spin off the board like bowling pins!
            addFlyingBlock(board, x, visRow, code, {
              vx: 2.8 + (x * 0.35) + board.rng() * 1.8,
              vy: -8.5 - board.rng() * 3.4,
              vrot: (x % 2 === 0 ? 1 : -1) * (10 + board.rng() * 6),
              delay: (x / C.COLS) * 0.32,
              maxTimer: 0.62,
              flashCol: '#ffe45c',
              starTrail: true,
            });
          }
        }
        board.grid.pop();
        board.grid.unshift(new Array(C.COLS).fill(0));
        if (board.paintGrid) {
          board.paintGrid.pop();
          board.paintGrid.unshift(new Array(C.COLS).fill(0));
        }
        clearedRows++;
      }
    }
    board.starSweepFx = {
      timer: 0.96,
      maxTimer: 0.96,
      poppedBlocks,
      dropRows: clearedRows,
    };
    if (clearedRows > 0) {
      // Bug 2 Fix: Count Skill-cleared rows clearly in linesClearedTotal (+ track skillLinesCleared)
      board.linesClearedTotal += clearedRows;
      board.skillLinesCleared = (board.skillLinesCleared || 0) + clearedRows;
      board.rowDropBounce = {
        rowsDropped: clearedRows,
        cutoffVisRow: C.VISIBLE_ROWS - 1 - clearedRows,
        timer: 0.36,
        maxTimer: 0.36,
      };
      board.sparkleBursts.push({ row: C.VISIBLE_ROWS - 1, timer: 0.55, maxTimer: 0.55 });
      board.sparkleBursts.push({ row: C.VISIBLE_ROWS - 2, timer: 0.55, maxTimer: 0.55 });
    }
    triggerSkillImpactPunch(board, '#ffca3a', { hitStop: 0.06, jolt: 0.26 });
    return { clearedRows };
  }

  function applyGoldenDrop(board) {
    ensureNextQueue(board);
    board.nextQueue.unshift('H1');
    const stackH = getStackHeight(board);
    const landRow = Math.max(4, C.VISIBLE_ROWS - Math.max(2, stackH));
    board.goldenDropFx = { timer: 0.98, maxTimer: 0.98, landCol: 4.5, landRow };
    triggerGoldenRipple(board, 4.5, landRow);
    triggerSkillImpactPunch(board, '#ffe04f', { hitStop: 0.05, jolt: 0.2 });
    return true;
  }

  function applySparkBomb(board) {
    ensureNextQueue(board);
    board.nextQueue.unshift('BOMB');
    board.sparkBombLobFx = { timer: 0.88, maxTimer: 0.88 };
    triggerSkillImpactPunch(board, '#ffd24a', { hitStop: 0, jolt: 0.16 });
    return { bombQueued: true };
  }

  function applyMagicPaintbrush(board) {
    if (!board.paintGrid) board.paintGrid = createEmptyPaintGrid();
    // Pick a cluster of up to 7 occupied blocks near the top/middle of the stack
    const occupied = [];
    for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0) occupied.push({ x, y });
      }
    }
    const painted = [];
    if (occupied.length > 0) {
      const seed = occupied[Math.min(occupied.length - 1, Math.floor(occupied.length * 0.45))];
      occupied.sort((a, b) => {
        const da = Math.abs(a.x - seed.x) + Math.abs(a.y - seed.y);
        const db = Math.abs(b.x - seed.x) + Math.abs(b.y - seed.y);
        return da - db;
      });
      const count = Math.min(7, occupied.length);
      for (let i = 0; i < count; i++) {
        const pt = occupied[i];
        board.paintGrid[pt.y][pt.x] = 1;
        const visR = pt.y - C.BUFFER_ROWS;
        painted.push({ x: pt.x, row: visR });
        addBlockImpulse(board, pt.x, visR, {
          mode: 'hop',
          delay: 0.08 + i * 0.06,
          maxTimer: 0.44,
          hopH: 0.48,
          rot: (i % 2 === 0 ? 1 : -1) * 0.16,
          flashCol: '#ff7ad9',
        });
      }
    }
    board.paintbrushFx = {
      timer: 0.96,
      maxTimer: 0.96,
      targets: painted,
    };
    triggerSkillImpactPunch(board, '#ff7ad9', { hitStop: 0, jolt: 0.16 });
    return { paintedCount: painted.length };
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
      board.rainbowBeamFx = { col, timer: 0.92, maxTimer: 0.92, zappedBlocks: [] };
      triggerSkillImpactPunch(board, '#ff78c8', { hitStop: 0.055, jolt: 0.22 });
      return { zapped: 0, col };
    }
    let zapped = 0;
    const zappedBlocks = [];
    for (let y = bestTopY; y < C.TOTAL_ROWS && zapped < 4; y++) {
      if (board.grid[y][bestCol] !== 0) {
        const prevCode = board.grid[y][bestCol];
        board.grid[y][bestCol] = 0;
        if (board.paintGrid) board.paintGrid[y][bestCol] = 0;
        zappedBlocks.push({ col: bestCol, row: y - C.BUFFER_ROWS, code: prevCode, order: zapped });
        zapped++;
      }
    }
    board.rainbowBeamFx = { col: bestCol, timer: 0.98, maxTimer: 0.98, zappedBlocks };
    if (zappedBlocks.length) {
      board.sparkleBursts.push({ row: zappedBlocks[0].row, timer: 0.55, maxTimer: 0.55 });
    }
    triggerSkillImpactPunch(board, '#ff78c8', { hitStop: 0.065, jolt: 0.28 });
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
      if (board.paintGrid) {
        board.paintGrid.pop();
        board.paintGrid.unshift(new Array(C.COLS).fill(0));
      }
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

  function fillTestRows(board, rowCount) {
    if (!board) return { ok: false };
    const rows = Math.max(1, Math.min(12, rowCount || 5));
    const palette = [1, 2, 3, 4, 5, 6, 7];
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      board.grid[y].fill(0);
      if (board.paintGrid) board.paintGrid[y].fill(0);
    }
    for (let i = 0; i < rows; i++) {
      const y = C.TOTAL_ROWS - 1 - i;
      const gapA = (i * 3 + 2) % C.COLS;
      const gapB = (i % 2 === 0) ? ((gapA + 4) % C.COLS) : -1;
      for (let x = 0; x < C.COLS; x++) {
        if (x === gapA || x === gapB) continue;
        board.grid[y][x] = palette[(x + i * 2) % palette.length];
      }
    }
    if (!board.active || !canPlace(board, board.active)) {
      spawnNextPiece(board);
    }
    return { ok: true, rows };
  }

  function clearBoardGrid(board) {
    if (!board) return { ok: false };
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      board.grid[y].fill(0);
      if (board.paintGrid) board.paintGrid[y].fill(0);
    }
    board.pendingGarbage = [];
    board.activeBombs = [];
    board.frostLockTimer = 0;
    board.slimeSplatTimer = 0;
    board.mirrorFlipTimer = 0;
    board.rainbowWaveTimer = 0;
    board.mysteryRibbonRemaining = 0;
    if (!board.active || !canPlace(board, board.active)) {
      spawnNextPiece(board);
    }
    return { ok: true };
  }

  function queueNextPiece(board, pieceType) {
    if (!board || !C.PIECES[pieceType]) return { ok: false };
    if (!Array.isArray(board.nextQueue)) board.nextQueue = [];
    board.nextQueue.unshift(pieceType);
    if (board.nextQueue.length > 14) board.nextQueue.length = 14;
    return { ok: true, pieceType };
  }

  function resetLabBoard(board, rowCount) {
    if (!board) return { ok: false, rows: 0 };
    clearBoardGrid(board);
    board.bubbleShield = false;
    board.bubbleBounceTimer = 0;
    board.giggleTwistTimer = 0;
    board.topOut = false;
    return fillTestRows(board, rowCount || 5);
  }

  function clearBottomLineForLab(board) {
    if (!board) return { ok: false, cleared: 0, paintBlasted: 0 };
    // Pick a row touching any painted block (so Magic Paintbrush chain-pop triggers cleanly), else bottom row
    let targetRow = C.TOTAL_ROWS - 1;
    if (board.paintGrid) {
      for (let y = C.TOTAL_ROWS - 1; y >= C.BUFFER_ROWS; y--) {
        let hasPaint = false;
        for (let x = 0; x < C.COLS; x++) {
          if (board.paintGrid[y][x]) { hasPaint = true; break; }
        }
        if (hasPaint) { targetRow = y; break; }
      }
    }
    const palette = [1, 2, 3, 4, 5, 6, 7];
    for (let x = 0; x < C.COLS; x++) {
      if (board.grid[targetRow][x] === 0) {
        board.grid[targetRow][x] = palette[(x + targetRow) % palette.length];
      }
    }
    const fullRows = [targetRow];
    board.clearFlashTimer = C.CLEAR_FLASH_SEC;
    board.clearFlashRows = fullRows.slice();

    let touchesPaint = false;
    if (board.paintGrid) {
      for (let dy = -1; dy <= 1 && !touchesPaint; dy++) {
        const cy = targetRow + dy;
        if (cy < 0 || cy >= C.TOTAL_ROWS) continue;
        for (let x = 0; x < C.COLS; x++) {
          if (board.paintGrid[cy][x]) { touchesPaint = true; break; }
        }
      }
    }

    const visRow = targetRow - C.BUFFER_ROWS;
    const blocks = [];
    for (let x = 0; x < C.COLS; x++) {
      if (board.grid[targetRow][x] !== 0) {
        blocks.push({ x, code: board.grid[targetRow][x] });
      }
    }
    board.peelingRows.push({ row: visRow, blocks, timer: 0.46, maxTimer: 0.46 });
    board.sparkleBursts.push({ row: visRow, timer: 0.48, maxTimer: 0.48 });
    if (board.peelingRows.length > 8) board.peelingRows.splice(0, board.peelingRows.length - 8);

    board.grid.splice(targetRow, 1);
    board.grid.unshift(new Array(C.COLS).fill(0));
    if (board.paintGrid) {
      board.paintGrid.splice(targetRow, 1);
      board.paintGrid.unshift(new Array(C.COLS).fill(0));
    }

    let paintBlasted = 0;
    if (touchesPaint && board.paintGrid) {
      const popped = [];
      for (let y = 0; y < C.TOTAL_ROWS; y++) {
        for (let x = 0; x < C.COLS; x++) {
          if (board.paintGrid[y][x]) {
            board.paintGrid[y][x] = 0;
            if (board.grid[y][x] !== 0) {
              popped.push({ x, row: y - C.BUFFER_ROWS, code: board.grid[y][x] });
              board.grid[y][x] = 0;
              paintBlasted++;
            }
          }
        }
      }
      if (popped.length > 0) {
        board.paintChainFx.push({ timer: 0.68, maxTimer: 0.68, blocks: popped });
        for (let pi = 0; pi < popped.length; pi++) {
          const pb = popped[pi];
          const dist = Math.abs(pb.row - visRow);
          addFlyingBlock(board, pb.x, pb.row, pb.code, {
            vx: (pb.x - 4.5) * 0.65 + (board.rng() - 0.5) * 2.2,
            vy: -6.2 - board.rng() * 3.0,
            vrot: (board.rng() - 0.5) * 14,
            delay: Math.min(0.24, dist * 0.055 + pi * 0.025),
            maxTimer: 0.52,
            flashCol: '#ff7ad9',
            confetti: true,
          });
        }
        triggerSkillImpactPunch(board, '#ff7ad9', { hitStop: 0.055, jolt: 0.24 });
        board.callouts.push({
          text: 'RAINBOW POP!',
          colour: '#ff7ad9',
          accent: '#fffbe0',
          row: Math.max(4, popped[0].row),
          timer: C.CALLOUT_SEC,
          maxTimer: C.CALLOUT_SEC,
          big: true,
        });
      }
    }

    board.rowDropBounce = {
      rowsDropped: 1,
      cutoffVisRow: Math.max(0, visRow),
      timer: 0.28,
      maxTimer: 0.28,
    };
    board.linesClearedTotal = (board.linesClearedTotal || 0) + 1;
    return { ok: true, cleared: 1, paintBlasted };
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
    applySparkBomb,
    applyMagicPaintbrush,
    detonateSparkBomb,
    triggerSkillImpactPunch,
    addBlockImpulse,
    addFlyingBlock,
    applyDragonBlastImpact,
    applyThunderZapImpact,
    applySlimeSplatImpact,
    triggerBubbleShieldPop,
    triggerGoldenRipple,
    triggerFrostShatter,
    applyMagnetFix,
    applyRowScrambler,
    applyGiggleTwist,
    applyRescueClear,
    getStackHeight,
    getDangerLevel,
    getSilhouette,
    hydrateBoardFromSilhouette,
    fillTestRows,
    clearBoardGrid,
    queueNextPiece,
    resetLabBoard,
    clearBottomLineForLab,
  };
});
