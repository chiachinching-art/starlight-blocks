/* js/match.js — Multi-Player Match Orchestrator, Fair Family Rules, Powers & Spell Arcs */
(function (root, factory) {
  const C = typeof module === 'object' && module.exports
    ? require('./constants.js')
    : root.StarlightBlocksConstants;
  const B = typeof module === 'object' && module.exports
    ? require('./board.js')
    : root.StarlightBlocksBoard;
  const api = factory(C, B);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksMatch = api;
})(typeof window !== 'undefined' ? window : globalThis, function (C, B) {
  'use strict';

  function makeRng(seed) {
    let s = (Number(seed) || 123456) >>> 0;
    return function () {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function pick(list, rng) {
    if (!list || !list.length) return '';
    return list[Math.floor((rng ? rng() : Math.random()) * list.length)];
  }

  function buildInitialTrickSlots() {
    return [
      { trickId: 'giggle_twist', cooldown: 0, rotateTimer: C.TRICK_ROTATE_SEC, rotateSeq: 0 },
      { trickId: 'row_scrambler', cooldown: 0, rotateTimer: C.TRICK_ROTATE_SEC, rotateSeq: 0 },
    ];
  }

  function pickNextTrickForSlot(slots, slotIdx, rng) {
    const inUse = new Set();
    for (let i = 0; i < slots.length; i++) {
      if (i !== slotIdx && slots[i]) inUse.add(slots[i].trickId);
    }
    const currentId = slots[slotIdx] ? slots[slotIdx].trickId : null;
    const pool = C.TRICK_SLOT_POOLS[slotIdx] || Object.keys(C.TRICKS);
    const fresh = pool.filter((id) => !inUse.has(id) && id !== currentId);
    if (fresh.length) return pick(fresh, rng);
    const fallback = Object.keys(C.TRICKS).filter((id) => !inUse.has(id));
    return fallback.length ? pick(fallback, rng) : currentId || 'giggle_twist';
  }

  function sanitizeSkills(raw) {
    const list = Array.isArray(raw) ? raw.filter((id) => !!C.SKILLS[id]) : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (!out.includes(list[i])) out.push(list[i]);
      if (out.length === 2) break;
    }
    for (let i = 0; i < C.DEFAULT_SKILLS.length && out.length < 2; i++) {
      if (!out.includes(C.DEFAULT_SKILLS[i])) out.push(C.DEFAULT_SKILLS[i]);
    }
    return out;
  }

  function triggerCheer(player, text, opts) {
    const o = opts || {};
    player.petBubble = text || 'Yay!';
    player.petBubbleTimer = o.duration || 1.9;
    if (o.hop) player.petHopTimer = Math.max(player.petHopTimer, 0.55);
    if (o.attack) player.petAtkTimer = Math.max(player.petAtkTimer, 0.65);
  }

  function spawnSpellArc(match, fromId, toId, opts) {
    const o = opts || {};
    match.spellArcs.push({
      id: ++match.arcSeq,
      fromId,
      toId,
      icon: o.icon || '✨',
      colour: o.colour || '#ffd94a',
      label: o.label || '',
      isBoomerang: !!o.isBoomerang,
      timer: 0,
      duration: o.duration || 0.62,
      impactSpawned: false,
    });
  }

  function spawnFlyingCoins(match, playerId, count, rowAvg) {
    if (!count || count <= 0) return;
    const n = Math.min(6, count);
    for (let i = 0; i < n; i++) {
      match.flyingCoins.push({
        id: ++match.arcSeq,
        playerId,
        row: rowAvg != null ? rowAvg : 16,
        colOffset: (i - (n - 1) / 2) * 0.12,
        timer: -i * 0.06,
        duration: 0.56,
      });
    }
    if (match.flyingCoins.length > 24) match.flyingCoins.splice(0, match.flyingCoins.length - 24);
  }

  function markTargetHit(target) {
    if (!target) return;
    target.hitShakeTimer = Math.max(target.hitShakeTimer || 0, C.RIVAL_HIT_SHAKE_SEC);
    target.edgeFlashTimer = Math.max(target.edgeFlashTimer || 0, C.EDGE_FLASH_SEC);
  }

  function initPlayerForRound(player, mode, pureClassic, rng) {
    const diff = C.DIFFICULTIES[player.difficulty] || C.DIFFICULTIES.family;
    const hearts = mode === 'heart_rescue' ? diff.hearts : 0;
    player.board = B.createBoard({
      difficulty: player.difficulty,
      pureClassic,
      rng,
    });
    player.heartsStart = hearts;
    player.hearts = hearts;
    player.heartsLost = 0;
    player.ko = false;
    player.isSupporter = false;
    player.supporterCooldown = 0;
    player.coins = 0;
    // v1.1: Both pre-selected Skills start fully ready & glowing at 0:00 (15s cooldown after use)
    player.skillCooldowns = [0, 0];
    player.trickSlots = buildInitialTrickSlots();
    player.petHopTimer = 0;
    player.petAtkTimer = 0;
    player.petBubble = '';
    player.petBubbleTimer = 0;
    player.rescueFlashTimer = 0;
    player.shieldPopTimer = 0;
    player.hitShakeTimer = 0;
    player.edgeFlashTimer = 0;
    player.coinBounceTimer = 0;
    player.whiteFlag = false;
    player.targetMode = player.targetMode || 'leader';
    player.manualTargetId = null;
    player.lastAttackerId = null;
    player.hasStarCrown = false;
    player.botAttackCooldown = 0;
    player.petStickerCooldown = 0;
  }

  function createMatch(opts) {
    const o = opts || {};
    const seats = Array.isArray(o.seats) && o.seats.length >= 2
      ? o.seats.slice(0, 4)
      : [
          { id: 'p1', name: 'Star Player', petId: 'sparky', difficulty: 'family' },
          { id: 'bot1', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
        ];
    const pureClassic = !!o.pureClassic;
    const allPro = seats.every((s) => (s.difficulty || 'family') === 'pro');
    const mode = allPro ? 'knockout_bo3' : 'heart_rescue';
    const seed = o.seed != null ? Number(o.seed) : Math.floor(Math.random() * 1e9);
    const rng = makeRng(seed);

    const players = seats.map((s, idx) => {
      const petId = C.PETS[s.petId] ? s.petId : 'sparky';
      const difficulty = C.DIFFICULTIES[s.difficulty] ? s.difficulty : 'family';
      const p = {
        id: String(s.id || `p${idx + 1}`),
        name: String(s.name || `Player ${idx + 1}`).slice(0, 18),
        petId,
        difficulty,
        skills: sanitizeSkills(s.skills),
        isBot: !!s.isBot,
        isRemote: !!s.isRemote,
        crowns: 0,
        starPoints: 0,
      };
      initPlayerForRound(p, mode, pureClassic, makeRng(seed + (idx + 1) * 997));
      return p;
    });

    return {
      mode,
      pureClassic,
      seed,
      rng,
      status: 'playing', // 'playing' | 'round_over' | 'finished'
      countdownTimer: o.countdown ? C.COUNTDOWN_TOTAL_SEC : 0,
      roundNumber: 1,
      roundTransitionTimer: 0,
      timerRemaining: mode === 'heart_rescue' ? C.MIXED_MATCH_SECONDS : 0,
      sunsetFever: false,
      sunsetBannerTimer: 0,
      bountyHolderId: null,
      elapsedSec: 0,
      winnerId: null,
      lastRoundWinnerId: null,
      finishReason: '',
      players,
      spellArcs: [],
      impactBursts: [],
      flyingCoins: [],
      arcSeq: 0,
      eventSeq: 0,
      supporterToasts: [],
      eventLog: [],
    };
  }

  function getPlayer(match, playerId) {
    for (let i = 0; i < match.players.length; i++) {
      if (match.players[i].id === playerId) return match.players[i];
    }
    return null;
  }

  function getStandingPlayers(match) {
    return match.players.filter((p) => !p.ko);
  }

  function compareStandings(match, a, b) {
    if (match.mode === 'knockout_bo3') {
      if (b.crowns !== a.crowns) return b.crowns - a.crowns;
      if (Number(!b.ko) !== Number(!a.ko)) return Number(!b.ko) - Number(!a.ko);
      return (b.board.linesClearedTotal || 0) - (a.board.linesClearedTotal || 0);
    }
    // Mixed Heart Rescue fair ranking:
    // Standing > KO if single survivor; on timer expiry: Star Points -> fewest Hearts lost -> most lines cleared
    if (match.finishReason === 'last_standing' && a.ko !== b.ko) {
      return a.ko ? 1 : -1;
    }
    if (b.starPoints !== a.starPoints) return b.starPoints - a.starPoints;
    if (a.heartsLost !== b.heartsLost) return a.heartsLost - b.heartsLost;
    if ((b.board.linesClearedTotal || 0) !== (a.board.linesClearedTotal || 0)) {
      return (b.board.linesClearedTotal || 0) - (a.board.linesClearedTotal || 0);
    }
    return (b.board.score || 0) - (a.board.score || 0);
  }

  function getStandings(match) {
    return match.players.slice().sort((a, b) => compareStandings(match, a, b));
  }

  function setTargetMode(match, playerId, mode) {
    const p = getPlayer(match, playerId);
    if (!p || !C.TARGET_MODES.includes(mode)) return false;
    p.targetMode = mode;
    p.manualTargetId = null;
    return true;
  }

  function cycleTargetMode(match, playerId) {
    const p = getPlayer(match, playerId);
    if (!p) return 'leader';
    p.manualTargetId = null;
    const idx = C.TARGET_MODES.indexOf(p.targetMode || 'leader');
    p.targetMode = C.TARGET_MODES[(idx + 1) % C.TARGET_MODES.length];
    return p.targetMode;
  }

  function setManualTarget(match, playerId, targetId) {
    const p = getPlayer(match, playerId);
    if (!p) return null;
    if (!targetId || p.manualTargetId === targetId) {
      p.manualTargetId = null;
      return null;
    }
    const target = getPlayer(match, targetId);
    if (!target || target.id === p.id || target.ko) return p.manualTargetId;
    p.manualTargetId = target.id;
    return p.manualTargetId;
  }

  function resolveTargetId(match, attackerId) {
    const attacker = getPlayer(match, attackerId);
    const candidates = match.players.filter((p) => p.id !== attackerId && !p.ko);
    if (!candidates.length) return null;
    if (candidates.length === 1) return candidates[0].id;

    // 1. Manual tap-to-target lock takes priority while rival is standing
    if (attacker && attacker.manualTargetId) {
      const manual = candidates.find((c) => c.id === attacker.manualTargetId);
      if (manual) return manual.id;
      attacker.manualTargetId = null;
    }

    const mode = (attacker && attacker.targetMode) || 'leader';

    // 2. Revenge: auto-targets whoever just hit you
    if (mode === 'revenge' && attacker && attacker.lastAttackerId) {
      const rev = candidates.find((c) => c.id === attacker.lastAttackerId);
      if (rev) return rev.id;
    }

    // 3. Almost KO: rival closest to topping out (highest stack, tie-break fewest hearts)
    if (mode === 'almost_ko') {
      candidates.sort((a, b) => {
        const hA = B.getStackHeight(a.board);
        const hB = B.getStackHeight(b.board);
        if (hB !== hA) return hB - hA;
        if (match.mode === 'heart_rescue' && a.hearts !== b.hearts) return a.hearts - b.hearts;
        return (a.board.linesClearedTotal || 0) - (b.board.linesClearedTotal || 0);
      });
      return candidates[0].id;
    }

    // 4. Default Leader (prioritising Star Crown bounty holder on tied scores)
    candidates.sort((a, b) => {
      const scoreA = match.mode === 'knockout_bo3' ? a.crowns : a.starPoints;
      const scoreB = match.mode === 'knockout_bo3' ? b.crowns : b.starPoints;
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (!match.pureClassic && Number(!!b.hasStarCrown) !== Number(!!a.hasStarCrown)) {
        return Number(!!b.hasStarCrown) - Number(!!a.hasStarCrown);
      }
      const hA = B.getStackHeight(a.board);
      const hB = B.getStackHeight(b.board);
      if (hA !== hB) return hA - hB; // Lowest stack height = safest leader
      return (b.board.linesClearedTotal || 0) - (a.board.linesClearedTotal || 0);
    });
    return candidates[0].id;
  }

  function pushEvent(match, ev) {
    const stamped = Object.assign({ seq: ++match.eventSeq }, ev);
    match.eventLog.push(stamped);
    if (match.eventLog.length > 40) match.eventLog.shift();
  }

  function deliverGarbageAttack(match, attacker, targetId, rows, label, icon, colour, opts) {
    const o = opts || {};
    let amount = Math.max(0, Math.floor(rows || 0));
    if (!amount || !targetId) return { delivered: 0, blocked: false };
    const target = getPlayer(match, targetId);
    if (!target || target.ko) return { delivered: 0, blocked: false };

    // Option A Relaxed Family Ladder: 0 garbage sent to Kid players in Kid-vs-Kid play
    if (attacker.difficulty === 'kid' && target.difficulty === 'kid') {
      return { delivered: 0, blocked: false };
    }

    // Crown Bounty: +1 bonus row on outgoing attacks (non-Pure-Classic only)
    if (!match.pureClassic && attacker.hasStarCrown) {
      amount += 1;
    }

    // Option A Bot burst caps & breathing pauses
    if (attacker.isBot) {
      if (attacker.difficulty === 'pro') {
        amount = Math.min(amount, 3);
      } else if (attacker.difficulty === 'family') {
        if ((attacker.botAttackCooldown || 0) > 0) return { delivered: 0, blocked: false };
        amount = Math.min(amount, 2);
        attacker.botAttackCooldown = 5.5;
      } else if (attacker.difficulty === 'kid') {
        amount = Math.min(amount, 1);
      }
    }

    spawnSpellArc(match, attacker.id, target.id, {
      icon: icon || '✨',
      colour: colour || C.PETS[attacker.petId].accent,
      label: label || `+${amount}`,
      isBoomerang: !!o.isBoomerang,
    });
    const res = B.queueGarbage(target.board, amount, { fromId: attacker.id });
    if (res.blockedByShield) {
      target.shieldPopTimer = 0.85;
      triggerCheer(target, pick(C.CHEER_BUBBLES.blocked, match.rng), { hop: true });
      pushEvent(match, { type: 'shield_block', by: target.id, from: attacker.id });
      return { delivered: 0, blocked: true };
    }
    if (res.queued > 0) {
      target.lastAttackerId = attacker.id;
      markTargetHit(target);
    }
    pushEvent(match, { type: 'garbage', from: attacker.id, to: target.id, rows: res.queued });
    return { delivered: res.queued, blocked: false };
  }

  function awardCrownBounty(match, victim) {
    if (match.pureClassic || !victim || !victim.lastAttackerId) return;
    const att = getPlayer(match, victim.lastAttackerId);
    if (!att || att.ko || att.id === victim.id) return;
    for (let i = 0; i < match.players.length; i++) {
      match.players[i].hasStarCrown = false;
    }
    att.hasStarCrown = true;
    match.bountyHolderId = att.id;
    triggerCheer(att, '👑 Star Crown!', { hop: true, duration: 2.4 });
    pushEvent(match, { type: 'crown_bounty', playerId: att.id, victimId: victim.id });
  }

  function checkMatchEndAfterTopOut(match) {
    if (match.status !== 'playing') return;
    const standing = getStandingPlayers(match);
    if (standing.length > 1) return;

    if (match.mode === 'knockout_bo3') {
      const winner = standing[0] || getStandings(match)[0];
      if (winner) {
        winner.crowns++;
        match.lastRoundWinnerId = winner.id;
        triggerCheer(winner, 'Round crown!', { hop: true, duration: 2.6 });
        pushEvent(match, { type: 'round_win', winnerId: winner.id, crowns: winner.crowns });
        if (winner.crowns >= C.KO_WINS_NEEDED) {
          match.status = 'finished';
          match.winnerId = winner.id;
          match.finishReason = 'knockout_bo3';
          pushEvent(match, { type: 'match_end', winnerId: winner.id, reason: 'knockout_bo3' });
        } else {
          match.status = 'round_over';
          match.roundTransitionTimer = 3.5;
        }
      }
      return;
    }

    // Mixed Heart Rescue: <= 1 standing finishes the match immediately
    match.finishReason = 'last_standing';
    const ranked = getStandings(match);
    match.status = 'finished';
    match.winnerId = standing[0] ? standing[0].id : (ranked[0] ? ranked[0].id : null);
    pushEvent(match, { type: 'match_end', winnerId: match.winnerId, reason: 'last_standing' });
  }

  function handlePlayerTopOut(match, playerId) {
    if (match.status !== 'playing') return { rescued: false, ko: false };
    const p = getPlayer(match, playerId);
    if (!p || p.ko) return { rescued: false, ko: false };

    if (match.mode === 'heart_rescue' && p.hearts > 0) {
      p.hearts--;
      p.heartsLost++;
      p.rescueFlashTimer = 1.1;
      B.applyRescueClear(p.board);
      triggerCheer(p, 'Fresh start!', { hop: true, duration: 2.3 });
      for (let i = 0; i < match.players.length; i++) {
        const other = match.players[i];
        if (other.id !== p.id && !other.ko) {
          other.starPoints++;
        }
      }
      awardCrownBounty(match, p);
      pushEvent(match, { type: 'rescue', playerId: p.id, heartsLeft: p.hearts });
      return { rescued: true, ko: false };
    }

    // Knockout!
    p.ko = true;
    p.whiteFlag = true;
    if (p.hasStarCrown) {
      p.hasStarCrown = false;
      if (match.bountyHolderId === p.id) match.bountyHolderId = null;
    }
    if (match.mode === 'heart_rescue') {
      p.isSupporter = true;
      for (let i = 0; i < match.players.length; i++) {
        const other = match.players[i];
        if (other.id !== p.id && !other.ko) {
          other.starPoints++;
        }
      }
    }
    awardCrownBounty(match, p);
    triggerCheer(p, 'KO!', { duration: 3.0 });
    pushEvent(match, { type: 'ko', playerId: p.id });
    checkMatchEndAfterTopOut(match);
    return { rescued: false, ko: true };
  }

  function processLockResult(match, player, res) {
    if (!res || !res.locked) return res;
    pushEvent(match, { type: 'lock', playerId: player.id, linesCleared: res.linesCleared || 0 });

    // Sunset Fever doubles line-clear coins (Pure Classic hides coins & double coins)
    let totalCoins = 0;
    if (!match.pureClassic) {
      const lineCoins = (res.lineCoins || 0) * (match.sunsetFever ? 2 : 1);
      const pieceCoins = res.pieceCoins || 0;
      totalCoins = lineCoins + pieceCoins;
      if (totalCoins > 0) {
        player.coins += totalCoins;
        player.coinBounceTimer = 0.35;
        const avgRow = Array.isArray(res.clearedRows) && res.clearedRows.length
          ? res.clearedRows.reduce((a, b) => a + b, 0) / res.clearedRows.length
          : Math.max(2, (player.board.lastLockY || 18) - C.BUFFER_ROWS);
        spawnFlyingCoins(match, player.id, totalCoins, avgRow);
      }
    }

    if (res.linesCleared > 0) {
      const pet = C.PETS[player.petId];
      if (res.countered) {
        triggerCheer(player, pick(C.CHEER_BUBBLES.counter, match.rng), { hop: true, attack: true });
      } else {
        const bucket = res.linesCleared >= 4 ? C.CHEER_BUBBLES.clear4
          : res.linesCleared === 3 ? C.CHEER_BUBBLES.clear3
          : res.linesCleared === 2 ? C.CHEER_BUBBLES.clear2
          : pet.cheers;
        triggerCheer(player, pick(bucket, match.rng), { hop: true, attack: res.attackSent > 0 });
      }
      pushEvent(match, {
        type: 'clear',
        playerId: player.id,
        lines: res.linesCleared,
        coins: totalCoins,
        countered: !!res.countered,
      });

      const targetId = (res.countered && res.counterTargetId && getPlayer(match, res.counterTargetId) && !getPlayer(match, res.counterTargetId).ko)
        ? res.counterTargetId
        : resolveTargetId(match, player.id);

      if (res.attackSent > 0) {
        deliverGarbageAttack(
          match,
          player,
          targetId,
          res.attackSent,
          res.countered ? '🪃 COUNTER!' : `+${res.attackSent}`,
          res.countered ? '🪃' : '✨',
          res.countered ? '#5cc9ff' : pet.accent,
          { isBoomerang: !!res.countered }
        );
      } else if (res.countered && targetId) {
        // Deflection boomerang visual arc even when all incoming rows were cancelled cleanly
        spawnSpellArc(match, player.id, targetId, {
          icon: '🪃',
          colour: '#5cc9ff',
          label: 'COUNTER!',
          isBoomerang: true,
        });
      }
    }
    if (res.toppedOut) {
      handlePlayerTopOut(match, player.id);
    }
    return res;
  }

  function applyPlayerAction(match, playerId, action) {
    if (match.status !== 'playing') return { ok: false };
    if ((match.countdownTimer || 0) > 0.4) return { ok: false };
    const p = getPlayer(match, playerId);
    if (!p || p.ko) return { ok: false };
    const mirrored = p.board.mirrorFlipTimer > 0;
    if (action === 'left') {
      const ok = B.movePiece(p.board, mirrored ? 1 : -1, 0);
      return { ok, action };
    }
    if (action === 'right') {
      const ok = B.movePiece(p.board, mirrored ? -1 : 1, 0);
      return { ok, action };
    }
    if (action === 'soft') {
      const ok = B.movePiece(p.board, 0, 1);
      if (ok) p.board.score += 1;
      return { ok, action };
    }
    if (action === 'rotCW') {
      const ok = B.rotatePiece(p.board, 1);
      return { ok, action };
    }
    if (action === 'rotCCW') {
      const ok = B.rotatePiece(p.board, -1);
      return { ok, action };
    }
    if (action === 'hold') {
      const ok = B.holdPiece(p.board);
      return { ok, action };
    }
    if (action === 'hard') {
      const res = B.hardDrop(p.board);
      processLockResult(match, p, res);
      return { ok: true, action, lockResult: res };
    }
    return { ok: false };
  }

  function useSkill(match, playerId, slotIdx) {
    if (match.pureClassic) return { ok: false, reason: 'pure_classic' };
    if (match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const p = getPlayer(match, playerId);
    if (!p || p.ko) return { ok: false, reason: 'unavailable' };
    if (slotIdx !== 0 && slotIdx !== 1) return { ok: false, reason: 'invalid_slot' };
    const skillId = p.skills[slotIdx];
    const sk = C.SKILLS[skillId];
    if (!sk) return { ok: false, reason: 'unknown_skill' };
    if (p.skillCooldowns[slotIdx] > 0) return { ok: false, reason: 'cooldown' };

    if (sk.target === 'rival') {
      const targetId = resolveTargetId(match, p.id);
      const target = getPlayer(match, targetId);
      if (!target) return { ok: false, reason: 'no_target' };

      p.skillCooldowns[slotIdx] = C.SKILL_COOLDOWN_SEC;
      const isKid = target.difficulty === 'kid';
      triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });

      if (skillId === 'meteor_bump') {
        const r = deliverGarbageAttack(match, p, target.id, 2, '☄️ Meteor!', sk.icon, sk.colour);
        pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: target.id });
        return { ok: true, skillId, targetId: target.id, effect: r };
      }

      spawnSpellArc(match, p.id, target.id, { icon: sk.icon, colour: sk.colour, label: sk.shortName });
      if (target.board.rescueImmunityTimer > 0) {
        triggerCheer(target, 'Rescue shield!', { hop: true });
        pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: target.id, blocked: 'rescue' });
        return { ok: true, skillId, targetId: target.id, effect: { blocked: 'rescue' } };
      }
      if (target.board.bubbleShield) {
        target.board.bubbleShield = false;
        target.shieldPopTimer = 0.85;
        triggerCheer(target, pick(C.CHEER_BUBBLES.blocked, match.rng), { hop: true });
        pushEvent(match, { type: 'shield_block', by: target.id, from: p.id, skillId });
        return { ok: true, skillId, targetId: target.id, effect: { blocked: true } };
      }

      if (skillId === 'frost_lock') {
        target.board.frostLockTimer = isKid ? 2.5 : 4.5;
        target.board.frostLockKid = isKid;
      } else if (skillId === 'slime_splat') {
        target.board.slimeSplatTimer = isKid ? 2.5 : 4.0;
        target.board.slimeSplatKid = isKid;
        target.board.slimeCorner = match.rng() < 0.5 ? 'left' : 'right';
      }
      target.lastAttackerId = p.id;
      markTargetHit(target);
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: target.id });
      return { ok: true, skillId, targetId: target.id, effect: { applied: true, isKid } };
    }

    p.skillCooldowns[slotIdx] = C.SKILL_COOLDOWN_SEC;

    if (skillId === 'star_sweep') {
      const res = B.applyStarSweep(p.board);
      triggerCheer(p, pick(C.CHEER_BUBBLES.selfSkill, match.rng), { hop: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, clearedRows: res.clearedRows });
      return { ok: true, skillId, effect: res };
    }
    if (skillId === 'bubble_shield') {
      p.board.bubbleShield = true;
      triggerCheer(p, 'Bubble Shield!', { hop: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId });
      return { ok: true, skillId, effect: { shield: true } };
    }
    if (skillId === 'golden_drop') {
      B.applyGoldenDrop(p.board);
      triggerCheer(p, 'Golden 1×1!', { hop: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId });
      return { ok: true, skillId, effect: { helperQueued: true } };
    }
    return { ok: false, reason: 'unknown_skill' };
  }

  function buyTrick(match, playerId, slotIdx) {
    if (match.pureClassic) return { ok: false, reason: 'pure_classic' };
    if (match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const p = getPlayer(match, playerId);
    if (!p || p.ko) return { ok: false, reason: 'unavailable' };
    const slot = p.trickSlots[slotIdx];
    if (!slot) return { ok: false, reason: 'invalid_slot' };
    if (slot.cooldown > 0) return { ok: false, reason: 'refreshing' };
    const trick = C.TRICKS[slot.trickId];
    if (!trick) return { ok: false, reason: 'unknown_trick' };
    if (p.coins < trick.cost) {
      return { ok: false, reason: 'insufficient_coins', needed: trick.cost - p.coins, cost: trick.cost };
    }

    const trickId = trick.id;
    let target = null;
    if (trickId !== 'magnet_fix') {
      const targetId = resolveTargetId(match, p.id);
      target = getPlayer(match, targetId);
      if (!target) return { ok: false, reason: 'no_target' };
    }

    p.coins -= trick.cost;
    slot.cooldown = C.TRICK_REFRESH_SEC;
    slot.rotateTimer = C.TRICK_ROTATE_SEC;
    slot.pendingNextId = pickNextTrickForSlot(p.trickSlots, slotIdx, match.rng);

    if (trickId === 'magnet_fix') {
      const res = B.applyMagnetFix(p.board);
      triggerCheer(p, 'Magnet tidy!', { hop: true });
      pushEvent(match, { type: 'trick', playerId: p.id, trickId, targetId: p.id, effect: res });
      return { ok: true, trickId, targetId: p.id, effect: res };
    }

    const isKid = target.difficulty === 'kid';
    triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
    spawnSpellArc(match, p.id, target.id, { icon: trick.icon, colour: trick.colour, label: trick.shortName });

    if (target.board.rescueImmunityTimer > 0) {
      triggerCheer(target, 'Rescue shield!', { hop: true });
      pushEvent(match, { type: 'trick', playerId: p.id, trickId, targetId: target.id, blocked: 'rescue' });
      return { ok: true, trickId, targetId: target.id, effect: { blocked: 'rescue' } };
    }
    if (target.board.bubbleShield) {
      target.board.bubbleShield = false;
      target.shieldPopTimer = 0.85;
      triggerCheer(target, pick(C.CHEER_BUBBLES.blocked, match.rng), { hop: true });
      pushEvent(match, { type: 'shield_block', by: target.id, from: p.id, trickId });
      return { ok: true, trickId, targetId: target.id, effect: { blocked: true } };
    }

    let effect = {};
    if (trickId === 'giggle_twist') {
      effect = B.applyGiggleTwist(target.board, isKid);
    } else if (trickId === 'mystery_ribbon') {
      target.board.mysteryRibbonRemaining = isKid ? 1 : 2;
      target.board.mysteryRibbonKid = isKid;
      effect = { wrapped: target.board.mysteryRibbonRemaining, clue: isKid };
    } else if (trickId === 'row_scrambler') {
      effect = B.applyRowScrambler(target.board, isKid);
    } else if (trickId === 'mirror_flip') {
      if (isKid) {
        target.board.rainbowWaveTimer = 4.0;
        effect = { rainbowWave: true };
      } else {
        target.board.mirrorFlipTimer = 5.0;
        effect = { mirrored: true };
      }
    }

    target.lastAttackerId = p.id;
    markTargetHit(target);
    pushEvent(match, { type: 'trick', playerId: p.id, trickId, targetId: target.id, isKid });
    return { ok: true, trickId, targetId: target.id, effect };
  }

  function applyIncomingPower(match, payload) {
    if (!match || !payload || match.status !== 'playing') return { ok: false };
    const from = getPlayer(match, payload.fromId);
    const target = getPlayer(match, payload.targetId);
    if (!target || target.ko) return { ok: false };
    const isKid = target.difficulty === 'kid';

    if (payload.kind === 'garbage') {
      if (!from) return { ok: false };
      return Object.assign({ ok: true }, deliverGarbageAttack(match, from, target.id, payload.rows || 0, `+${payload.rows}`, '✨'));
    }
    if (payload.kind === 'skill') {
      const sk = C.SKILLS[payload.skillId];
      if (!sk || !from) return { ok: false };
      if (payload.skillId === 'meteor_bump') {
        return Object.assign({ ok: true }, deliverGarbageAttack(match, from, target.id, 2, '☄️ Meteor!', sk.icon, sk.colour));
      }
      spawnSpellArc(match, from.id, target.id, { icon: sk.icon, colour: sk.colour, label: sk.shortName });
      if (target.board.rescueImmunityTimer > 0) return { ok: true, blocked: 'rescue' };
      if (target.board.bubbleShield) {
        target.board.bubbleShield = false;
        target.shieldPopTimer = 0.85;
        triggerCheer(target, pick(C.CHEER_BUBBLES.blocked, match.rng), { hop: true });
        pushEvent(match, { type: 'shield_block', by: target.id, from: from.id, skillId: payload.skillId });
        return { ok: true, blocked: true };
      }
      if (payload.skillId === 'frost_lock') {
        target.board.frostLockTimer = isKid ? 2.5 : 4.5;
        target.board.frostLockKid = isKid;
      } else if (payload.skillId === 'slime_splat') {
        target.board.slimeSplatTimer = isKid ? 2.5 : 4.0;
        target.board.slimeSplatKid = isKid;
        target.board.slimeCorner = match.rng() < 0.5 ? 'left' : 'right';
      }
      markTargetHit(target);
      return { ok: true };
    }
    if (payload.kind === 'trick') {
      const tr = C.TRICKS[payload.trickId];
      if (!tr || !from) return { ok: false };
      spawnSpellArc(match, from.id, target.id, { icon: tr.icon, colour: tr.colour, label: tr.shortName });
      if (target.board.rescueImmunityTimer > 0) return { ok: true, blocked: 'rescue' };
      if (target.board.bubbleShield) {
        target.board.bubbleShield = false;
        target.shieldPopTimer = 0.85;
        triggerCheer(target, pick(C.CHEER_BUBBLES.blocked, match.rng), { hop: true });
        pushEvent(match, { type: 'shield_block', by: target.id, from: from.id, trickId: payload.trickId });
        return { ok: true, blocked: true };
      }
      if (payload.trickId === 'giggle_twist') B.applyGiggleTwist(target.board, isKid);
      else if (payload.trickId === 'mystery_ribbon') {
        target.board.mysteryRibbonRemaining = isKid ? 1 : 2;
        target.board.mysteryRibbonKid = isKid;
      } else if (payload.trickId === 'row_scrambler') B.applyRowScrambler(target.board, isKid);
      else if (payload.trickId === 'mirror_flip') {
        if (isKid) target.board.rainbowWaveTimer = 4.0;
        else target.board.mirrorFlipTimer = 5.0;
      }
      markTargetHit(target);
      return { ok: true };
    }
    return { ok: false };
  }

  function sendSupporterSticker(match, playerId, stickerId) {
    const p = getPlayer(match, playerId);
    if (!p || !p.isSupporter) return { ok: false, reason: 'not_supporter' };
    if (p.supporterCooldown > 0) return { ok: false, reason: 'cooldown' };
    const st = C.SUPPORTER_STICKERS.find((s) => s.id === stickerId) || C.SUPPORTER_STICKERS[0];
    p.supporterCooldown = C.SUPPORTER_COOLDOWN_SEC;
    const toast = {
      id: ++match.arcSeq,
      fromName: p.name,
      petId: p.petId,
      icon: st.icon,
      text: st.text,
      timer: 2.2,
    };
    match.supporterToasts.push(toast);
    if (match.supporterToasts.length > 4) match.supporterToasts.shift();
    pushEvent(match, { type: 'supporter_sticker', playerId: p.id, sticker: st });
    return { ok: true, sticker: st };
  }

  function sendPetSticker(match, playerId, stickerId) {
    const p = getPlayer(match, playerId);
    if (!p) return { ok: false, reason: 'unknown_player' };
    if ((p.petStickerCooldown || 0) > 0) return { ok: false, reason: 'cooldown' };
    const st = C.PET_STICKERS.find((s) => s.id === stickerId) || C.PET_STICKERS[0];
    p.petStickerCooldown = 1.2;
    triggerCheer(p, `${st.icon} ${st.text}`, { hop: true, duration: 2.2 });
    const toast = {
      id: ++match.arcSeq,
      fromName: p.name,
      petId: p.petId,
      icon: st.icon,
      text: st.text,
      timer: 2.2,
    };
    match.supporterToasts.push(toast);
    if (match.supporterToasts.length > 4) match.supporterToasts.shift();
    pushEvent(match, { type: 'pet_sticker', playerId: p.id, sticker: st });
    return { ok: true, sticker: st };
  }

  function startNextBo3Round(match) {
    match.roundNumber++;
    match.status = 'playing';
    match.roundTransitionTimer = 0;
    match.spellArcs = [];
    match.impactBursts = [];
    match.flyingCoins = [];
    for (let i = 0; i < match.players.length; i++) {
      const p = match.players[i];
      initPlayerForRound(
        p,
        match.mode,
        match.pureClassic,
        makeRng(match.seed + match.roundNumber * 4099 + i * 997)
      );
    }
    pushEvent(match, { type: 'round_start', roundNumber: match.roundNumber });
  }

  function resetForRematch(match, opts) {
    const o = opts || {};
    match.seed = (match.seed + 7919) >>> 0;
    match.rng = makeRng(match.seed);
    match.status = 'playing';
    match.countdownTimer = o.countdown ? C.COUNTDOWN_TOTAL_SEC : 0;
    match.roundNumber = 1;
    match.roundTransitionTimer = 0;
    match.timerRemaining = match.mode === 'heart_rescue' ? C.MIXED_MATCH_SECONDS : 0;
    match.sunsetFever = false;
    match.sunsetBannerTimer = 0;
    match.bountyHolderId = null;
    match.elapsedSec = 0;
    match.winnerId = null;
    match.lastRoundWinnerId = null;
    match.finishReason = '';
    match.spellArcs = [];
    match.impactBursts = [];
    match.flyingCoins = [];
    match.supporterToasts = [];
    for (let i = 0; i < match.players.length; i++) {
      const p = match.players[i];
      p.crowns = 0;
      p.starPoints = 0;
      initPlayerForRound(p, match.mode, match.pureClassic, makeRng(match.seed + (i + 1) * 997));
    }
    pushEvent(match, { type: 'rematch' });
  }

  function stepMatch(match, dt, softDropMap) {
    const safeDt = Math.max(0, Math.min(0.1, dt || 0));

    // Advance flying spell arcs, impact bursts, flying coins & supporter toasts
    for (let i = match.spellArcs.length - 1; i >= 0; i--) {
      const arc = match.spellArcs[i];
      arc.timer += safeDt;
      if (arc.timer >= arc.duration) {
        if (!arc.impactSpawned) {
          arc.impactSpawned = true;
          match.impactBursts.push({
            id: ++match.arcSeq,
            targetId: arc.toId,
            colour: arc.colour || '#ffd94a',
            icon: arc.icon || '✨',
            timer: 0,
            duration: 0.44,
          });
        }
        match.spellArcs.splice(i, 1);
      }
    }
    for (let i = match.impactBursts.length - 1; i >= 0; i--) {
      match.impactBursts[i].timer += safeDt;
      if (match.impactBursts[i].timer >= match.impactBursts[i].duration) {
        match.impactBursts.splice(i, 1);
      }
    }
    for (let i = match.flyingCoins.length - 1; i >= 0; i--) {
      match.flyingCoins[i].timer += safeDt;
      if (match.flyingCoins[i].timer >= match.flyingCoins[i].duration) {
        match.flyingCoins.splice(i, 1);
      }
    }
    for (let i = match.supporterToasts.length - 1; i >= 0; i--) {
      match.supporterToasts[i].timer -= safeDt;
      if (match.supporterToasts[i].timer <= 0) match.supporterToasts.splice(i, 1);
    }

    if (match.status === 'round_over') {
      match.roundTransitionTimer -= safeDt;
      if (match.roundTransitionTimer <= 0) {
        startNextBo3Round(match);
      }
      return;
    }
    if (match.status !== 'playing') return;

    if ((match.countdownTimer || 0) > 0) {
      match.countdownTimer = Math.max(0, match.countdownTimer - safeDt);
      if (match.countdownTimer > 0.4) return;
    }

    if (match.sunsetBannerTimer > 0) {
      match.sunsetBannerTimer = Math.max(0, match.sunsetBannerTimer - safeDt);
    }

    match.elapsedSec += safeDt;

    for (let i = 0; i < match.players.length; i++) {
      const p = match.players[i];
      if (p.petHopTimer > 0) p.petHopTimer = Math.max(0, p.petHopTimer - safeDt);
      if (p.petAtkTimer > 0) p.petAtkTimer = Math.max(0, p.petAtkTimer - safeDt);
      if (p.petBubbleTimer > 0) {
        p.petBubbleTimer = Math.max(0, p.petBubbleTimer - safeDt);
        if (p.petBubbleTimer === 0) p.petBubble = '';
      }
      if (p.rescueFlashTimer > 0) p.rescueFlashTimer = Math.max(0, p.rescueFlashTimer - safeDt);
      if (p.shieldPopTimer > 0) p.shieldPopTimer = Math.max(0, p.shieldPopTimer - safeDt);
      if (p.hitShakeTimer > 0) p.hitShakeTimer = Math.max(0, p.hitShakeTimer - safeDt);
      if (p.edgeFlashTimer > 0) p.edgeFlashTimer = Math.max(0, p.edgeFlashTimer - safeDt);
      if (p.coinBounceTimer > 0) p.coinBounceTimer = Math.max(0, p.coinBounceTimer - safeDt);
      if (p.supporterCooldown > 0) p.supporterCooldown = Math.max(0, p.supporterCooldown - safeDt);
      if (p.petStickerCooldown > 0) p.petStickerCooldown = Math.max(0, p.petStickerCooldown - safeDt);
      if (p.botAttackCooldown > 0) p.botAttackCooldown = Math.max(0, p.botAttackCooldown - safeDt);

      // Tick 15-second Skill cooldowns
      for (let k = 0; k < 2; k++) {
        if (p.skillCooldowns[k] > 0) {
          p.skillCooldowns[k] = Math.max(0, p.skillCooldowns[k] - safeDt);
        }
      }

      // Tick 2-slot Rotating Trick Shop (post-purchase refresh & ~15s auto-rotation)
      for (let s = 0; s < p.trickSlots.length; s++) {
        const slot = p.trickSlots[s];
        if (slot.cooldown > 0) {
          slot.cooldown = Math.max(0, slot.cooldown - safeDt);
          if (slot.cooldown === 0 && slot.pendingNextId) {
            slot.trickId = slot.pendingNextId;
            slot.pendingNextId = null;
            slot.rotateTimer = C.TRICK_ROTATE_SEC;
            slot.rotateSeq = (slot.rotateSeq || 0) + 1;
          }
        } else if (!match.pureClassic) {
          slot.rotateTimer = (slot.rotateTimer != null ? slot.rotateTimer : C.TRICK_ROTATE_SEC) - safeDt;
          if (slot.rotateTimer <= 0) {
            slot.trickId = pickNextTrickForSlot(p.trickSlots, s, match.rng);
            slot.rotateTimer = C.TRICK_ROTATE_SEC;
            slot.rotateSeq = (slot.rotateSeq || 0) + 1;
          }
        }
      }

      if (p.ko || p.isRemote) continue;
      const soft = !!(softDropMap && softDropMap[p.id]);
      const res = B.stepBoard(p.board, safeDt, soft);
      if (res && res.locked) {
        processLockResult(match, p, res);
      }
      if (match.status !== 'playing') break;
    }

    if (match.status === 'playing' && match.mode === 'heart_rescue') {
      match.timerRemaining = Math.max(0, match.timerRemaining - safeDt);
      if (!match.sunsetFever && match.timerRemaining <= C.SUNSET_FEVER_SEC && match.timerRemaining > 0) {
        match.sunsetFever = true;
        match.sunsetBannerTimer = 4.0;
        for (let i = 0; i < match.players.length; i++) {
          match.players[i].board.sunsetSpeedMult = 0.86;
        }
        pushEvent(match, { type: 'sunset_fever' });
      }
      if (match.timerRemaining <= 0) {
        match.finishReason = 'timer';
        const ranked = getStandings(match);
        match.status = 'finished';
        match.winnerId = ranked[0] ? ranked[0].id : null;
        pushEvent(match, { type: 'match_end', winnerId: match.winnerId, reason: 'timer' });
      }
    }
  }

  return {
    createMatch,
    getPlayer,
    getStandingPlayers,
    getStandings,
    setTargetMode,
    cycleTargetMode,
    setManualTarget,
    resolveTargetId,
    handlePlayerTopOut,
    applyPlayerAction,
    useSkill,
    buyTrick,
    applyIncomingPower,
    sendSupporterSticker,
    sendPetSticker,
    stepMatch,
    resetForRematch,
    spawnSpellArc,
    triggerCheer,
  };
});
