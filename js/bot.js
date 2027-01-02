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

  // Curated personality-matched 2-skill pairs covering all 10 Skills across Kid / Family / Pro bots
  const BOT_SKILL_POOLS = {
    kid: [
      ['bubble_shield', 'golden_drop'],
      ['magic_paintbrush', 'star_sweep'],
      ['golden_drop', 'rainbow_beam'],
      ['bubble_shield', 'spark_bomb'],
      ['magic_paintbrush', 'golden_drop'],
    ],
    family: [
      ['spark_bomb', 'slime_splat'],
      ['magic_paintbrush', 'frost_lock'],
      ['rainbow_beam', 'dragon_blast'],
      ['bubble_shield', 'thunder_zap'],
      ['star_sweep', 'slime_splat'],
      ['golden_drop', 'frost_lock'],
    ],
    pro: [
      ['spark_bomb', 'thunder_zap'],
      ['star_sweep', 'dragon_blast'],
      ['rainbow_beam', 'frost_lock'],
      ['magic_paintbrush', 'slime_splat'],
      ['bubble_shield', 'dragon_blast'],
      ['spark_bomb', 'frost_lock'],
    ],
  };

  function pickBotSkills(difficulty, seatIndex, rng) {
    const pool = BOT_SKILL_POOLS[difficulty] || BOT_SKILL_POOLS.family;
    const r = typeof rng === 'function' ? rng() : Math.random();
    const baseIdx = Math.abs(Math.floor((seatIndex || 0) + Math.floor(r * pool.length))) % pool.length;
    const pair = pool[baseIdx];
    const valid = pair.filter((id) => C.SKILLS && C.SKILLS[id]);
    if (valid.length === 2 && valid[0] !== valid[1]) return valid.slice();
    return C.DEFAULT_SKILLS.slice();
  }

  function countBottomTrappedHoles(board, rowCount) {
    let holes = 0;
    const startY = Math.max(C.BUFFER_ROWS, C.TOTAL_ROWS - (rowCount || 4));
    for (let x = 0; x < C.COLS; x++) {
      let hasAbove = false;
      for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) {
        if (board.grid[y][x] !== 0) {
          hasAbove = true;
        } else if (hasAbove && y >= startY) {
          holes++;
        }
      }
    }
    return holes;
  }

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
    // Aimable Spark Bomb: score each landing column by cross-blast impact (landing row + 3 blocks down) + height relief
    if (type === 'BOMB') {
      const bombCandidates = [];
      for (let x = 0; x < C.COLS; x++) {
        const piece = { type, rot: 0, x, y: board.active.y };
        if (!B.canPlace(board, piece)) continue;
        while (B.canPlace(board, { type, rot: 0, x, y: piece.y + 1 })) {
          piece.y++;
        }
        const ly = piece.y;
        let rowBlocks = 0;
        for (let cx = 0; cx < C.COLS; cx++) {
          if (board.grid[ly] && board.grid[ly][cx] !== 0) rowBlocks++;
        }
        let colDownBlocks = 0;
        let slimeBonus = 0;
        for (let dy = 1; dy <= 3; dy++) {
          const ny = ly + dy;
          if (ny < C.TOTAL_ROWS && board.grid[ny][x] !== 0) {
            colDownBlocks++;
            if (board.slimeGrid && board.slimeGrid[ny] && board.slimeGrid[ny][x]) slimeBonus += 1.5;
          }
        }
        const colHeight = Math.max(0, C.TOTAL_ROWS - 1 - ly);
        const score = colHeight * 2.8 + colDownBlocks * 3.5 + rowBlocks * 1.4 + slimeBonus;
        bombCandidates.push({ rot: 0, x, score });
      }
      if (!bombCandidates.length) return null;
      bombCandidates.sort((a, b) => b.score - a.score);
      const tuning = BOT_TUNING[difficulty] || BOT_TUNING.family;
      if (bombCandidates.length > 2 && rng() < tuning.mistakeRate * 0.5) {
        return bombCandidates[1];
      }
      return bombCandidates[0];
    }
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
    // Friendly Co-op / 2v2 Bot Rescue: answer a teammate's Call for Help (SOS) or save a struggling stack >= 13!
    if ((match.mode === 'coop_boss' || player.teamId) && (player.rescueSkillCooldown || 0) <= 0 && M.rescueTeammate) {
      let rescueTarget = null;
      for (let i = 0; i < match.players.length; i++) {
        const tm = match.players[i];
        if (tm.id === player.id || tm.ko) continue;
        const sameTeam = match.mode === 'coop_boss' || (player.teamId && tm.teamId === player.teamId);
        if (!sameTeam) continue;
        const needsHelp = (tm.sosTimer || 0) > 0 || B.getStackHeight(tm.board) >= 13;
        if (needsHelp) {
          if (!rescueTarget) {
            rescueTarget = tm;
          } else if ((tm.sosTimer || 0) > 0 && !(rescueTarget.sosTimer > 0)) {
            rescueTarget = tm;
          } else if (!tm.isBot && rescueTarget.isBot) {
            rescueTarget = tm;
          }
        }
      }
      if (rescueTarget) {
        const r = M.rescueTeammate(match, player.id, rescueTarget.id);
        if (r && r.ok) return;
      }
    }
    const stackH = B.getStackHeight(player.board);
    // Unleash Pet Ultimate when 100% charged!
    if ((player.petUltMeter || 0) >= (C.PET_ULT_MAX || 100) && M.usePetUltimate) {
      const ur = M.usePetUltimate(match, player.id);
      if (ur && ur.ok) return;
    }
    // Struggling Co-op / 2v2 Bot calls for help when stack climbs dangerously high (>= 15)
    if ((match.mode === 'coop_boss' || player.teamId) && stackH >= 15 && (player.sosCooldown || 0) <= 0 && M.callForHelp) {
      M.callForHelp(match, player.id);
    }
    // Check ready (0s cooldown) skills first with smart tactical triggers
    for (let i = 0; i < 2; i++) {
      const sk = C.SKILLS[player.skills[i]];
      if (!sk || sk.passive || player.skillCooldowns[i] > 0) continue;
      if (sk.id === 'star_sweep' && stackH < 6) continue;
      if (sk.id === 'rainbow_beam' && stackH < 5) continue;
      if (sk.id === 'spark_bomb' && stackH < 4) continue;
      if (sk.id === 'magic_paintbrush' && countBottomTrappedHoles(player.board, 4) < 1) continue;
      M.useSkill(match, player.id, i);
      return;
    }
    // Check affordable tricks (respecting Lucky Mystery Tricks -2 coin discount!)
    for (let s = 0; s < player.trickSlots.length; s++) {
      const slot = player.trickSlots[s];
      if (!slot || slot.cooldown > 0) continue;
      const trick = C.TRICKS[slot.trickId];
      if (!trick) continue;
      const cost = M.getTrickCost ? M.getTrickCost(match, trick.id) : trick.cost;
      if (player.coins < cost) continue;
      if (trick.id === 'magnet_fix' && stackH < 4) continue;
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
    pickBotSkills,
    stepBot,
  };
});
