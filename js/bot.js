/* js/bot.js — Friendly Kid / Family / Pro Bot AI Controller for Starlight Blocks */
(function (root, factory) {
  const C = typeof module === 'object' && module.exports
    ? require('./constants.js')
    : root.StarlightBlocksConstants;
  const B = typeof module === 'object' && module.exports
    ? require('./board.js')
    : root.StarlightBlocksBoard;
  const M = typeof module === 'object' && module.exports
    ? require('./match.js')
    : root.StarlightBlocksMatch;
  const api = factory(C, B, M);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksBot = api;
})(typeof window !== 'undefined' ? window : globalThis, function (C, B, M) {
  'use strict';

  // Option A: Relaxed Family Ladder pacing
  // Kid: ~1 line every 15-20s with occasional harmless mis-drops
  // Family: ~1 line every 6-8s with breathing pauses
  // Pro: ~1 line every 3-4s, brisk human pace
  const BOT_TUNING = {
    kid: { actionInterval: 0.68, piecePause: 2.5, mistakeRate: 0.44, powerInterval: 15.0, hardDropChance: 0.12 },
    family: { actionInterval: 0.27, piecePause: 1.05, mistakeRate: 0.16, powerInterval: 6.5, hardDropChance: 0.46 },
    pro: { actionInterval: 0.13, piecePause: 0.35, mistakeRate: 0.04, powerInterval: 4.2, hardDropChance: 0.85 },
  };

  function createBotController(playerId, difficulty) {
    const diff = BOT_TUNING[difficulty] ? difficulty : 'family';
    return {
      playerId,
      difficulty: diff,
      actionTimer: 0.4,
      pauseTimer: 0.5,
      powerTimer: diff === 'kid' ? 12.0 : (diff === 'family' ? 6.5 : 4.5),
      plan: null,
      plannedPieceSig: '',
    };
  }

  function evaluateGrid(grid) {
    let lines = 0;
    let holes = 0;
    let aggregateHeight = 0;
    let bumpiness = 0;
    const heights = new Array(C.COLS).fill(0);

    for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
      let full = true;
      for (let x = 0; x < C.COLS; x++) {
        if (grid[y][x] === 0) {
          full = false;
          break;
        }
      }
      if (full) lines++;
    }

    for (let x = 0; x < C.COLS; x++) {
      let seen = false;
      for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
        if (grid[y][x] !== 0) {
          if (!seen) {
            heights[x] = C.TOTAL_ROWS - y;
            seen = true;
          }
        } else if (seen) {
          holes++;
        }
      }
      aggregateHeight += heights[x];
    }

    for (let x = 0; x < C.COLS - 1; x++) {
      bumpiness += Math.abs(heights[x] - heights[x + 1]);
    }

    return lines * 8.2 - aggregateHeight * 0.52 - holes * 3.8 - bumpiness * 0.24;
  }

  function choosePlacement(board, difficulty, rng) {
    if (!board.active) return null;
    const type = board.active.type;
    const maxRots = (type === 'O' || type === 'H1') ? 1 : (type === 'I' || type === 'S' || type === 'Z' ? 2 : 4);
    const candidates = [];

    for (let rot = 0; rot < maxRots; rot++) {
      for (let x = -2; x < C.COLS + 1; x++) {
        const piece = { type, rot, x, y: board.active.y };
        if (!B.canPlace(board, piece)) continue;
        while (B.canPlace(board, { type, rot, x, y: piece.y + 1 })) {
          piece.y++;
        }
        const cells = B.getActiveCells(piece);
        // Clone minimal grid rows
        const simGrid = board.grid.map((row) => row.slice());
        const code = C.PIECES[type].code;
        for (let i = 0; i < cells.length; i++) {
          const c = cells[i];
          if (c.y >= 0 && c.y < C.TOTAL_ROWS && c.x >= 0 && c.x < C.COLS) {
            simGrid[c.y][c.x] = code;
          }
        }
        const score = evaluateGrid(simGrid);
        candidates.push({ rot, x, score });
      }
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => b.score - a.score);
    const tuning = BOT_TUNING[difficulty] || BOT_TUNING.family;
    if (candidates.length > 2 && rng() < tuning.mistakeRate) {
      const idx = 1 + Math.floor(rng() * Math.min(3, candidates.length - 1));
      return candidates[idx];
    }
    return candidates[0];
  }

  function tryBotPowers(bot, match, player) {
    if (match.pureClassic || player.ko) return;
    // Check ready (0s cooldown) skills first
    for (let i = 0; i < 2; i++) {
      const sk = C.SKILLS[player.skills[i]];
      if (!sk || player.skillCooldowns[i] > 0) continue;
      if (sk.id === 'star_sweep' && B.getStackHeight(player.board) < 6) continue;
      if (sk.id === 'bubble_shield' && player.board.bubbleShield) continue;
      M.useSkill(match, player.id, i);
      return;
    }
    // Check affordable tricks
    for (let s = 0; s < player.trickSlots.length; s++) {
      const slot = player.trickSlots[s];
      if (!slot || slot.cooldown > 0) continue;
      const trick = C.TRICKS[slot.trickId];
      if (!trick || player.coins < trick.cost) continue;
      if (trick.id === 'magnet_fix' && B.getStackHeight(player.board) < 4) continue;
      M.buyTrick(match, player.id, s);
      return;
    }
  }

  function stepBot(bot, match, dt) {
    if (match.status !== 'playing') return;
    if ((match.countdownTimer || 0) > 0.4) return;
    const player = M.getPlayer(match, bot.playerId);
    if (!player) return;

    if (player.ko) {
      // Friendly Supporter bot cheers occasionally!
      if (player.isSupporter && player.supporterCooldown <= 0 && match.rng() < dt * 0.14) {
        const st = C.SUPPORTER_STICKERS[Math.floor(match.rng() * C.SUPPORTER_STICKERS.length)];
        M.sendSupporterSticker(match, player.id, st.id);
      }
      return;
    }

    const tuning = BOT_TUNING[bot.difficulty] || BOT_TUNING.family;
    bot.powerTimer -= dt;
    if (bot.powerTimer <= 0) {
      bot.powerTimer = tuning.powerInterval;
      tryBotPowers(bot, match, player);
    }

    if (bot.pauseTimer > 0) {
      bot.pauseTimer = Math.max(0, bot.pauseTimer - dt);
      return;
    }

    bot.actionTimer -= dt;
    if (bot.actionTimer > 0) return;
    bot.actionTimer = tuning.actionInterval;

    const act = player.board.active;
    if (!act) return;

    const sig = `${act.type}:${player.board.piecesPlaced || 0}:${player.board.linesClearedTotal}`;
    if (!bot.plan || bot.plannedPieceSig !== sig) {
      bot.plan = choosePlacement(player.board, bot.difficulty, match.rng);
      bot.plannedPieceSig = sig;
    }
    if (!bot.plan) {
      M.applyPlayerAction(match, player.id, 'hard');
      bot.pauseTimer = tuning.piecePause * (0.8 + match.rng() * 0.4);
      return;
    }

    if (act.rot !== bot.plan.rot) {
      const ok = M.applyPlayerAction(match, player.id, 'rotCW').ok;
      if (!ok) bot.plan.rot = act.rot;
      return;
    }

    const mirrored = player.board.mirrorFlipTimer > 0;
    if (act.x < bot.plan.x) {
      const ok = M.applyPlayerAction(match, player.id, mirrored ? 'left' : 'right').ok;
      if (!ok) bot.plan.x = act.x;
      return;
    }
    if (act.x > bot.plan.x) {
      const ok = M.applyPlayerAction(match, player.id, mirrored ? 'right' : 'left').ok;
      if (!ok) bot.plan.x = act.x;
      return;
    }

    // Aligned -> drop!
    if (match.rng() < tuning.hardDropChance) {
      M.applyPlayerAction(match, player.id, 'hard');
      bot.plan = null;
      bot.pauseTimer = tuning.piecePause * (0.8 + match.rng() * 0.4);
    } else {
      M.applyPlayerAction(match, player.id, 'soft');
    }
  }

  return {
    createBotController,
    stepBot,
  };
});
