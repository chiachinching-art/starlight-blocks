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
      if (cy >= 0 && (board.grid[cy][cx] !== 0 || (board.slimeGrid && board.slimeGrid[cy][cx] > 0))) return false;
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

  function isBoardEmpty(board) {
    if (!board || !board.grid) return true;
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      const row = board.grid[y];
      for (let x = 0; x < C.COLS; x++) {
        if (row[x] !== 0) return false;
      }
    }
    return true;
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

  function findBestHelperSpawnX(board) {
    // Pick the lowest column (preferring gaps away from a towering centre) so 1x1 Helpers
    // helpfully land over low spots and never auto-tower in the centre on an idle player!
    let bestCol = 4;
    let bestScore = Infinity;
    for (let x = 0; x < C.COLS; x++) {
      let colH = 0;
      for (let y = 0; y < C.TOTAL_ROWS; y++) {
        if (board.grid[y][x] !== 0) {
          colH = C.TOTAL_ROWS - y;
          break;
        }
      }
      // Slight preference for columns adjacent to filled blocks (fills valleys nicely) while avoiding tall stacks
      const leftH = x > 0 ? getColHeight(board, x - 1) : colH;
      const rightH = x < C.COLS - 1 ? getColHeight(board, x + 1) : colH;
      const valleyBonus = (leftH > colH && rightH > colH) ? -1.2 : ((leftH > colH || rightH > colH) ? -0.4 : 0);
      // Tiny spread tie-breaker based on piecesPlaced so repeated helpers spread evenly on empty boards
      const spreadTie = ((x + (board.piecesPlaced || 0) * 3) % C.COLS) * 0.01;
      const score = colH + valleyBonus + spreadTie;
      if (score < bestScore) {
        bestScore = score;
        bestCol = x;
      }
    }
    // H1 piece has local offset [1, 0], so x = bestCol - 1 places the block in bestCol
    return bestCol - 1;
  }

  function getColHeight(board, x) {
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      if (board.grid[y][x] !== 0) return C.TOTAL_ROWS - y;
    }
    return 0;
  }

  function spawnPieceOfType(board, type, initialRot) {
    const rot = ((initialRot || 0) % 4 + 4) % 4;
    const x = type === 'H1' ? findBestHelperSpawnX(board) : 3;
    const baseY = getSpawnY(type, rot);
    const tries = [baseY, baseY - 1, baseY - 2];
    for (let i = 0; i < tries.length; i++) {
      const candidate = { type, rot, x, y: tries[i] };
      if (canPlace(board, candidate)) {
        board.active = candidate;
        board.gravityTimer = 0;
        board.lockTimer = 0;
        board.lockResets = 0;
        board.actedThisPiece = false;
        // Reset visual lean, slide & rotate spring so new piece spawns crisp & column-accurate!
        board.moveLean = 0;
        board.moveOffsetX = 0;
        board.rotSpring = 0;
        board.rotPop = 0;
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
      // Pop open the gift box in celebratory confetti on spawn!
      const colours = ['#ff7096', '#ffd94a', '#4fd2ff', '#6ce077', '#c27dff', '#fffbe0'];
      const pieces = [];
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + board.rng() * 0.4;
        const spd = 2.4 + board.rng() * 4.2;
        pieces.push({
          x: 4.5 + (board.rng() - 0.5) * 1.4,
          y: 1.2 + (board.rng() - 0.5) * 0.8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 2.2,
          rot: board.rng() * Math.PI * 2,
          vrot: (board.rng() - 0.5) * 12,
          colour: colours[i % colours.length],
          timer: 0.62,
          maxTimer: 0.62,
        });
      }
      board.mysteryRibbonOpenFx = { timer: 0.62, maxTimer: 0.62, pieces };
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
      slimeGrid: createEmptyPaintGrid(),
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
      bubblePulseTimer: 0,
      rescueImmunityTimer: 0,
      frostLockTimer: 0,
      frostLockMax: 0,
      frostLockDrops: 0,
      frostLockMaxDrops: 0,
      frostLockKid: false,
      frostImpactTimer: 0,
      slimeSplatTimer: 0,
      slimeSplatMax: 0,
      slimeSplatKid: false,
      slimeCorner: 'right',
      slimeColour: '#4de6c8',
      slimeImpactTimer: 0,
      slimeSplashFx: [],
      mirrorFlipTimer: 0,
      mirrorFlipIntroTimer: 0,
      mirrorFlipIntroMax: 0.62,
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
      mysteryRibbonOpenFx: null,
      mysteryRibbonSwapFx: null,
      rotateLockShakeTimer: 0,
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
      rotationLocked: !!board.active.rotationLocked,
    };
    if (!canPlace(board, candidate)) return false;
    board.active = candidate;
    if (dx !== 0) {
      resetLockIfAllowed(board);
      board.actedThisPiece = true;
      board.moveLean = Math.max(-1, Math.min(1, dx > 0 ? 1 : -1));
      board.moveOffsetX = Math.max(-1.4, Math.min(1.4, (board.moveOffsetX || 0) - dx));
    }
    if (dy > 0) board.gravityTimer = 0;
    return true;
  }

  function rotatePiece(board, dir, opts) {
    if (!board.active) return false;
    if (board.active.rotationLocked && !(opts && opts.force)) {
      board.rotateLockShakeTimer = 0.28;
      return false;
    }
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
        rotationLocked: !!board.active.rotationLocked,
      };
      if (canPlace(board, candidate)) {
        board.active = candidate;
        board.actedThisPiece = true;
        board.rotSpring = 1.0;
        board.rotSpringDir = dir < 0 ? -1 : 1;
        board.rotPop = 1.0;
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
        if (board.slimeGrid) {
          board.slimeGrid.shift();
          board.slimeGrid.push(new Array(C.COLS).fill(0));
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
    const wasGoldenHelper = board.active.type === 'H1';
    const cells = getActiveCells(board.active);
    let maxY = 0;
    let allAboveVisible = true;
    let bombCell = null;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.y >= 0 && c.y < C.TOTAL_ROWS && c.x >= 0 && c.x < C.COLS) {
        if (isBombPiece) {
          bombCell = { x: c.x, y: c.y };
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

    // v2.8 Frost Lock: bottom 2 rows stay frozen until player drops 3 pieces (Kid: 1 piece), then shatter!
    if ((board.frostLockDrops || 0) > 0) {
      board.frostLockDrops = Math.max(0, board.frostLockDrops - 1);
      if (board.frostLockDrops === 0) {
        triggerFrostShatter(board);
      }
    }

    // v3.2 Slime Puddles: empty-space jelly bumpers count down by 1 per piece drop, then pop cleanly!
    let slimePoppedCount = 0;
    let slimeRemainingCount = 0;
    if (board.slimeGrid) {
      for (let y = 0; y < C.TOTAL_ROWS; y++) {
        for (let x = 0; x < C.COLS; x++) {
          if (board.slimeGrid[y][x] > 0) {
            board.slimeGrid[y][x] -= 1;
            if (board.slimeGrid[y][x] <= 0) {
              board.slimeGrid[y][x] = 0;
              slimePoppedCount++;
              if (!board.slimeSplashFx) board.slimeSplashFx = [];
              const visR = y - C.BUFFER_ROWS;
              for (let s = 0; s < 4; s++) {
                const ang = (s / 4) * Math.PI * 2 + board.rng() * 0.5;
                board.slimeSplashFx.push({
                  x: x + 0.5,
                  y: visR + 0.5,
                  vx: Math.cos(ang) * (2.2 + board.rng() * 2.4),
                  vy: Math.sin(ang) * (2.2 + board.rng() * 2.4) - 2.0,
                  r: 0.18 + board.rng() * 0.16,
                  timer: 0.5,
                  maxTimer: 0.5,
                });
              }
            } else {
              slimeRemainingCount++;
            }
          }
        }
      }
      if (board.slimeSplashFx && board.slimeSplashFx.length > 24) {
        board.slimeSplashFx.splice(0, board.slimeSplashFx.length - 24);
      }
      if (slimePoppedCount > 0 && slimeRemainingCount === 0) {
        board.callouts.push({
          text: 'SLIME POPPED!',
          colour: '#4de6c8',
          accent: '#fffbe0',
          row: Math.max(4, maxY - C.BUFFER_ROWS - 1),
          timer: C.CALLOUT_SEC,
          maxTimer: C.CALLOUT_SEC,
          big: false,
        });
      }
    }

    // v2.8 Starlight Spark Bomb: blasts a full cross (entire row + 3 blocks down) instantly on landing!
    let bombCrossClearedRows = 0;
    if (isBombPiece && bombCell) {
      const bombRes = detonateSparkBomb(board, bombCell);
      bombCrossClearedRows = bombRes && bombRes.clearedRows ? bombRes.clearedRows : 0;
    }

    // Detect full lines (skip frozen bottom 2 rows while Frost Lock is active!)
    const frostLocked = (board.frostLockDrops || 0) > 0;
    const fullRows = [];
    for (let y = 0; y < C.TOTAL_ROWS; y++) {
      if (frostLocked && y >= C.TOTAL_ROWS - 2) continue;
      let full = true;
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] === 0) {
          full = false;
          break;
        }
      }
      if (full) fullRows.push(y);
    }

    // v3.2: Slime puddles live on empty cells only, so completed rows always splice cleanly with full credit!
    const splicedRows = fullRows.slice();
    const linesCleared = splicedRows.length + bombCrossClearedRows;
    let attackSent = 0;
    let cancelledRows = 0;
    let countered = false;
    let counterTargetId = null;
    let lineCoins = 0;
    let paintChainPopped = 0;
    let garbageLanded = 0;
    let allClear = false;
    let backToBack = false;
    const pieceCoins = (!board.pureClassic && (board.actedThisPiece || linesCleared > 0) && (board.piecesPlaced % (C.PIECES_PER_COIN || 2) === 0)) ? 1 : 0;

    if (splicedRows.length > 0) {
      board.clearFlashTimer = C.CLEAR_FLASH_SEC;
      board.clearFlashRows = splicedRows.slice();

      for (let i = 0; i < splicedRows.length; i++) {
        const ry = splicedRows[i];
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

      for (let i = splicedRows.length - 1; i >= 0; i--) {
        board.grid.splice(splicedRows[i], 1);
        if (board.paintGrid) board.paintGrid.splice(splicedRows[i], 1);
        if (board.slimeGrid) board.slimeGrid.splice(splicedRows[i], 1);
      }
      while (board.grid.length < C.TOTAL_ROWS) {
        board.grid.unshift(new Array(C.COLS).fill(0));
        if (board.paintGrid) board.paintGrid.unshift(new Array(C.COLS).fill(0));
        if (board.slimeGrid) board.slimeGrid.unshift(new Array(C.COLS).fill(0));
      }

      const topClearedVis = Math.max(0, splicedRows[0] - C.BUFFER_ROWS);
      board.rowDropBounce = {
        rowsDropped: splicedRows.length,
        cutoffVisRow: topClearedVis,
        timer: 0.28,
        maxTimer: 0.28,
      };
    }

    if (linesCleared > 0) {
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
            y: Math.max(4, ((splicedRows[0] != null ? splicedRows[0] : maxY) - C.BUFFER_ROWS) + 1.5),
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
      const clearRowAvg = splicedRows.length
        ? splicedRows.reduce((s, r) => s + (r - C.BUFFER_ROWS), 0) / splicedRows.length
        : Math.max(4, (bombCell ? bombCell.y : maxY) - C.BUFFER_ROWS);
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

      // Back-to-Back 4-line STARLIGHT! streak detection
      const isQuad = linesCleared >= 4;
      backToBack = isQuad && !!board.b2bActive;
      board.b2bActive = isQuad;
      if (backToBack) {
        board.callouts.push({
          text: 'BACK-TO-BACK!',
          colour: '#ff9d47',
          accent: '#fffbe0',
          row: Math.max(2, clearRowAvg - 1.8),
          timer: C.CALLOUT_SEC,
          maxTimer: C.CALLOUT_SEC,
          big: true,
        });
      }

      // All-Clear detection (100% spotless board!)
      allClear = isBoardEmpty(board);
      if (allClear) {
        board.callouts.push({
          text: 'ALL CLEAR!',
          colour: '#ffe45c',
          accent: '#ff70d9',
          row: 9,
          timer: C.CALLOUT_SEC + 0.35,
          maxTimer: C.CALLOUT_SEC + 0.35,
          big: true,
        });
        const acCols = ['#ffd94a', '#ff7597', '#4fd2ff', '#6ce077', '#c27dff', '#ff9d47'];
        for (let k = 0; k < 20; k++) {
          const ang = (k / 20) * Math.PI * 2 + board.rng() * 0.3;
          const spd = 2.6 + board.rng() * 4.4;
          board.lineConfetti.push({
            x: 5 + (board.rng() - 0.5) * 3.2,
            y: 11,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 2.8,
            rot: board.rng() * Math.PI * 2,
            vrot: (board.rng() - 0.5) * 12,
            colour: acCols[k % acCols.length],
            isStar: true,
            timer: 1.05,
            maxTimer: 1.05,
          });
        }
        if (board.lineConfetti.length > 32) {
          board.lineConfetti.splice(0, board.lineConfetti.length - 32);
        }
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
        const b2bCoins = backToBack ? 2 : 0;
        const allClearCoins = allClear ? 6 : 0;
        const goldenBonusCoins = wasGoldenHelper ? 2 : 0;
        lineCoins = baseCoins + comboCoins + b2bCoins + allClearCoins + goldenBonusCoins;
        if (goldenBonusCoins > 0) {
          board.callouts.push({
            text: '+2🪙 GOLDEN!',
            colour: '#ffe04f',
            accent: '#fffbe0',
            row: Math.max(3, clearRowAvg - 1.0),
            timer: C.CALLOUT_SEC,
            maxTimer: C.CALLOUT_SEC,
            big: false,
          });
        }
      }
    } else {
      board.combo = 0;
      // Ready garbage rises on non-clearing lock
      const garb = applyPendingGarbage(board);
      garbageLanded = garb.addedRows || 0;
      if (garb.toppedOut) allAboveVisible = true;
    }

    // Golden 1x1 Helper Cube landing ripple through touching blocks!
    if (wasGoldenHelper && board.lockGlowCells && board.lockGlowCells.length) {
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
      allClear,
      backToBack,
      combo: board.combo,
      toppedOut,
    };
  }

  function hardDrop(board) {
    if (!board.active) return lockActivePiece(board);
    board.actedThisPiece = true;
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

  function applyThunderZapImpact(board, isKid) {
    // v3.2 Thunder Zap: Storm cloud slams 2 chunky golden bolts into lower stack,
    // punching 2 jagged holes inside their rows (Kid: 1 hole) instead of pushing up rows!
    const targetHoles = isKid ? 1 : 2;
    const candidates = [];
    const minY = Math.max(C.BUFFER_ROWS, C.TOTAL_ROWS - 8);
    for (let y = C.TOTAL_ROWS - 1; y >= minY; y--) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0) {
          candidates.push({ x, y });
        }
      }
    }
    const picked = [];
    const usedCols = new Set();
    const preferredZones = [
      [1, 2, 3, 0],
      [4, 5, 6],
      [7, 8, 9],
    ];
    for (let z = 0; z < preferredZones.length && picked.length < targetHoles; z++) {
      const zoneCols = preferredZones[z];
      const zoneCands = candidates.filter((c) => zoneCols.includes(c.x) && !usedCols.has(c.x));
      if (zoneCands.length) {
        const pickIdx = Math.floor(board.rng() * Math.min(zoneCands.length, 6));
        const chosen = zoneCands[pickIdx];
        picked.push(chosen);
        usedCols.add(chosen.x);
      }
    }
    for (let i = 0; i < candidates.length && picked.length < targetHoles; i++) {
      const c = candidates[i];
      if (!picked.some((p) => p.x === c.x && p.y === c.y)) {
        picked.push(c);
      }
    }

    const hits = [];
    for (let i = 0; i < picked.length; i++) {
      const pt = picked[i];
      const code = board.grid[pt.y][pt.x];
      const visRow = pt.y - C.BUFFER_ROWS;
      board.grid[pt.y][pt.x] = 0;
      if (board.paintGrid) board.paintGrid[pt.y][pt.x] = 0;
      if (board.slimeGrid) board.slimeGrid[pt.y][pt.x] = 0;
      hits.push({ x: pt.x, row: visRow, code });
      addFlyingBlock(board, pt.x, visRow, code, {
        vx: (pt.x - 4.5) * 0.7 + (board.rng() - 0.5) * 2.8,
        vy: -6.8 - board.rng() * 3.0,
        vrot: (i % 2 === 0 ? 1 : -1) * (10 + board.rng() * 6),
        delay: 0.08 + i * 0.08,
        maxTimer: 0.56,
        flashCol: '#fff6a8',
        smoke: true,
      });
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = pt.x + dx;
          const ny = pt.y + dy;
          if (nx < 0 || nx >= C.COLS || ny < C.BUFFER_ROWS || ny >= C.TOTAL_ROWS) continue;
          if (board.grid[ny][nx] !== 0) {
            addBlockImpulse(board, nx, ny - C.BUFFER_ROWS, {
              mode: 'jolt',
              delay: 0.09 + i * 0.08,
              maxTimer: 0.46,
              hopH: 0.72,
              rot: dx * 0.22,
              flashCol: '#fff6a8',
            });
          }
        }
      }
    }

    const boltCols = hits.length
      ? hits.map((h) => h.x)
      : (isKid ? [5] : [2, 5, 8]);
    board.thunderFlashTimer = 1.05;
    board.thunderFx = { timer: 1.05, maxTimer: 1.05, cols: boltCols, hits };
    triggerSkillImpactPunch(board, '#ffd94a', { hitStop: 0.065, jolt: 0.36 });
    if (hits.length > 0) {
      board.callouts.push({
        text: hits.length === 1 ? 'ZAP HOLE!' : `${hits.length} ZAP HOLES!`,
        colour: '#ffd94a',
        accent: '#fffbe0',
        row: Math.max(4, hits[0].row),
        timer: C.CALLOUT_SEC,
        maxTimer: C.CALLOUT_SEC,
        big: false,
      });
    }
    return { holesPunched: hits.length, hits };
  }

  function applyFrostLockImpact(board, isKid) {
    // v2.8 Frost Lock: Slams glossy icicles across bottom 2 rows, freezing them solid
    // until player drops 3 pieces (Kid: 1 piece), then shatters into crystal shards!
    const drops = isKid ? 1 : 3;
    board.frostLockDrops = drops;
    board.frostLockMaxDrops = drops;
    board.frostLockKid = !!isKid;
    board.frostLockTimer = 0;
    board.frostImpactTimer = 0.85;
    board.frostWindFx = { timer: 0.92, maxTimer: 0.92 };
    for (let y = C.TOTAL_ROWS - 2; y < C.TOTAL_ROWS; y++) {
      const visRow = y - C.BUFFER_ROWS;
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0) {
          addBlockImpulse(board, x, visRow, {
            mode: 'wobble',
            delay: 0.06 + (x / C.COLS) * 0.12,
            maxTimer: 0.44,
            dx: (x % 2 === 0 ? -0.1 : 0.1),
            dy: 0.08,
            rot: (x % 2 === 0 ? -0.08 : 0.08),
            flashCol: '#74d7ff',
          });
        }
      }
    }
    triggerSkillImpactPunch(board, '#74d7ff', { hitStop: 0.055, jolt: 0.24 });
    return { frostLockDrops: drops, isKid: !!isKid };
  }

  function applySlimeSplatImpact(board, isKid, corner, customCount) {
    // v3.2 Slime Splat: Giant grinning turquoise slime splatters 4 bouncy jelly puddles (Kid: 2)
    // onto reachable empty spaces along the rival's active surface, blocking placement for 2 drops (Kid: 1)!
    if (!board.slimeGrid) board.slimeGrid = createEmptyPaintGrid();
    const maxPuddles = customCount != null ? customCount : (isKid ? 2 : 4);
    const drops = isKid ? 1 : 2;
    const minY = C.BUFFER_ROWS + 4; // Never block top 4 visible spawn rows!
    const activeSet = new Set();
    if (board.active) {
      const aCells = getActiveCells(board.active);
      for (let i = 0; i < aCells.length; i++) {
        activeSet.add(`${aCells[i].x},${aCells[i].y}`);
      }
    }

    const surfaceCands = [];
    const nearSurfaceCands = [];
    const fallbackCands = [];
    for (let x = 0; x < C.COLS; x++) {
      let topBlockY = C.TOTAL_ROWS;
      for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
        if (board.grid[y][x] !== 0) { topBlockY = y; break; }
      }
      const surfY = topBlockY - 1;
      if (surfY >= minY && surfY < C.TOTAL_ROWS && board.grid[surfY][x] === 0 && !board.slimeGrid[surfY][x] && !activeSet.has(`${x},${surfY}`)) {
        surfaceCands.push({ x, y: surfY });
      }
      const aboveY = topBlockY - 2;
      if (aboveY >= minY && aboveY < C.TOTAL_ROWS && board.grid[aboveY][x] === 0 && !board.slimeGrid[aboveY][x] && !activeSet.has(`${x},${aboveY}`)) {
        nearSurfaceCands.push({ x, y: aboveY });
      }
    }
    for (let y = C.TOTAL_ROWS - 1; y >= Math.max(minY, C.TOTAL_ROWS - 6); y--) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] === 0 && !board.slimeGrid[y][x] && !activeSet.has(`${x},${y}`)) {
          fallbackCands.push({ x, y });
        }
      }
    }

    const placed = [];
    const usedCols = new Set();
    const pickFrom = (list, preferUniqueCol) => {
      const pool = list.slice();
      while (pool.length > 0 && placed.length < maxPuddles) {
        const idx = Math.floor(board.rng() * pool.length);
        const pt = pool.splice(idx, 1)[0];
        if (preferUniqueCol && usedCols.has(pt.x)) continue;
        if (board.slimeGrid[pt.y][pt.x]) continue;
        board.slimeGrid[pt.y][pt.x] = drops;
        usedCols.add(pt.x);
        placed.push({ x: pt.x, row: pt.y - C.BUFFER_ROWS, drops });
        if (pt.y + 1 < C.TOTAL_ROWS && board.grid[pt.y + 1][pt.x] !== 0) {
          addBlockImpulse(board, pt.x, pt.y + 1 - C.BUFFER_ROWS, {
            mode: 'squash',
            delay: 0.1 + placed.length * 0.04,
            maxTimer: 0.56,
            scaleX: 1.28,
            scaleY: 0.5,
            dy: 0.22,
            flashCol: '#4de6c8',
          });
        }
      }
    };
    pickFrom(surfaceCands, true);
    pickFrom(nearSurfaceCands, true);
    pickFrom(fallbackCands, true);
    pickFrom(fallbackCands, false);

    board.slimeSplatTimer = 1.15;
    board.slimeSplatMax = 1.15;
    board.slimeSplatKid = !!isKid;
    board.slimeColour = '#4de6c8';
    board.slimeImpactTimer = 0.72;
    board.slimeCorner = corner || 'centre';
    if (!board.slimeSplashFx) board.slimeSplashFx = [];
    const cx = placed.length ? placed[0].x + 0.5 : 5;
    const cy = placed.length ? placed[0].row + 0.5 : 14;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + board.rng() * 0.4;
      const spd = 2.8 + board.rng() * 4.4;
      board.slimeSplashFx.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.6,
        r: 0.22 + board.rng() * 0.22,
        timer: 0.62,
        maxTimer: 0.62,
      });
    }
    if (board.slimeSplashFx.length > 24) board.slimeSplashFx.splice(0, board.slimeSplashFx.length - 24);
    triggerSkillImpactPunch(board, '#4de6c8', { hitStop: 0.06, jolt: 0.28 });
    return { puddlesPlaced: placed.length, coatedCount: placed.length, drops, puddles: placed, coated: placed };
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
    // v2.8 Starlight Spark Bomb: blasts a full cross (entire row + 3 blocks down) on landing!
    let blasted = 0;
    const blastedBlocks = [];
    const bombVisRow = bomb.y - C.BUFFER_ROWS;

    // 1. Blast 3 blocks straight down below the bomb's landing row
    for (let dy = 1; dy <= 3; dy++) {
      const ty = bomb.y + dy;
      if (ty < 0 || ty >= C.TOTAL_ROWS) continue;
      if (board.grid[ty][bomb.x] !== 0) {
        const code = board.grid[ty][bomb.x];
        const visR = ty - C.BUFFER_ROWS;
        blastedBlocks.push({ x: bomb.x, row: visR, code });
        addFlyingBlock(board, bomb.x, visR, code, {
          vx: (board.rng() - 0.5) * 4.2,
          vy: -4.2 - dy * 1.1,
          vrot: (dy % 2 === 0 ? 1 : -1) * (9 + board.rng() * 7),
          maxTimer: 0.62,
          flashCol: '#ffe45c',
          smoke: true,
        });
        board.grid[ty][bomb.x] = 0;
        if (board.paintGrid) board.paintGrid[ty][bomb.x] = 0;
        if (board.slimeGrid) board.slimeGrid[ty][bomb.x] = 0;
        blasted++;
      }
    }

    // 2. Blast the ENTIRE row where the bomb landed and drop the stack cleanly (counts as a cleared line!)
    let clearedRows = 0;
    if (bomb.y >= C.BUFFER_ROWS && bomb.y < C.TOTAL_ROWS) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[bomb.y][x] !== 0) {
          const code = board.grid[bomb.y][x];
          blastedBlocks.push({ x, row: bombVisRow, code });
          addFlyingBlock(board, x, bombVisRow, code, {
            vx: (x - bomb.x) * 1.25 + (board.rng() - 0.5) * 2.2,
            vy: -6.2 - board.rng() * 2.8,
            vrot: (x >= bomb.x ? 1 : -1) * (8 + board.rng() * 8),
            maxTimer: 0.64,
            flashCol: '#ffe45c',
            smoke: true,
          });
          blasted++;
        }
      }
      board.grid.splice(bomb.y, 1);
      board.grid.unshift(new Array(C.COLS).fill(0));
      if (board.paintGrid) {
        board.paintGrid.splice(bomb.y, 1);
        board.paintGrid.unshift(new Array(C.COLS).fill(0));
      }
      if (board.slimeGrid) {
        board.slimeGrid.splice(bomb.y, 1);
        board.slimeGrid.unshift(new Array(C.COLS).fill(0));
      }
      clearedRows = 1;
      board.skillLinesCleared = (board.skillLinesCleared || 0) + 1;
      board.rowDropBounce = {
        rowsDropped: 1,
        cutoffVisRow: Math.max(0, bombVisRow),
        timer: 0.3,
        maxTimer: 0.3,
      };
      board.sparkleBursts.push({ row: bombVisRow, timer: 0.56, maxTimer: 0.56 });
    }

    for (let dy = -2; dy <= 3; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dy === 0 || (dx === 0 && dy > 0 && dy <= 3)) continue;
        const tx = bomb.x + dx;
        const ty = bomb.y + dy;
        if (tx < 0 || tx >= C.COLS || ty < C.BUFFER_ROWS || ty >= C.TOTAL_ROWS) continue;
        if (board.grid[ty][tx] !== 0) {
          addBlockImpulse(board, tx, ty - C.BUFFER_ROWS, {
            mode: 'wobble',
            delay: 0.04,
            maxTimer: 0.52,
            dx: dx * 0.22,
            dy: dy * 0.14,
            rot: (dx >= 0 ? 1 : -1) * 0.22,
            flashCol: '#ffd24a',
          });
        }
      }
    }
    board.bombBlastFx.push({
      x: bomb.x,
      row: bombVisRow,
      crossRow: bombVisRow,
      downCells: 3,
      blocks: blastedBlocks,
      timer: 0.78,
      maxTimer: 0.78,
    });
    if (board.bombBlastFx.length > 4) board.bombBlastFx.shift();
    triggerSkillImpactPunch(board, '#ffd24a', { hitStop: 0.075, jolt: 0.36 });
    board.score += blasted * 35 + 100;
    board.callouts.push({
      text: 'STARBURST BOOM!',
      colour: '#ffd24a',
      accent: '#fffbe0',
      row: Math.max(3, bombVisRow),
      timer: C.CALLOUT_SEC,
      maxTimer: C.CALLOUT_SEC,
      big: true,
    });
    return { blasted, clearedRows };
  }

  function stepBoard(board, dt, softDropHeld) {
    const safeDt = Math.max(0, Math.min(0.1, dt || 0));
    board.elapsedSec += safeDt;

    // Smoothly decay piece slide, lean & rotation spring
    if (Math.abs(board.moveOffsetX || 0) > 0.004) {
      board.moveOffsetX *= Math.max(0, 1 - safeDt * 22);
      if (Math.abs(board.moveOffsetX) < 0.008) board.moveOffsetX = 0;
    }
    if (Math.abs(board.moveLean || 0) > 0.005) {
      board.moveLean *= Math.max(0, 1 - safeDt * 10);
      if (Math.abs(board.moveLean) < 0.01) board.moveLean = 0;
    }
    if ((board.rotSpring || 0) > 0) {
      board.rotSpring = Math.max(0, board.rotSpring - safeDt * 4.4);
    }
    if ((board.rotPop || 0) > 0) {
      board.rotPop = Math.max(0, board.rotPop - safeDt * 6.5);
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
        const detRes = detonateSparkBomb(board, bm);
        bombBlastedCount += detRes && typeof detRes.blasted === 'number' ? detRes.blasted : 0;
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
    if ((board.bubblePulseTimer || 0) > 0) board.bubblePulseTimer = Math.max(0, board.bubblePulseTimer - safeDt);
    if ((board.frostImpactTimer || 0) > 0) board.frostImpactTimer = Math.max(0, board.frostImpactTimer - safeDt);
    if (board.frostLockTimer > 0) {
      board.frostLockTimer = Math.max(0, board.frostLockTimer - safeDt);
      if (board.frostLockTimer === 0) triggerFrostShatter(board);
    }
    if (board.slimeSplatTimer > 0) board.slimeSplatTimer = Math.max(0, board.slimeSplatTimer - safeDt);
    if (board.slimeImpactTimer > 0) board.slimeImpactTimer = Math.max(0, board.slimeImpactTimer - safeDt);
    if (board.mirrorFlipTimer > 0) board.mirrorFlipTimer = Math.max(0, board.mirrorFlipTimer - safeDt);
    if ((board.mirrorFlipIntroTimer || 0) > 0) board.mirrorFlipIntroTimer = Math.max(0, board.mirrorFlipIntroTimer - safeDt);
    if (board.mysteryRibbonOpenFx) {
      board.mysteryRibbonOpenFx.timer -= safeDt;
      const pcs = board.mysteryRibbonOpenFx.pieces || [];
      for (let i = 0; i < pcs.length; i++) {
        pcs[i].x += pcs[i].vx * safeDt;
        pcs[i].y += pcs[i].vy * safeDt;
        pcs[i].vy += 9.5 * safeDt;
        pcs[i].rot += pcs[i].vrot * safeDt;
      }
      if (board.mysteryRibbonOpenFx.timer <= 0) board.mysteryRibbonOpenFx = null;
    }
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
    if (board.mysteryRibbonSwapFx) {
      board.mysteryRibbonSwapFx.timer -= safeDt;
      if (board.mysteryRibbonSwapFx.timer <= 0) board.mysteryRibbonSwapFx = null;
    }
    if ((board.rotateLockShakeTimer || 0) > 0) {
      board.rotateLockShakeTimer = Math.max(0, board.rotateLockShakeTimer - safeDt);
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
          if (softDropHeld) {
            board.actedThisPiece = true;
            board.score += 1;
          }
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
        if (board.slimeGrid) {
          board.slimeGrid.pop();
          board.slimeGrid.unshift(new Array(C.COLS).fill(0));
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

  function applyGoldenDrop(board, count) {
    ensureNextQueue(board);
    const n = Math.max(1, Math.min(3, count || 1));
    if (n === 1) {
      if (board.nextQueue[0] !== 'H1') {
        board.nextQueue.unshift('H1');
      }
    } else {
      for (let i = 0; i < n; i++) {
        board.nextQueue.unshift('H1');
      }
    }
    const stackH = getStackHeight(board);
    const landRow = Math.max(4, C.VISIBLE_ROWS - Math.max(2, stackH));
    const landCol = findBestHelperSpawnX(board) + 1;
    board.goldenDropFx = { timer: 0.98, maxTimer: 0.98, landCol: Math.max(0.5, Math.min(C.COLS - 0.5, landCol)), landRow };
    triggerGoldenRipple(board, landCol, landRow);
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
    // v2.8 Magic Paintbrush: Sweeps bottom 4 rows, paints shut up to 3 trapped holes
    // with rainbow blocks (falling back to nearest-to-complete gaps if < 3 trapped holes),
    // and immediately bursts any completed rows in rainbow confetti!
    if (!board.paintGrid) board.paintGrid = createEmptyPaintGrid();
    if (!board.slimeGrid) board.slimeGrid = createEmptyPaintGrid();
    const startY = Math.max(C.BUFFER_ROWS, C.TOTAL_ROWS - 4);
    const rowFillCount = {};
    for (let y = startY; y < C.TOTAL_ROWS; y++) {
      let c = 0;
      for (let x = 0; x < C.COLS; x++) if (board.grid[y][x] !== 0) c++;
      rowFillCount[y] = c;
    }

    const trapped = [];
    const openGaps = [];
    for (let y = C.TOTAL_ROWS - 1; y >= startY; y--) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0) continue;
        let hasRoof = false;
        for (let ry = C.BUFFER_ROWS; ry < y; ry++) {
          if (board.grid[ry][x] !== 0) { hasRoof = true; break; }
        }
        const entry = { x, y, fill: rowFillCount[y] || 0 };
        if (hasRoof) trapped.push(entry);
        else if (rowFillCount[y] > 0) openGaps.push(entry);
      }
    }
    const sortByAlmostFull = (a, b) => (b.fill - a.fill) || (b.y - a.y);
    trapped.sort(sortByAlmostFull);
    openGaps.sort(sortByAlmostFull);

    const targets = trapped.concat(openGaps).slice(0, 3);
    const painted = [];
    for (let i = 0; i < targets.length; i++) {
      const pt = targets[i];
      const code = ((pt.x + pt.y) % 7) + 1;
      board.grid[pt.y][pt.x] = code;
      board.paintGrid[pt.y][pt.x] = 1;
      const visR = pt.y - C.BUFFER_ROWS;
      painted.push({ x: pt.x, row: visR });
      addBlockImpulse(board, pt.x, visR, {
        mode: 'hop',
        delay: 0.06 + i * 0.08,
        maxTimer: 0.44,
        hopH: 0.52,
        rot: (i % 2 === 0 ? 1 : -1) * 0.16,
        flashCol: '#ff7ad9',
      });
    }

    const frostLocked = (board.frostLockDrops || 0) > 0;
    const completed = [];
    for (let y = startY; y < C.TOTAL_ROWS; y++) {
      if (frostLocked && y >= C.TOTAL_ROWS - 2) continue;
      let full = true;
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] === 0) { full = false; break; }
      }
      if (full) completed.push(y);
    }

    let clearedRows = 0;
    if (completed.length > 0) {
      const colours = ['#ffd94a', '#ff7597', '#4fd2ff', '#6ce077', '#c27dff', '#ff9d47'];
      const popped = [];
      for (let i = 0; i < completed.length; i++) {
        const ry = completed[i];
        const visRow = ry - C.BUFFER_ROWS;
        const blocks = [];
        for (let x = 0; x < C.COLS; x++) {
          const code = board.grid[ry][x];
          blocks.push({ x, code });
          popped.push({ x, row: visRow, code });
          addFlyingBlock(board, x, visRow, code, {
            vx: (x - 4.5) * 0.7 + (board.rng() - 0.5) * 2.0,
            vy: -6.4 - board.rng() * 3.0,
            vrot: (board.rng() - 0.5) * 14,
            delay: 0.08 + x * 0.025,
            maxTimer: 0.56,
            flashCol: '#ff7ad9',
            confetti: true,
          });
        }
        board.peelingRows.push({ row: visRow, blocks, timer: 0.48, maxTimer: 0.48 });
        board.sparkleBursts.push({ row: visRow, timer: 0.55, maxTimer: 0.55 });
      }
      for (let c = 0; c < 18; c++) {
        board.lineConfetti.push({
          x: board.rng() * C.COLS,
          y: Math.max(12, C.VISIBLE_ROWS - 4) + board.rng() * 3,
          vx: (board.rng() - 0.5) * 6.5,
          vy: -4.5 - board.rng() * 4.2,
          rot: board.rng() * Math.PI * 2,
          vrot: (board.rng() - 0.5) * 11,
          colour: colours[c % colours.length],
          timer: 0.78,
          maxTimer: 0.78,
        });
      }
      for (let i = completed.length - 1; i >= 0; i--) {
        board.grid.splice(completed[i], 1);
        board.paintGrid.splice(completed[i], 1);
        board.slimeGrid.splice(completed[i], 1);
      }
      while (board.grid.length < C.TOTAL_ROWS) {
        board.grid.unshift(new Array(C.COLS).fill(0));
        board.paintGrid.unshift(new Array(C.COLS).fill(0));
        board.slimeGrid.unshift(new Array(C.COLS).fill(0));
      }
      clearedRows = completed.length;
      board.linesClearedTotal = (board.linesClearedTotal || 0) + clearedRows;
      board.skillLinesCleared = (board.skillLinesCleared || 0) + clearedRows;
      board.score += clearedRows * 120;
      board.paintChainFx.push({ timer: 0.72, maxTimer: 0.72, blocks: popped });
      board.rowDropBounce = {
        rowsDropped: clearedRows,
        cutoffVisRow: Math.max(0, completed[0] - C.BUFFER_ROWS),
        timer: 0.32,
        maxTimer: 0.32,
      };
      board.callouts.push({
        text: 'RAINBOW CLEAR!',
        colour: '#ff7ad9',
        accent: '#fffbe0',
        row: Math.max(4, completed[0] - C.BUFFER_ROWS),
        timer: C.CALLOUT_SEC,
        maxTimer: C.CALLOUT_SEC,
        big: true,
      });
    }

    board.paintbrushFx = {
      timer: 0.96,
      maxTimer: 0.96,
      targets: painted,
      clearedRows,
    };
    triggerSkillImpactPunch(board, '#ff7ad9', { hitStop: clearedRows > 0 ? 0.06 : 0, jolt: clearedRows > 0 ? 0.24 : 0.16 });
    return { paintedCount: painted.length, clearedRows, targets: painted };
  }

  function applyRainbowBeam(board) {
    // v3.2 Rainbow Top-Shave: Sweeps a horizontal rainbow laser across the top 2 occupied rows
    // of the player's stack, slicing off messy peaks and popping any slime puddles in those rows!
    let topY = -1;
    for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0 || (board.slimeGrid && board.slimeGrid[y][x] > 0)) {
          topY = y;
          break;
        }
      }
      if (topY !== -1) break;
    }
    if (topY === -1) {
      const fallbackRows = [C.VISIBLE_ROWS - 2, C.VISIBLE_ROWS - 1];
      board.rainbowBeamFx = { rows: fallbackRows, col: 0, timer: 0.92, maxTimer: 0.92, zappedBlocks: [] };
      triggerSkillImpactPunch(board, '#ff78c8', { hitStop: 0.055, jolt: 0.22 });
      return { zapped: 0, rows: fallbackRows, slimePopped: 0, col: fallbackRows[0] };
    }
    const targetYs = [topY];
    if (topY + 1 < C.TOTAL_ROWS) targetYs.push(topY + 1);
    let zapped = 0;
    let slimePopped = 0;
    const zappedBlocks = [];
    const sweptVisRows = targetYs.map((y) => y - C.BUFFER_ROWS);
    for (let r = 0; r < targetYs.length; r++) {
      const y = targetYs[r];
      const visRow = y - C.BUFFER_ROWS;
      for (let x = 0; x < C.COLS; x++) {
        if (board.slimeGrid && board.slimeGrid[y][x] > 0) {
          board.slimeGrid[y][x] = 0;
          slimePopped++;
        }
        if (board.grid[y][x] !== 0) {
          const prevCode = board.grid[y][x];
          board.grid[y][x] = 0;
          if (board.paintGrid) board.paintGrid[y][x] = 0;
          zappedBlocks.push({ col: x, row: visRow, code: prevCode, order: zapped });
          zapped++;
        }
      }
      board.sparkleBursts.push({ row: visRow, timer: 0.55, maxTimer: 0.55 });
    }
    board.rainbowBeamFx = { rows: sweptVisRows, col: 0, timer: 0.98, maxTimer: 0.98, zappedBlocks };
    triggerSkillImpactPunch(board, '#ff78c8', { hitStop: 0.065, jolt: 0.28 });
    return { zapped, rows: sweptVisRows, slimePopped, col: sweptVisRows[0] };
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
      const sRow = board.slimeGrid ? board.slimeGrid[y].slice() : null;
      const pRow = board.paintGrid ? board.paintGrid[y].slice() : null;
      for (let x = 0; x < C.COLS; x++) {
        const nx = (x + shift + C.COLS) % C.COLS;
        board.grid[y][nx] = row[x];
        if (sRow) board.slimeGrid[y][nx] = sRow[x];
        if (pRow) board.paintGrid[y][nx] = pRow[x];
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
      return { twisted: true, mode: 'next', locked: false };
    }
    if (!board.active) return { twisted: false, mode: 'active', locked: false };
    const ok = rotatePiece(board, 1, { force: true });
    board.active.rotationLocked = true;
    board.rotateLockShakeTimer = 0.34;
    board.giggleTwistFx = { timer: 0.82, maxTimer: 0.82, mode: 'active' };
    board.callouts.push({
      text: '🔒 TWIST LOCKED!',
      colour: '#ff8ad4',
      accent: '#fffbe0',
      row: Math.max(3, (board.active.y || 4) - C.BUFFER_ROWS),
      timer: C.CALLOUT_SEC,
      maxTimer: C.CALLOUT_SEC,
      big: false,
    });
    return { twisted: ok, mode: 'active', locked: true };
  }

  function pickSurpriseSwapType(curType, rng) {
    const r = typeof rng === 'function' ? rng : Math.random;
    const tricky = ['S', 'Z'].filter((t) => t !== curType);
    const others = ['T', 'J', 'L'].filter((t) => t !== curType);
    if (tricky.length > 0 && (others.length === 0 || r() < 0.72)) {
      return tricky[Math.floor(r() * tricky.length)];
    }
    return others[Math.floor(r() * others.length)];
  }

  function applyMysteryRibbon(board, isKid) {
    ensureNextQueue(board);
    if (isKid) {
      const curNext = board.nextQueue[0];
      if (curNext && curNext !== 'H1' && curNext !== 'BOMB') {
        board.nextQueue[0] = pickSurpriseSwapType(curNext, board.rng);
      }
      board.mysteryRibbonRemaining = 1;
      board.mysteryRibbonKid = true;
      board.mysteryRibbonPopTimer = 0.58;
      board.mysteryRibbonPopMax = 0.58;
      return { wrapped: 1, clue: true, mode: 'next', swappedTo: board.nextQueue[0] };
    }

    if (board.active && board.active.type !== 'H1' && board.active.type !== 'BOMB') {
      const oldType = board.active.type;
      const newType = pickSurpriseSwapType(oldType, board.rng);
      const nudges = [
        [0, 0], [-1, 0], [1, 0], [0, -1],
        [-2, 0], [2, 0], [0, -2], [-1, -1], [1, -1],
      ];
      let placed = null;
      for (let i = 0; i < nudges.length; i++) {
        const cand = {
          type: newType,
          rot: 0,
          x: board.active.x + nudges[i][0],
          y: board.active.y + nudges[i][1],
          rotationLocked: !!board.active.rotationLocked,
        };
        if (canPlace(board, cand)) {
          placed = cand;
          break;
        }
      }
      if (placed) {
        board.active = placed;
        board.rotPop = 1.0;
        const colours = ['#ff7096', '#ffd94a', '#4fd2ff', '#6ce077', '#c27dff', '#fffbe0'];
        const pieces = [];
        for (let i = 0; i < 14; i++) {
          const ang = (i / 14) * Math.PI * 2 + (board.rng() - 0.5) * 0.3;
          pieces.push({
            vx: Math.cos(ang) * (1.8 + board.rng() * 2.2),
            vy: Math.sin(ang) * (1.8 + board.rng() * 2.2) - 0.9,
            colour: colours[i % colours.length],
            size: 0.18 + board.rng() * 0.14,
            rot: board.rng() * Math.PI * 2,
          });
        }
        board.mysteryRibbonSwapFx = { timer: 0.85, maxTimer: 0.85, pieces };
        board.callouts.push({
          text: '🎁 SURPRISE!',
          colour: '#ff7096',
          accent: '#fffbe0',
          row: Math.max(3, (board.active.y || 4) - C.BUFFER_ROWS),
          timer: C.CALLOUT_SEC,
          maxTimer: C.CALLOUT_SEC,
          big: false,
        });
        triggerSkillImpactPunch(board, '#ff7096', { hitStop: 0.03, jolt: 0.14 });
        return { swapped: true, mode: 'active', fromType: oldType, toType: newType };
      }
    }

    // Safe fallback if active piece is a Golden Helper, Spark Bomb, or null
    const curNext = board.nextQueue[0];
    if (curNext && curNext !== 'H1' && curNext !== 'BOMB') {
      board.nextQueue[0] = pickSurpriseSwapType(curNext, board.rng);
    }
    board.mysteryRibbonRemaining = 1;
    board.mysteryRibbonKid = false;
    board.mysteryRibbonPopTimer = 0.58;
    board.mysteryRibbonPopMax = 0.58;
    return { swapped: true, wrapped: 1, mode: 'next', swappedTo: board.nextQueue[0] };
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
    board.frostLockDrops = 0;
    board.mirrorFlipTimer = 0;
    if (board.slimeGrid) {
      for (let y = 0; y < C.TOTAL_ROWS; y++) board.slimeGrid[y].fill(0);
    }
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
      if (board.slimeGrid) board.slimeGrid[y].fill(0);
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
      if (board.slimeGrid) board.slimeGrid[y].fill(0);
    }
    board.pendingGarbage = [];
    board.activeBombs = [];
    board.frostLockTimer = 0;
    board.frostLockDrops = 0;
    board.frostLockMaxDrops = 0;
    board.slimeSplatTimer = 0;
    board.mirrorFlipTimer = 0;
    board.mirrorFlipIntroTimer = 0;
    board.rainbowWaveTimer = 0;
    board.mysteryRibbonRemaining = 0;
    board.mysteryRibbonOpenFx = null;
    board.mysteryRibbonSwapFx = null;
    board.rotateLockShakeTimer = 0;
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
    if (!board) return { ok: false, cleared: 0, slimeWashed: 0 };
    const targetRow = C.TOTAL_ROWS - 1;
    const palette = [1, 2, 3, 4, 5, 6, 7];
    if (board.slimeGrid) {
      for (let y = 0; y < C.TOTAL_ROWS; y++) {
        for (let x = 0; x < C.COLS; x++) {
          if (board.slimeGrid[y][x] > 0) {
            board.slimeGrid[y][x] = Math.max(0, board.slimeGrid[y][x] - 1);
          }
        }
      }
    }
    for (let x = 0; x < C.COLS; x++) {
      if (board.slimeGrid) board.slimeGrid[targetRow][x] = 0;
      if (board.grid[targetRow][x] === 0) {
        board.grid[targetRow][x] = palette[(x + targetRow) % palette.length];
      }
    }
    const visRow = targetRow - C.BUFFER_ROWS;

    board.clearFlashTimer = C.CLEAR_FLASH_SEC;
    board.clearFlashRows = [targetRow];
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
    if (board.slimeGrid) {
      board.slimeGrid.splice(targetRow, 1);
      board.slimeGrid.unshift(new Array(C.COLS).fill(0));
    }
    board.rowDropBounce = {
      rowsDropped: 1,
      cutoffVisRow: Math.max(0, visRow),
      timer: 0.28,
      maxTimer: 0.28,
    };
    board.linesClearedTotal = (board.linesClearedTotal || 0) + 1;
    return { ok: true, cleared: 1, slimeWashed: 0 };
  }

  function patchSingleTrappedHole(board) {
    if (!board || !board.grid) return { patched: false };
    const startY = Math.max(C.BUFFER_ROWS, C.TOTAL_ROWS - 6);
    for (let y = C.TOTAL_ROWS - 1; y >= startY; y--) {
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0) continue;
        let hasAbove = false;
        for (let ay = C.BUFFER_ROWS; ay < y; ay++) {
          if (board.grid[ay][x] !== 0) { hasAbove = true; break; }
        }
        if (hasAbove) {
          board.grid[y][x] = 8;
          if (board.paintGrid && board.paintGrid[y]) board.paintGrid[y][x] = 1;
          addBlockImpulse(board, x, y - C.BUFFER_ROWS, {
            mode: 'hop',
            delay: 0.02,
            maxTimer: 0.44,
            hopH: 0.45,
            flashCol: '#ffe45c',
          });
          return { patched: true, x, y };
        }
      }
    }
    return { patched: false };
  }

  function applyTeamRescue(board) {
    if (!board || !board.grid) return { rowsCleared: 0, holesPatched: 0, slimePopped: 0, unfrozen: false };
    let rowsCleared = 0;
    let holesPatched = 0;
    let slimePopped = 0;
    let unfrozen = false;

    // 1. Cleanse frost lock & slime puddles across the board
    if ((board.frostLockDrops || 0) > 0) {
      board.frostLockDrops = 0;
      unfrozen = true;
      if (typeof triggerFrostShatter === 'function') triggerFrostShatter(board);
    }
    if (board.slimeGrid) {
      for (let y = 0; y < C.TOTAL_ROWS; y++) {
        for (let x = 0; x < C.COLS; x++) {
          if (board.slimeGrid[y][x] > 0) {
            board.slimeGrid[y][x] = 0;
            slimePopped++;
          }
        }
      }
      board.slimeSplatDrops = 0;
    }

    // 2. If stack is high (>= 6), shave the top 2 occupied rows; otherwise patch up to 2 trapped holes
    const height = getStackHeight(board);
    if (height >= 6) {
      let topY = -1;
      for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
        for (let x = 0; x < C.COLS; x++) {
          if (board.grid[y][x] !== 0) {
            topY = y;
            break;
          }
        }
        if (topY !== -1) break;
      }
      if (topY !== -1) {
        const targetYs = [topY];
        if (topY + 1 < C.TOTAL_ROWS) targetYs.push(topY + 1);
        for (let r = 0; r < targetYs.length; r++) {
          const y = targetYs[r];
          const visRow = y - C.BUFFER_ROWS;
          let hadAny = false;
          for (let x = 0; x < C.COLS; x++) {
            if (board.grid[y][x] !== 0) {
              board.grid[y][x] = 0;
              if (board.paintGrid && board.paintGrid[y]) board.paintGrid[y][x] = 0;
              hadAny = true;
            }
          }
          if (hadAny) {
            rowsCleared++;
            board.sparkleBursts.push({ row: visRow, timer: 0.6, maxTimer: 0.6 });
          }
        }
      }
    } else {
      for (let k = 0; k < 2; k++) {
        const pRes = patchSingleTrappedHole(board);
        if (pRes && pRes.patched) holesPatched++;
      }
    }

    // 3. Queue a Golden 1x1 Helper Cube to help tidy up
    applyGoldenDrop(board, 1);
    triggerSkillImpactPunch(board, '#ff85b3', { hitStop: 0.04, jolt: 0.16 });
    return { rowsCleared, holesPatched, slimePopped, unfrozen };
  }

  function applyMessyRowWash(board, maxRows) {
    if (!board || !board.grid) return { rowsCleared: 0, slimePopped: 0, unfrozen: false };
    const limit = Math.max(1, maxRows || 2);
    let slimePopped = 0;
    let unfrozen = false;
    if ((board.frostLockDrops || 0) > 0) {
      board.frostLockDrops = 0;
      unfrozen = true;
      if (typeof triggerFrostShatter === 'function') triggerFrostShatter(board);
    }
    if (board.slimeGrid) {
      for (let y = 0; y < C.TOTAL_ROWS; y++) {
        for (let x = 0; x < C.COLS; x++) {
          if (board.slimeGrid[y][x] > 0) {
            board.slimeGrid[y][x] = 0;
            slimePopped++;
          }
        }
      }
      board.slimeSplatDrops = 0;
    }

    // Score each occupied row by trapped holes (empty cells under blocks) + height so the messiest rows wash away!
    const candidates = [];
    for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
      let filled = 0;
      let holes = 0;
      for (let x = 0; x < C.COLS; x++) {
        if (board.grid[y][x] !== 0) {
          filled++;
        } else {
          for (let ay = C.BUFFER_ROWS; ay < y; ay++) {
            if (board.grid[ay][x] !== 0) { holes++; break; }
          }
        }
      }
      if (filled > 0) {
        candidates.push({ y, score: holes * 10 + (C.TOTAL_ROWS - y) * 0.4 + (C.COLS - filled) });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    const toClear = candidates.slice(0, limit).map((c) => c.y).sort((a, b) => a - b);
    let rowsCleared = 0;
    for (let i = 0; i < toClear.length; i++) {
      const y = toClear[i];
      const visRow = y - C.BUFFER_ROWS;
      board.grid.splice(y, 1);
      board.grid.unshift(new Array(C.COLS).fill(0));
      if (board.paintGrid) {
        board.paintGrid.splice(y, 1);
        board.paintGrid.unshift(new Array(C.COLS).fill(0));
      }
      if (board.slimeGrid) {
        board.slimeGrid.splice(y, 1);
        board.slimeGrid.unshift(new Array(C.COLS).fill(0));
      }
      board.sparkleBursts.push({ row: visRow, timer: 0.62, maxTimer: 0.62 });
      rowsCleared++;
    }
    triggerSkillImpactPunch(board, '#4fd2ff', { hitStop: 0.055, jolt: 0.24 });
    return { rowsCleared, slimePopped, unfrozen };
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
    applyFrostLockImpact,
    applySlimeSplatImpact,
    triggerBubbleShieldPop,
    triggerGoldenRipple,
    triggerFrostShatter,
    applyMagnetFix,
    applyRowScrambler,
    applyGiggleTwist,
    applyMysteryRibbon,
    applyRescueClear,
    patchSingleTrappedHole,
    applyTeamRescue,
    applyMessyRowWash,
    getStackHeight,
    isBoardEmpty,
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
