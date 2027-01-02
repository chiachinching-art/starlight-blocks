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
    const list = Array.isArray(raw)
      ? raw.map((id) => (id === 'meteor_bump' ? 'dragon_blast' : id)).filter((id) => !!C.SKILLS[id])
      : [];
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
      kind: o.kind || 'spell',
      isBoomerang: !!o.isBoomerang,
      isSkillOrb: !!o.isSkillOrb,
      blockColour: o.blockColour || null,
      rot: o.rot || 0,
      vrot: o.vrot || 0,
      spread: o.spread || 0,
      timer: -(o.castLead || o.leadDelay || 0),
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
    // v2.8: All Skills start ready at 0:00 (20s/28s/35s cooldown after use);
    // Passive Bubble Shield starts auto-armed at 0:00!
    player.skillCooldowns = [0, 0];
    if (!pureClassic && Array.isArray(player.skills) && player.skills.includes('bubble_shield')) {
      player.board.bubbleShield = true;
      player.board.bubbleExpandTimer = 0.45;
      player.board.bubbleExpandMax = 0.45;
    }
    player.trickSlots = buildInitialTrickSlots();
    player.petHopTimer = 0;
    player.petAtkTimer = 0;
    player.petCastTimer = 0;
    player.petDanceTimer = 0;
    player.petRecoilTimer = 0;
    player.petVictoryTimer = 0;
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
    player.bossDamage = 0;
    player.rescuesUsed = 0;
    player.helperTossCooldown = 0;
    player.sosTimer = 0;
    player.sosCooldown = 0;
    player.rescueSkillCooldown = 0;
    player.petUltMeter = 0;
    player.cheerSparkCount = 0;
    player.cheerTargetId = null;
    player.supporterSparkCooldown = 0;
    player.lastClearAtSec = -99;
    player.stats = {
      maxCombo: 0,
      tricksBought: 0,
      shieldsBlocked: 0,
      starlightClears: 0,
      allClears: 0,
      backToBacks: 0,
      rescuesUsed: 0,
    };
  }

  function createBossState(seatsOrCount, arenaId) {
    const cfg = (C.getBossForArena ? C.getBossForArena(arenaId) : null) || C.BOSS_CONFIG.slime_king;
    const isList = Array.isArray(seatsOrCount);
    const count = isList ? Math.max(2, seatsOrCount.length) : Math.max(2, seatsOrCount || 2);
    const weights = { kid: 0.72, family: 1.0, pro: 1.28 };
    let avgWeight = 1.0;
    if (isList && seatsOrCount.length > 0) {
      let sum = 0;
      for (let i = 0; i < seatsOrCount.length; i++) {
        const d = (seatsOrCount[i] && seatsOrCount[i].difficulty) || 'family';
        sum += weights[d] != null ? weights[d] : 1.0;
      }
      avgWeight = sum / seatsOrCount.length;
    }
    const rawHp = cfg.baseHp + count * cfg.hpPerPlayer;
    const maxHp = Math.max(50, Math.round(rawHp * avgWeight));
    const baseInterval = avgWeight <= 1.0
      ? 12.0 + ((1.0 - avgWeight) / 0.28) * 2.5
      : 12.0 - ((avgWeight - 1.0) / 0.28) * 1.8;
    const attackIntervalSec = Math.max(9.5, Math.min(15.0, Number(baseInterval.toFixed(1))));
    return {
      id: 'boss',
      bossId: cfg.id || 'slime_king',
      badge: cfg.badge || '👑',
      accent: cfg.accent || '#4de6c8',
      name: cfg.name,
      maxHp,
      hp: maxHp,
      phase: 1,
      hitTimer: 0,
      hitSeq: 0,
      impactFlashTimer: 0,
      attackPoseTimer: 0,
      castShowcaseTimer: 0,
      pendingCastMove: null,
      baseAttackIntervalSec: attackIntervalSec,
      attackIntervalSec,
      attackTimer: attackIntervalSec,
      attackMaxTimer: attackIntervalSec,
      telegraphTimer: 0,
      telegraphMaxTimer: cfg.telegraphSec,
      nextMoveIdx: 0,
      nextMove: cfg.moves[0],
      attackCounterNeed: Math.max(1, Math.min(3, Math.ceil(count * 0.75))),
      attackCounterProgress: 0,
      halfHpTriggered: false,
      enraged: false,
      bubbleText: '',
      bubbleTimer: 0,
      defeated: false,
      weakenedNextWave: false,
    };
  }

  function createMatch(opts) {
    const o = opts || {};
    const isSkillLab = o.gameMode === 'skill_lab' || o.mode === 'skill_lab';
    const seats = isSkillLab
      ? (Array.isArray(o.seats) && o.seats.length >= 1
          ? [o.seats[0]]
          : [{ id: 'p1', name: 'Star Player', petId: 'sparky', difficulty: 'family' }])
      : (Array.isArray(o.seats) && o.seats.length >= 2
          ? o.seats.slice(0, 4)
          : [
              { id: 'p1', name: 'Star Player', petId: 'sparky', difficulty: 'family' },
              { id: 'bot1', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
            ]);
    const isCoopBoss = !isSkillLab && (o.gameMode === 'coop_boss' || o.mode === 'coop_boss');
    const isTeams = !isSkillLab && !isCoopBoss && (o.gameMode === 'versus_teams' || o.mode === 'versus_teams');
    if (isTeams && seats.length < 4) {
      const petKeys = Object.keys(C.PETS);
      while (seats.length < 4) {
        const idx = seats.length;
        seats.push({
          id: `bot_fill_${idx}`,
          name: (C.BOT_NAMES && C.BOT_NAMES[(idx - 1) % C.BOT_NAMES.length]) || `Bot ${idx}`,
          petId: petKeys[idx % petKeys.length],
          difficulty: 'family',
          isBot: true,
        });
      }
    }
    const pureClassic = (isCoopBoss || isSkillLab) ? false : !!o.pureClassic;
    const allPro = seats.every((s) => (s.difficulty || 'family') === 'pro');
    const mode = isSkillLab ? 'skill_lab' : (isCoopBoss ? 'coop_boss' : (allPro ? 'knockout_bo3' : 'heart_rescue'));
    const arena = C.ARENAS && C.ARENAS[o.arena] ? o.arena : 'windmill_meadow';
    const partyEventsEnabled = !isSkillLab && !pureClassic && !!o.partyEventsEnabled;
    const skillCutIns = o.skillCutIns === 'fast' ? 'fast' : 'on';
    const seed = o.seed != null ? Number(o.seed) : Math.floor(Math.random() * 1e9);
    const rng = makeRng(seed);

    const players = seats.map((s, idx) => {
      const petId = C.PETS[s.petId] ? s.petId : 'sparky';
      const difficulty = C.DIFFICULTIES[s.difficulty] ? s.difficulty : 'family';
      const teamId = isTeams
        ? (s.teamId === 'moon' ? 'moon' : (s.teamId === 'sun' ? 'sun' : (idx < 2 ? 'sun' : 'moon')))
        : null;
      const p = {
        id: String(s.id || `p${idx + 1}`),
        name: String(s.name || `Player ${idx + 1}`).slice(0, 18),
        petId,
        difficulty,
        teamId,
        skills: sanitizeSkills(s.skills),
        isBot: isSkillLab ? false : !!s.isBot,
        isRemote: isSkillLab ? false : !!s.isRemote,
        crowns: 0,
        starPoints: 0,
      };
      initPlayerForRound(p, mode, pureClassic, makeRng(seed + (idx + 1) * 997));
      if (isSkillLab) {
        B.resetLabBoard(p.board, 5);
        p.board.devPauseFalling = true;
      }
      return p;
    });

    const hasKid = seats.some((s) => (s.difficulty || 'family') === 'kid');
    const teamHeartsMax = isCoopBoss ? Math.min(6, seats.length + 2 + (hasKid ? 1 : 0)) : 0;

    return {
      mode,
      gameMode: isSkillLab ? 'skill_lab' : (isCoopBoss ? 'coop_boss' : (isTeams ? 'versus_teams' : 'versus')),
      isSkillLab,
      isTeams,
      winningTeamId: null,
      teamComboCooldown: { sun: 0, moon: 0 },
      arena,
      pureClassic,
      partyEventsEnabled,
      partyEventNextTimer: C.PARTY_EVENT_INTERVAL_SEC,
      activePartyEvent: null,
      lastPartyEventId: null,
      skillCutIns,
      cutIns: [],
      boss: isCoopBoss ? createBossState(seats, arena) : null,
      bossVictory: false,
      teamHearts: teamHeartsMax,
      teamHeartsMax,
      starlightMeter: 0,
      starlightZoneTimer: 0,
      seed,
      rng,
      status: 'playing', // 'playing' | 'round_over' | 'finished'
      countdownTimer: isSkillLab ? 0 : (o.countdown ? C.COUNTDOWN_TOTAL_SEC : 0),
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
      bossDamagePopups: [],
      bossSplashParticles: [],
      victoryConfetti: [],
      arcSeq: 0,
      eventSeq: 0,
      supporterToasts: [],
      eventLog: [],
    };
  }

  function isPlayerFrozenByCutIn(match, playerId) {
    // v2.2: Compact side/bottom callouts keep the board 100% visible & playable with zero input freeze!
    return false;
  }

  function spawnSkillCutIn(match, caster, skillId, targetId) {
    if (!match || match.pureClassic) return null;
    const sk = C.SKILLS[skillId];
    if (!sk || !caster) return null;
    const dur = match.skillCutIns === 'fast' ? C.SKILL_CUTIN_FAST_SEC : C.SKILL_CUTIN_SEC;
    const isOffensive = sk.target === 'rival';
    const frozenIds = [caster.id];
    if (isOffensive && targetId && targetId !== 'boss' && targetId !== caster.id) {
      frozenIds.push(targetId);
    }
    const cutIn = {
      id: ++match.arcSeq,
      skillId,
      bannerText: sk.bannerText || `${sk.name.toUpperCase()}!`,
      icon: sk.icon,
      colour: sk.colour,
      fxAsset: sk.fxAsset || null,
      casterId: caster.id,
      casterName: caster.name,
      petId: caster.petId,
      targetId: targetId || caster.id,
      isOffensive,
      timer: 0,
      duration: dur,
      frozenIds,
    };
    match.cutIns.push(cutIn);
    if (match.cutIns.length > 3) match.cutIns.shift();
    return cutIn;
  }

  function getTrickCost(match, trickId) {
    const tr = C.TRICKS[trickId];
    if (!tr) return 99;
    const discount = (match && match.activePartyEvent && match.activePartyEvent.id === 'lucky_tricks') ? 2 : 0;
    return Math.max(1, tr.cost - discount);
  }

  function triggerPartyEvent(match, forcedEventId) {
    if (!match || match.isSkillLab || match.pureClassic) return null;
    const keys = Object.keys(C.PARTY_EVENTS);
    let pickedId = forcedEventId && C.PARTY_EVENTS[forcedEventId] ? forcedEventId : null;
    if (!pickedId) {
      const pool = keys.filter((k) => k !== match.lastPartyEventId);
      pickedId = pick(pool.length ? pool : keys, match.rng);
    }
    const def = C.PARTY_EVENTS[pickedId];
    if (!def) return null;
    const dur = def.durationSec || C.PARTY_EVENT_DURATION_SEC;
    match.lastPartyEventId = def.id;
    match.activePartyEvent = {
      id: def.id,
      icon: def.icon,
      title: def.title,
      desc: def.desc,
      timer: dur,
      maxTimer: dur,
    };
    if (def.id === 'helper_shower') {
      for (let i = 0; i < match.players.length; i++) {
        const p = match.players[i];
        if (!p.ko) {
          B.applyGoldenDrop(p.board);
          triggerCheer(p, '🟨 Helper Cube!', { hop: true, duration: 2.0 });
        }
      }
    } else if (def.id === 'bubble_blessing') {
      for (let i = 0; i < match.players.length; i++) {
        const p = match.players[i];
        if (!p.ko) {
          const alreadyArmed = !!p.board.bubbleShield;
          p.board.bubbleShield = true;
          if (!alreadyArmed) p.board.tempBubbleTimer = dur;
          p.board.bubbleExpandTimer = 0.45;
          p.board.bubbleExpandMax = 0.45;
          triggerCheer(p, '🫧 Bubble Blessing!', { hop: true, duration: 2.0 });
        }
      }
    } else if (def.id === 'spark_bonanza') {
      for (let i = 0; i < match.players.length; i++) {
        const p = match.players[i];
        if (!p.ko) {
          B.applySparkBomb(p.board);
          triggerCheer(p, '💣 Spark Bomb!', { hop: true, duration: 2.0 });
        }
      }
    } else if (def.id === 'rainbow_rush') {
      for (let i = 0; i < match.players.length; i++) {
        const p = match.players[i];
        if (!p.ko) {
          triggerCheer(p, '🌈 Rainbow Rush!', { hop: true, duration: 2.0 });
        }
      }
    }
    pushEvent(match, { type: 'party_event', eventId: def.id, title: def.title });
    return match.activePartyEvent;
  }

  function dealBossDamage(match, attacker, rawDmg, opts) {
    if (!match || match.mode !== 'coop_boss' || !match.boss || match.boss.defeated || match.status !== 'playing') {
      return { dealt: 0, defeated: false };
    }
    const o = opts || {};
    const mult = (match.starlightZoneTimer || 0) > 0 ? 2 : 1;
    const dealt = Math.max(1, Math.round(rawDmg * mult));
    match.boss.hp = Math.max(0, match.boss.hp - dealt);
    match.boss.hitTimer = 0.85;
    match.boss.hitSeq = (match.boss.hitSeq || 0) + 1;
    match.boss.impactFlashTimer = 0.36;
    const bossCfgForFx = C.BOSS_CONFIG[match.boss.bossId || 'slime_king'] || C.BOSS_CONFIG.slime_king;
    const bossAccent = (bossCfgForFx && bossCfgForFx.accent) || '#4de6c8';
    if (match.bossDamagePopups) {
      match.bossDamagePopups.push({
        id: ++match.arcSeq,
        text: `-${dealt}!`,
        colour: mult > 1 ? '#ffe45c' : (dealt >= 15 ? '#ff7086' : '#ffad47'),
        big: dealt >= 15 || mult > 1,
        dx: ((match.rng() - 0.5) * 44),
        timer: 0,
        duration: 1.05,
      });
      if (match.bossDamagePopups.length > 8) match.bossDamagePopups.shift();
    }
    if (match.bossSplashParticles) {
      const dropletCount = dealt >= 15 ? 14 : 10;
      for (let k = 0; k < dropletCount; k++) {
        const ang = (k / dropletCount) * Math.PI * 2 + match.rng() * 0.5;
        const spd = 56 + match.rng() * 88;
        match.bossSplashParticles.push({
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 32,
          r: 3.8 + match.rng() * 4.4,
          colour: k % 3 === 0 ? '#ffe45c' : (k % 2 === 0 ? '#ffffff' : bossAccent),
          isStar: k % 3 === 0,
          timer: 0,
          duration: 0.58 + match.rng() * 0.22,
        });
      }
      if (match.bossSplashParticles.length > 48) match.bossSplashParticles.splice(0, match.bossSplashParticles.length - 48);
    }
    if (attacker) {
      attacker.bossDamage = (attacker.bossDamage || 0) + dealt;
      const pet = C.PETS[attacker.petId] || C.PETS.sparky;
      spawnSpellArc(match, attacker.id, 'boss', {
        icon: o.icon || '💥',
        colour: o.colour || (mult > 1 ? '#ffd94a' : pet.accent),
        label: `-${dealt}`,
        kind: 'player_boss_strike',
        duration: 0.48,
      });
    }
    if (!match.boss.halfHpTriggered && match.boss.hp > 0 && match.boss.hp <= match.boss.maxHp * 0.5) {
      const bCfg = C.BOSS_CONFIG[match.boss.bossId || 'slime_king'] || C.BOSS_CONFIG.slime_king;
      match.boss.halfHpTriggered = true;
      match.boss.enraged = true;
      match.boss.phase = 2;
      match.boss.bubbleText = (bCfg && bCfg.phase2Bubble) || '👑 Phase 2! My Crown!';
      match.boss.bubbleTimer = 3.6;
      const fasterInt = Math.max(7.0, Number(((match.boss.baseAttackIntervalSec || bCfg.attackIntervalSec) * 0.85).toFixed(2)));
      match.boss.attackIntervalSec = fasterInt;
      match.boss.attackMaxTimer = fasterInt;
      if (match.boss.attackTimer > fasterInt) match.boss.attackTimer = fasterInt;
      if (bCfg && bCfg.phase2Move) {
        match.boss.nextMove = bCfg.phase2Move;
      }
      pushEvent(match, { type: 'boss_half_hp', phase: 2 });
    }
    pushEvent(match, { type: 'boss_hit', playerId: attacker ? attacker.id : null, damage: dealt, hpLeft: match.boss.hp });
    if (match.boss.hp <= 0) {
      match.boss.defeated = true;
      match.bossVictory = true;
      match.status = 'finished';
      match.finishReason = 'boss_defeated';
      const ranked = getStandings(match);
      match.winnerId = ranked[0] ? ranked[0].id : null;
      if (match.victoryConfetti) {
        const colours = ['#ffd94a', '#ff7597', '#4fd2ff', '#6ce077', '#c27dff', '#ff9d47'];
        for (let k = 0; k < 34; k++) {
          const ang = match.rng() * Math.PI * 2;
          const spd = 70 + match.rng() * 140;
          match.victoryConfetti.push({
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 65,
            rot: match.rng() * Math.PI * 2,
            vrot: (match.rng() - 0.5) * 10,
            isStar: k % 3 === 0,
            colour: colours[k % colours.length],
            size: 5 + match.rng() * 5,
            timer: 0,
            duration: 1.6 + match.rng() * 0.8,
          });
        }
      }
      for (let i = 0; i < match.players.length; i++) {
        if (!match.players[i].ko) {
          triggerCheer(match.players[i], 'We did it!', { hop: true, attack: true, duration: 3.2 });
        }
      }
      pushEvent(match, { type: 'match_end', reason: 'boss_defeated', bossVictory: true });
      return { dealt, defeated: true };
    }
    return { dealt, defeated: false };
  }

  function advanceStarlightMeter(match, amount) {
    if (!match || match.mode !== 'coop_boss' || match.status !== 'playing') return false;
    if ((match.starlightZoneTimer || 0) > 0) return false;
    const maxM = C.BOSS_CONFIG.slime_king.starlightMax;
    match.starlightMeter = Math.min(maxM, (match.starlightMeter || 0) + amount);
    if (match.starlightMeter >= maxM) {
      match.starlightMeter = maxM;
      match.starlightZoneTimer = C.BOSS_CONFIG.slime_king.starlightBurstSec;
      for (let i = 0; i < match.players.length; i++) {
        match.players[i].board.starlightSpeedMult = 1.38;
        if (!match.players[i].ko) {
          triggerCheer(match.players[i], '🌟 Starlight Zone!', { hop: true, duration: 2.5 });
        }
      }
      pushEvent(match, { type: 'starlight_zone' });
      return true;
    }
    return false;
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
    if (match.mode === 'coop_boss') {
      if ((b.bossDamage || 0) !== (a.bossDamage || 0)) return (b.bossDamage || 0) - (a.bossDamage || 0);
      return (b.board.linesClearedTotal || 0) - (a.board.linesClearedTotal || 0);
    }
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

  function getTeamSummary(match) {
    const ids = ['sun', 'moon'];
    const summary = ids.map((tid) => {
      const members = match.players.filter((p) => p.teamId === tid);
      const tDef = (C.TEAMS && C.TEAMS[tid]) || { id: tid, name: tid, badge: '⭐' };
      return {
        teamId: tid,
        name: tDef.name,
        badge: tDef.badge,
        standingCount: members.filter((p) => !p.ko).length,
        starPoints: members.reduce((s, p) => s + (p.starPoints || 0), 0),
        heartsLost: members.reduce((s, p) => s + (p.heartsLost || 0), 0),
        linesCleared: members.reduce((s, p) => s + ((p.board && p.board.linesClearedTotal) || 0), 0),
        score: members.reduce((s, p) => s + ((p.board && p.board.score) || 0), 0),
        members,
      };
    });
    summary.sort((a, b) => {
      if (match.finishReason !== 'timer' && b.standingCount !== a.standingCount) {
        return b.standingCount - a.standingCount;
      }
      if (b.starPoints !== a.starPoints) return b.starPoints - a.starPoints;
      if (a.heartsLost !== b.heartsLost) return a.heartsLost - b.heartsLost;
      if (b.linesCleared !== a.linesCleared) return b.linesCleared - a.linesCleared;
      return b.score - a.score;
    });
    return summary;
  }

  function getStandings(match) {
    return match.players.slice().sort((a, b) => {
      if (match.isTeams && match.winningTeamId) {
        const aWin = a.teamId === match.winningTeamId ? 1 : 0;
        const bWin = b.teamId === match.winningTeamId ? 1 : 0;
        if (bWin !== aWin) return bWin - aWin;
      }
      return compareStandings(match, a, b);
    });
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
    if (p.teamId && target.teamId && p.teamId === target.teamId) return p.manualTargetId;
    p.manualTargetId = target.id;
    return p.manualTargetId;
  }

  function resolveTargetId(match, attackerId) {
    const attacker = getPlayer(match, attackerId);
    const candidates = match.players.filter((p) =>
      p.id !== attackerId && !p.ko && !(attacker && attacker.teamId && p.teamId && p.teamId === attacker.teamId)
    );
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

  function consumeBubbleShield(match, target, fromId, meta) {
    if (!target || !target.board) return;
    target.board.bubbleShield = false;
    target.shieldPopTimer = 0.85;
    if (target.stats) target.stats.shieldsBlocked = (target.stats.shieldsBlocked || 0) + 1;
    if (B.triggerBubbleShieldPop) B.triggerBubbleShieldPop(target.board);
    target.board.callouts.push({
      text: 'BLOCKED!',
      colour: '#5cd6ff',
      accent: '#fffbe0',
      row: 7,
      timer: C.CALLOUT_SEC,
      maxTimer: C.CALLOUT_SEC,
      big: true,
    });
    triggerCheer(target, 'Blocked!', { hop: true });
    // Start passive cooldown on any equipped Bubble Shield slot (so it re-arms once ready!)
    if (!match.devZeroCooldown && !match.isSkillLab && Array.isArray(target.skills)) {
      const cdSec = C.getSkillCooldownSec ? C.getSkillCooldownSec('bubble_shield') : 28;
      for (let k = 0; k < 2; k++) {
        if (target.skills[k] === 'bubble_shield') {
          target.skillCooldowns[k] = cdSec;
        }
      }
    }
    pushEvent(match, Object.assign({ type: 'shield_block', by: target.id, from: fromId || null }, meta || {}));
  }

  function deliverGarbageAttack(match, attacker, targetId, rows, label, icon, colour, opts) {
    const o = opts || {};
    let amount = Math.max(0, Math.floor(rows || 0));
    if (!amount || !targetId) return { delivered: 0, blocked: false };
    const target = getPlayer(match, targetId);
    if (!target || target.ko) return { delivered: 0, blocked: false };
    // Strict 2v2 zero friendly-fire guard
    if (attacker && attacker.teamId && target.teamId && attacker.teamId === target.teamId) {
      return { delivered: 0, blocked: false };
    }

    // Option A Relaxed Family Ladder: 0 garbage sent to Kid players in Kid-vs-Kid play
    if (attacker.difficulty === 'kid' && target.difficulty === 'kid') {
      return { delivered: 0, blocked: false };
    }

    // Crown Bounty: +1 bonus row on outgoing attacks (non-Pure-Classic only)
    if (!match.pureClassic && attacker.hasStarCrown) {
      amount += 1;
    }

    // Option A Bot burst caps & breathing pauses
    if (attacker.isBot && !o.bypassBotCooldown) {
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
      isSkillOrb: !!o.isSkillOrb,
    });
    const res = B.queueGarbage(target.board, amount, { fromId: attacker.id, style: o.style || 'normal' });
    if (res.blockedByShield) {
      consumeBubbleShield(match, target, attacker.id, { kind: 'garbage' });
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
    if (match.isTeams) {
      const sunStanding = match.players.filter((p) => p.teamId === 'sun' && !p.ko);
      const moonStanding = match.players.filter((p) => p.teamId === 'moon' && !p.ko);
      if (sunStanding.length > 0 && moonStanding.length > 0) return;
      const winTeamId = sunStanding.length > 0 ? 'sun' : 'moon';
      const winners = winTeamId === 'sun' ? sunStanding : moonStanding;
      match.winningTeamId = winTeamId;
      match.finishReason = 'team_ko';
      match.status = 'finished';
      match.winnerId = winners[0] ? winners[0].id : (getStandings(match)[0] ? getStandings(match)[0].id : null);
      pushEvent(match, { type: 'match_end', winnerId: match.winnerId, winningTeamId: winTeamId, reason: 'team_ko' });
      return;
    }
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

    if (match.isSkillLab || match.mode === 'skill_lab') {
      B.resetLabBoard(p.board, 5);
      triggerCheer(p, 'Fresh sample stack!', { hop: true, duration: 2.0 });
      pushEvent(match, { type: 'lab_auto_reset', playerId: p.id });
      return { rescued: true, ko: false, labReset: true };
    }

    if (match.mode === 'coop_boss') {
      if ((match.teamHearts || 0) > 0) {
        match.teamHearts--;
        p.rescuesUsed = (p.rescuesUsed || 0) + 1;
        p.rescueFlashTimer = 1.25;
        B.applyRescueClear(p.board);
        triggerCheer(p, 'Team Rescue!', { hop: true, duration: 2.4 });
        pushEvent(match, { type: 'rescue', playerId: p.id, heartsLeft: match.teamHearts, isTeamRescue: true });
        return { rescued: true, ko: false };
      }
      p.ko = true;
      p.whiteFlag = true;
      p.isSupporter = true;
      triggerCheer(p, 'Cheering!', { duration: 3.0 });
      pushEvent(match, { type: 'ko', playerId: p.id });
      if (getStandingPlayers(match).length === 0) {
        match.status = 'finished';
        match.bossVictory = false;
        match.finishReason = 'boss_defeated_team';
        pushEvent(match, { type: 'match_end', reason: 'boss_defeated_team', bossVictory: false });
      }
      return { rescued: false, ko: true };
    }

    if (match.mode === 'heart_rescue' && p.hearts > 0) {
      p.hearts--;
      p.heartsLost++;
      p.rescueFlashTimer = 1.1;
      B.applyRescueClear(p.board);
      triggerCheer(p, 'Fresh start!', { hop: true, duration: 2.3 });
      for (let i = 0; i < match.players.length; i++) {
        const other = match.players[i];
        if (other.id !== p.id && !other.ko && !(p.teamId && other.teamId && p.teamId === other.teamId)) {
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
        if (other.id !== p.id && !other.ko && !(p.teamId && other.teamId && p.teamId === other.teamId)) {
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

    // Sunset Fever & Coin Rain Party Event double line-clear coins (Pure Classic hides coins & double coins)
    let totalCoins = 0;
    if (!match.pureClassic) {
      const sunsetMult = match.sunsetFever ? 2 : 1;
      const evId = match.activePartyEvent ? match.activePartyEvent.id : null;
      const partyCoinMult = (evId === 'coin_rain' || evId === 'rainbow_rush') ? 2 : 1;
      const lineCoins = (res.lineCoins || 0) * sunsetMult * partyCoinMult;
      if (evId === 'rainbow_rush' && res.linesCleared > 0 && player.board && player.board.lineConfetti) {
        const rbCols = ['#ff6b9d', '#ffd94a', '#5cd6ff', '#6ce077', '#c27dff', '#ff9d47'];
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 + match.rng() * 0.4;
          const spd = 2.0 + match.rng() * 3.4;
          player.board.lineConfetti.push({
            x: 5 + (match.rng() - 0.5) * 3.5,
            y: Math.max(4, (player.board.lastLockY || 16) - C.BUFFER_ROWS),
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 2.2,
            rot: match.rng() * Math.PI * 2,
            vrot: (match.rng() - 0.5) * 10,
            colour: rbCols[k % rbCols.length],
            isStar: k % 2 === 0,
            timer: 0.78,
            maxTimer: 0.78,
          });
        }
        if (player.board.lineConfetti.length > 32) {
          player.board.lineConfetti.splice(0, player.board.lineConfetti.length - 32);
        }
      }
      const pieceCoins = res.pieceCoins || 0;
      totalCoins = player.ko ? 0 : (lineCoins + pieceCoins);
      if (totalCoins > 0) {
        player.coins += totalCoins;
        player.coinBounceTimer = 0.35;
        const avgRow = Array.isArray(res.clearedRows) && res.clearedRows.length
          ? res.clearedRows.reduce((a, b) => a + b, 0) / res.clearedRows.length
          : Math.max(2, (player.board.lastLockY || 18) - C.BUFFER_ROWS);
        spawnFlyingCoins(match, player.id, totalCoins, avgRow);
      }
    }

    if (res.garbageLanded > 0) {
      player.petRecoilTimer = Math.max(player.petRecoilTimer || 0, 0.55);
    }
    if (res.paintChainPopped > 0) {
      pushEvent(match, { type: 'paint_chain', playerId: player.id, count: res.paintChainPopped });
    }
    if (res.linesCleared > 0) {
      const pet = C.PETS[player.petId];
      if (!match.pureClassic && !player.ko) {
        const ultTable = C.PET_ULT_PER_LINE || [0, 18, 34, 52, 75];
        const ultMax = C.PET_ULT_MAX || 100;
        const ultGain = ultTable[Math.min(4, res.linesCleared)] || 18;
        player.petUltMeter = Math.min(ultMax, (player.petUltMeter || 0) + ultGain + (res.allClear ? 25 : 0));
      }
      if (player.stats) {
        player.stats.maxCombo = Math.max(player.stats.maxCombo || 0, player.board.combo || 0);
        if (res.linesCleared >= 4) player.stats.starlightClears = (player.stats.starlightClears || 0) + 1;
        if (res.allClear) player.stats.allClears = (player.stats.allClears || 0) + 1;
        if (res.backToBack) player.stats.backToBacks = (player.stats.backToBacks || 0) + 1;
      }
      if (player.board.combo >= 2 || res.linesCleared >= 4 || res.allClear) {
        player.petDanceTimer = Math.max(player.petDanceTimer || 0, res.allClear ? 1.8 : (res.linesCleared >= 4 ? 1.5 : 1.0));
      }
      if (res.allClear) {
        triggerCheer(player, 'ALL CLEAR!', { hop: true, attack: true, duration: 2.2 });
        pushEvent(match, { type: 'all_clear', playerId: player.id });
      } else if (res.backToBack) {
        triggerCheer(player, 'BACK-TO-BACK!', { hop: true, attack: true, duration: 2.0 });
        pushEvent(match, { type: 'back_to_back', playerId: player.id });
      } else if (res.countered) {
        triggerCheer(player, pick(C.CHEER_BUBBLES.counter, match.rng), { hop: true, attack: true });
      } else {
        const bucket = res.linesCleared >= 4 ? C.CHEER_BUBBLES.clear4
          : res.linesCleared === 3 ? C.CHEER_BUBBLES.clear3
          : res.linesCleared === 2 ? C.CHEER_BUBBLES.clear2
          : pet.cheers;
        triggerCheer(player, pick(bucket, match.rng), { hop: true, attack: res.attackSent > 0 || match.mode === 'coop_boss' });
      }
      pushEvent(match, {
        type: 'clear',
        playerId: player.id,
        lines: res.linesCleared,
        combo: player.board.combo || 1,
        coins: totalCoins,
        countered: !!res.countered,
        allClear: !!res.allClear,
        backToBack: !!res.backToBack,
      });

      if (match.mode === 'coop_boss' && match.boss && !match.boss.defeated) {
        const dmgTable = [0, 4, 9, 15, 24];
        const baseDmg = dmgTable[Math.min(4, res.linesCleared)] + (player.board.combo >= 2 ? player.board.combo * 2 : 0);
        const bonusDmg = (res.allClear ? 18 : 0) + (res.backToBack ? 8 : 0);
        dealBossDamage(match, player, baseDmg + bonusDmg, { icon: res.allClear ? '🌈' : '⭐', colour: pet.accent });
        advanceStarlightMeter(match, res.linesCleared * 12 + (res.allClear ? 18 : 0));
        // Clearing lines during Slime King's telegraph counters the Boss move!
        if (match.boss.telegraphTimer > 0 && !match.boss.defeated) {
          match.boss.attackCounterProgress += res.linesCleared;
          if (match.boss.attackCounterProgress >= match.boss.attackCounterNeed) {
            match.boss.telegraphTimer = 0;
            match.boss.attackTimer = match.boss.attackIntervalSec || C.BOSS_CONFIG.slime_king.attackIntervalSec;
            match.boss.attackCounterProgress = 0;
            dealBossDamage(match, player, 6, { icon: '🪃', colour: '#5cc9ff' });
            triggerCheer(player, 'Boss Countered!', { hop: true, attack: true, duration: 2.2 });
            pushEvent(match, { type: 'boss_countered', playerId: player.id });
          }
        }
      } else {
        const counterTarget = res.countered && res.counterTargetId ? getPlayer(match, res.counterTargetId) : null;
        const validCounter = counterTarget && !counterTarget.ko && !(player.teamId && counterTarget.teamId && player.teamId === counterTarget.teamId);
        const targetId = validCounter ? counterTarget.id : resolveTargetId(match, player.id);
        const targetP = getPlayer(match, targetId);
        // All-Clear sends +2 bonus rows to Family/Pro rivals, and 0 harsh extra rows to Kids!
        const allClearBonus = (res.allClear && targetP && targetP.difficulty !== 'kid') ? 2 : 0;
        const totalAttack = (res.attackSent || 0) + allClearBonus;

        if (totalAttack > 0) {
          deliverGarbageAttack(
            match,
            player,
            targetId,
            totalAttack,
            res.allClear ? '🌈 ALL CLEAR!' : (res.countered ? '🪃 COUNTER!' : `+${totalAttack}`),
            res.allClear ? '🌈' : (res.countered ? '🪃' : '✨'),
            res.allClear ? '#ffe45c' : (res.countered ? '#5cc9ff' : pet.accent),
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

        // 2v2 Team Combo Burst: when both partners clear lines within 3.5s!
        const nowSec = match.elapsedSec || 0;
        if (match.isTeams && player.teamId) {
          const partner = match.players.find((tm) => tm.id !== player.id && tm.teamId === player.teamId && !tm.ko);
          const teamCd = (match.teamComboCooldown && match.teamComboCooldown[player.teamId]) || 0;
          if (partner && partner.lastClearAtSec >= 0 && (nowSec - partner.lastClearAtSec) <= 3.5 && teamCd <= 0) {
            if (!match.teamComboCooldown) match.teamComboCooldown = { sun: 0, moon: 0 };
            match.teamComboCooldown[player.teamId] = 3.5;
            const tDef = (C.TEAMS && C.TEAMS[player.teamId]) || { badge: '☀️', colour: '#ffd94a' };
            const banner = `${tDef.badge} TEAM COMBO!`;
            const duo = [player, partner];
            for (let d = 0; d < duo.length; d++) {
              const dp = duo[d];
              if (!match.pureClassic) {
                dp.coins = (dp.coins || 0) + 2;
                dp.coinBounceTimer = 0.4;
                spawnFlyingCoins(match, dp.id, 2, 10);
              }
              dp.petDanceTimer = Math.max(dp.petDanceTimer || 0, 1.4);
              triggerCheer(dp, banner, { hop: true, attack: true, duration: 2.2 });
              if (dp.board && dp.board.callouts) {
                dp.board.callouts.push({
                  text: banner,
                  colour: tDef.colour,
                  accent: '#fffbe0',
                  row: 7,
                  timer: C.CALLOUT_SEC,
                  maxTimer: C.CALLOUT_SEC,
                  big: true,
                });
              }
            }
            const rivalLeaderId = resolveTargetId(match, player.id);
            if (rivalLeaderId) {
              deliverGarbageAttack(match, player, rivalLeaderId, 1, banner, tDef.badge, tDef.colour, { bypassBotCooldown: true });
            }
            pushEvent(match, { type: 'team_combo', teamId: player.teamId, banner, players: [player.id, partner.id] });
          }
          player.lastClearAtSec = nowSec;
        }
      }
    }
    if (res.toppedOut) {
      handlePlayerTopOut(match, player.id);
    }
    return res;
  }

  function bufferPlayerAction(board, action) {
    if (!board) return;
    if (!board.inputBuffer) board.inputBuffer = [];
    if (board.inputBuffer.length >= 6) board.inputBuffer.shift();
    board.inputBuffer.push({ action, ttl: 0.24 });
  }

  function applyPlayerActionNow(match, p, action) {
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

  function flushInputBuffer(match, p) {
    if (!p || p.ko || !p.board || !p.board.inputBuffer || !p.board.inputBuffer.length) return;
    if (!p.board.active || (p.board.hitPauseTimer || 0) > 0) return;
    const queue = p.board.inputBuffer.splice(0, p.board.inputBuffer.length);
    for (let i = 0; i < queue.length; i++) {
      if (!p.board.active || (p.board.hitPauseTimer || 0) > 0 || p.ko || match.status !== 'playing') {
        for (let j = i; j < queue.length; j++) bufferPlayerAction(p.board, queue[j].action);
        break;
      }
      applyPlayerActionNow(match, p, queue[i].action);
    }
  }

  function applyPlayerAction(match, playerId, action) {
    if (match.status !== 'playing') return { ok: false };
    if ((match.countdownTimer || 0) > 0.4) return { ok: false };
    const p = getPlayer(match, playerId);
    if (!p || p.ko) return { ok: false };
    // Priority 3: Buffer rapid inputs pressed during hit-pause / lock / spawn or brief cut-in freeze so 0 inputs are dropped!
    if (isPlayerFrozenByCutIn(match, playerId) || (p.board.hitPauseTimer || 0) > 0 || !p.board.active) {
      bufferPlayerAction(p.board, action);
      return { ok: true, buffered: true, action };
    }
    return applyPlayerActionNow(match, p, action);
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
    const zeroCd = !!match.devZeroCooldown;
    // v2.8 Passive Bubble Shield: stays armed automatically; tapping while armed gives friendly "Auto-Armed!" pulse!
    if (sk.passive || skillId === 'bubble_shield') {
      if (p.board.bubbleShield) {
        p.board.bubblePulseTimer = 0.58;
        p.board.bubbleExpandTimer = 0.36;
        p.board.bubbleExpandMax = 0.36;
        triggerCheer(p, 'Auto-Armed!', { hop: true, duration: 1.4 });
        return { ok: true, skillId, passivePulse: true, armed: true };
      }
      if (!zeroCd && p.skillCooldowns[slotIdx] > 0) {
        return { ok: false, reason: 'cooldown', passive: true };
      }
      p.board.bubbleShield = true;
      p.board.bubbleExpandTimer = 0.48;
      p.board.bubbleExpandMax = 0.48;
      triggerCheer(p, 'Auto-Armed!', { hop: true, duration: 1.4 });
      return { ok: true, skillId, passivePulse: true, armed: true };
    }
    if (!zeroCd && p.skillCooldowns[slotIdx] > 0) return { ok: false, reason: 'cooldown' };
    const nextCd = zeroCd ? 0 : (C.getSkillCooldownSec ? C.getSkillCooldownSec(skillId) : C.SKILL_COOLDOWN_SEC);

    const castLead = C.CAST_FIRST_SEC || 0.24;
    if (sk.target === 'rival') {
      // Co-op Boss: offensive skills strike Slime King directly!
      if (match.mode === 'coop_boss' && match.boss && !match.boss.defeated) {
        p.skillCooldowns[slotIdx] = nextCd;
        p.petCastTimer = 0.52;
        triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
        spawnSkillCutIn(match, p, skillId, 'boss');
        const dmg = (skillId === 'dragon_blast' || skillId === 'thunder_zap') ? 12 : 8;
        if (skillId === 'frost_lock') {
          match.boss.attackTimer += 4.0;
        } else if (skillId === 'slime_splat') {
          match.boss.weakenedNextWave = true;
        }
        const bossRes = dealBossDamage(match, p, dmg, { icon: sk.icon, colour: sk.colour });
        pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: 'boss', damage: bossRes.dealt });
        return { ok: true, skillId, targetId: 'boss', effect: bossRes };
      }

      const targetId = resolveTargetId(match, p.id);
      const target = getPlayer(match, targetId);
      if (!target) return { ok: false, reason: 'no_target' };

      p.skillCooldowns[slotIdx] = nextCd;
      p.petCastTimer = 0.52;
      const isKid = target.difficulty === 'kid';
      triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
      spawnSkillCutIn(match, p, skillId, target.id);

      if (skillId === 'dragon_blast') {
        const r = deliverGarbageAttack(match, p, target.id, 2, '🔥 Dragon!', sk.icon, sk.colour, { style: 'dragon', isSkillOrb: true });
        if (match.spellArcs.length) match.spellArcs[match.spellArcs.length - 1].timer = -castLead;
        if (!r.blocked && target.board.rescueImmunityTimer <= 0) {
          B.applyDragonBlastImpact(target.board);
        }
        pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: target.id });
        return { ok: true, skillId, targetId: target.id, effect: r };
      }

      spawnSpellArc(match, p.id, target.id, { icon: sk.icon, colour: sk.colour, label: sk.shortName, castLead, isSkillOrb: true });
      if (target.board.rescueImmunityTimer > 0) {
        triggerCheer(target, 'Rescue shield!', { hop: true });
        pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: target.id, blocked: 'rescue' });
        return { ok: true, skillId, targetId: target.id, effect: { blocked: 'rescue' } };
      }
      if (target.board.bubbleShield) {
        consumeBubbleShield(match, target, p.id, { skillId });
        return { ok: true, skillId, targetId: target.id, effect: { blocked: true } };
      }

      let appliedEffect = { applied: true, isKid };
      if (skillId === 'thunder_zap') {
        appliedEffect = Object.assign(appliedEffect, B.applyThunderZapImpact(target.board, isKid));
      } else if (skillId === 'frost_lock') {
        appliedEffect = Object.assign(appliedEffect, B.applyFrostLockImpact(target.board, isKid));
      } else if (skillId === 'slime_splat') {
        const corner = match.rng() < 0.5 ? 'left' : 'right';
        appliedEffect = Object.assign(appliedEffect, B.applySlimeSplatImpact(target.board, isKid, corner));
      }
      target.lastAttackerId = p.id;
      markTargetHit(target);
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: target.id });
      return { ok: true, skillId, targetId: target.id, effect: appliedEffect };
    }

    p.skillCooldowns[slotIdx] = nextCd;
    p.petCastTimer = 0.52;
    p.petAtkTimer = Math.max(p.petAtkTimer || 0, 0.72);
    spawnSkillCutIn(match, p, skillId, p.id);

    if (skillId === 'star_sweep') {
      const res = B.applyStarSweep(p.board);
      triggerCheer(p, pick(C.CHEER_BUBBLES.selfSkill, match.rng), { hop: true, attack: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, clearedRows: res.clearedRows });
      return { ok: true, skillId, effect: res };
    }
    if (skillId === 'golden_drop') {
      B.applyGoldenDrop(p.board, 2);
      triggerCheer(p, 'Golden ×2!', { hop: true, attack: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, count: 2 });
      return { ok: true, skillId, effect: { helperQueued: true, count: 2 } };
    }
    if (skillId === 'rainbow_beam') {
      const res = B.applyRainbowBeam(p.board);
      triggerCheer(p, 'Rainbow Beam!', { hop: true, attack: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, zapped: res.zapped, col: res.col });
      return { ok: true, skillId, effect: res };
    }
    if (skillId === 'spark_bomb') {
      const res = B.applySparkBomb(p.board);
      triggerCheer(p, '💣 Spark Bomb!', { hop: true, attack: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, bombQueued: true });
      return { ok: true, skillId, effect: res };
    }
    if (skillId === 'magic_paintbrush') {
      const res = B.applyMagicPaintbrush(p.board);
      triggerCheer(p, '🖌️ Rainbow Paint!', { hop: true, attack: true });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, paintedCount: res.paintedCount });
      return { ok: true, skillId, effect: res };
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
    const effectiveCost = getTrickCost(match, trick.id);
    if (p.coins < effectiveCost) {
      return { ok: false, reason: 'insufficient_coins', needed: effectiveCost - p.coins, cost: effectiveCost };
    }

    const trickId = trick.id;
    let target = null;
    if (trickId !== 'magnet_fix' && match.mode !== 'coop_boss') {
      const targetId = resolveTargetId(match, p.id);
      target = getPlayer(match, targetId);
      if (!target) return { ok: false, reason: 'no_target' };
    }

    p.coins -= effectiveCost;
    if (p.stats) p.stats.tricksBought = (p.stats.tricksBought || 0) + 1;
    slot.cooldown = C.TRICK_REFRESH_SEC;
    slot.rotateTimer = C.TRICK_ROTATE_SEC;
    // Bug 6 Fix: Swap to the next Trick immediately so icon, name & price update together in the exact same frame!
    const nextTrickId = pickNextTrickForSlot(p.trickSlots, slotIdx, match.rng);
    slot.trickId = nextTrickId;
    slot.pendingNextId = null;
    slot.rotateSeq = (slot.rotateSeq || 0) + 1;

    if (trickId === 'magnet_fix') {
      const res = B.applyMagnetFix(p.board);
      triggerCheer(p, 'Magnet tidy!', { hop: true });
      pushEvent(match, { type: 'trick', playerId: p.id, trickId, targetId: p.id, effect: res });
      return { ok: true, trickId, targetId: p.id, effect: res };
    }

    // In Co-op Boss mode, offensive Tricks zap Slime King for bonus Boss damage!
    if (match.mode === 'coop_boss' && match.boss && !match.boss.defeated) {
      const dmg = Math.max(4, Math.round(trick.cost * 1.4));
      triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
      const bossRes = dealBossDamage(match, p, dmg, { icon: trick.icon, colour: trick.colour });
      pushEvent(match, { type: 'trick', playerId: p.id, trickId, targetId: 'boss', damage: bossRes.dealt });
      return { ok: true, trickId, targetId: 'boss', effect: bossRes };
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
      consumeBubbleShield(match, target, p.id, { trickId });
      return { ok: true, trickId, targetId: target.id, effect: { blocked: true } };
    }

    let effect = {};
    if (trickId === 'giggle_twist') {
      effect = B.applyGiggleTwist(target.board, isKid);
    } else if (trickId === 'mystery_ribbon') {
      target.board.mysteryRibbonRemaining = isKid ? 1 : 2;
      target.board.mysteryRibbonKid = isKid;
      target.board.mysteryRibbonPopTimer = 0.58;
      target.board.mysteryRibbonPopMax = 0.58;
      effect = { wrapped: target.board.mysteryRibbonRemaining, clue: isKid };
    } else if (trickId === 'row_scrambler') {
      effect = B.applyRowScrambler(target.board, isKid);
    } else if (trickId === 'mirror_flip') {
      target.board.mirrorSheenTimer = 0.65;
      target.board.mirrorSheenMax = 0.65;
      target.board.mirrorSheenKid = isKid;
      if (isKid) {
        target.board.rainbowWaveTimer = 4.0;
        effect = { rainbowWave: true };
      } else {
        target.board.mirrorFlipTimer = 5.0;
        target.board.mirrorFlipIntroTimer = 0.62;
        target.board.mirrorFlipIntroMax = 0.62;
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
      spawnSkillCutIn(match, from, payload.skillId, target.id);
      if (payload.skillId === 'dragon_blast') {
        const r = deliverGarbageAttack(match, from, target.id, 2, '🔥 Dragon!', sk.icon, sk.colour, { style: 'dragon', isSkillOrb: true });
        if (!r.blocked && target.board.rescueImmunityTimer <= 0) {
          B.applyDragonBlastImpact(target.board);
        }
        return Object.assign({ ok: true }, r);
      }
      spawnSpellArc(match, from.id, target.id, { icon: sk.icon, colour: sk.colour, label: sk.shortName, isSkillOrb: true });
      if (target.board.rescueImmunityTimer > 0) return { ok: true, blocked: 'rescue' };
      if (target.board.bubbleShield) {
        consumeBubbleShield(match, target, from.id, { skillId: payload.skillId });
        return { ok: true, blocked: true };
      }
      if (payload.skillId === 'thunder_zap') {
        B.applyThunderZapImpact(target.board, isKid);
      } else if (payload.skillId === 'frost_lock') {
        B.applyFrostLockImpact(target.board, isKid);
      } else if (payload.skillId === 'slime_splat') {
        const corner = match.rng() < 0.5 ? 'left' : 'right';
        B.applySlimeSplatImpact(target.board, isKid, corner);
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
        consumeBubbleShield(match, target, from.id, { trickId: payload.trickId });
        return { ok: true, blocked: true };
      }
      if (payload.trickId === 'giggle_twist') B.applyGiggleTwist(target.board, isKid);
      else if (payload.trickId === 'mystery_ribbon') {
        target.board.mysteryRibbonRemaining = isKid ? 1 : 2;
        target.board.mysteryRibbonKid = isKid;
        target.board.mysteryRibbonPopTimer = 0.58;
        target.board.mysteryRibbonPopMax = 0.58;
      } else if (payload.trickId === 'row_scrambler') B.applyRowScrambler(target.board, isKid);
      else if (payload.trickId === 'mirror_flip') {
        target.board.mirrorSheenTimer = 0.65;
        target.board.mirrorSheenMax = 0.65;
        target.board.mirrorSheenKid = isKid;
        if (isKid) target.board.rainbowWaveTimer = 4.0;
        else target.board.mirrorFlipTimer = 5.0;
      }
      markTargetHit(target);
      return { ok: true };
    }
    if (payload.kind === 'helper_toss' && from) {
      B.applyGoldenDrop(target.board);
      if (B.patchSingleTrappedHole) B.patchSingleTrappedHole(target.board);
      spawnSpellArc(match, from.id, target.id, { icon: '🎁', colour: '#ffd94a', label: 'Helper!' });
      triggerCheer(target, `🎁 Helper from ${from.name}!`, { hop: true, duration: 2.4 });
      return { ok: true };
    }
    if (payload.kind === 'cheer_spark' && from) {
      target.petDanceTimer = Math.max(target.petDanceTimer || 0, 1.8);
      spawnSpellArc(match, from.id, target.id, { icon: '💖', colour: '#ff85b3', label: 'Cheer Spark!' });
      triggerCheer(target, '💖 Cheer Spark!', { hop: true, duration: 2.2 });
      if (match.mode === 'coop_boss') {
        target.coins = (target.coins || 0) + 2;
        target.coinBounceTimer = 0.35;
        B.applyGoldenDrop(target.board);
      }
      return { ok: true };
    }
    return { ok: false };
  }

  function tossTeammateHelper(match, senderId, targetId) {
    if (!match || match.status !== 'playing' || match.pureClassic || match.isSkillLab) {
      return { ok: false, reason: 'unavailable' };
    }
    const sender = getPlayer(match, senderId);
    const target = getPlayer(match, targetId);
    if (!sender || !target || sender.ko || target.ko || sender.id === target.id) {
      return { ok: false, reason: 'invalid_target' };
    }
    const isTeammate = match.mode === 'coop_boss'
      || (sender.teamId && target.teamId && sender.teamId === target.teamId);
    if (!isTeammate) return { ok: false, reason: 'not_teammate' };
    if ((sender.helperTossCooldown || 0) > 0) {
      return { ok: false, reason: 'cooldown', remaining: sender.helperTossCooldown };
    }
    const cost = 4;
    if ((sender.coins || 0) < cost) {
      return { ok: false, reason: 'insufficient_coins', needed: cost - (sender.coins || 0) };
    }
    sender.coins -= cost;
    sender.helperTossCooldown = 10.0;
    B.applyGoldenDrop(target.board);
    const patchRes = B.patchSingleTrappedHole ? B.patchSingleTrappedHole(target.board) : { patched: false };
    spawnSpellArc(match, sender.id, target.id, { icon: '🎁', colour: '#ffd94a', label: 'Helper!' });
    triggerCheer(sender, '🎁 Helper sent!', { hop: true, attack: true, duration: 1.8 });
    triggerCheer(target, `🎁 Helper from ${sender.name}!`, { hop: true, duration: 2.4 });
    pushEvent(match, { type: 'helper_toss', fromId: sender.id, targetId: target.id, patched: !!patchRes.patched });
    return { ok: true, fromId: sender.id, targetId: target.id, patched: !!patchRes.patched };
  }

  function callForHelp(match, playerId) {
    if (!match || match.status !== 'playing' || match.pureClassic || match.isSkillLab) {
      return { ok: false, reason: 'unavailable' };
    }
    const isTeamMode = match.mode === 'coop_boss' || !!match.isTeams;
    if (!isTeamMode) return { ok: false, reason: 'not_team_mode' };
    const player = getPlayer(match, playerId);
    if (!player || player.ko) return { ok: false, reason: 'invalid_player' };
    if ((player.sosCooldown || 0) > 0) {
      return { ok: false, reason: 'cooldown', remaining: player.sosCooldown };
    }
    player.sosTimer = C.SOS_ACTIVE_SEC || 8.5;
    player.sosCooldown = C.SOS_COOLDOWN_SEC || 15;
    triggerCheer(player, '🆘 Help me!', { hop: true, duration: 2.8 });
    pushEvent(match, { type: 'call_for_help', playerId: player.id, playerName: player.name });
    return { ok: true, playerId: player.id, playerName: player.name };
  }

  function rescueTeammate(match, senderId, targetId) {
    if (!match || match.status !== 'playing' || match.pureClassic || match.isSkillLab) {
      return { ok: false, reason: 'unavailable' };
    }
    const sender = getPlayer(match, senderId);
    const target = getPlayer(match, targetId);
    if (!sender || !target || sender.ko || target.ko || sender.id === target.id) {
      return { ok: false, reason: 'invalid_target' };
    }
    const isTeammate = match.mode === 'coop_boss'
      || (sender.teamId && target.teamId && sender.teamId === target.teamId);
    if (!isTeammate) return { ok: false, reason: 'not_teammate' };
    if ((sender.rescueSkillCooldown || 0) > 0) {
      return { ok: false, reason: 'cooldown', remaining: sender.rescueSkillCooldown };
    }
    const wasSos = (target.sosTimer || 0) > 0;
    sender.rescueSkillCooldown = wasSos
      ? (C.RESCUE_SKILL_SOS_COOLDOWN_SEC || 12)
      : (C.RESCUE_SKILL_COOLDOWN_SEC || 18);
    target.sosTimer = 0;

    const rescueRes = B.applyTeamRescue
      ? B.applyTeamRescue(target.board)
      : { rowsCleared: 0, holesPatched: 0, slimePopped: 0, unfrozen: false };

    // Grant a brief 6-second Rescue Bubble Shield so the Boss can't immediately clobber them again
    const alreadyPermShield = !!target.board.bubbleShield && !(target.board.tempBubbleTimer > 0);
    target.board.bubbleShield = true;
    target.board.bubbleExpandTimer = 0.45;
    target.board.bubbleExpandMax = 0.45;
    if (!alreadyPermShield) {
      target.board.tempBubbleTimer = Math.max(target.board.tempBubbleTimer || 0, 6.0);
    }

    spawnSpellArc(match, sender.id, target.id, {
      icon: '💖',
      colour: '#ff7597',
      label: 'Rescue!',
      duration: 0.56,
    });
    triggerCheer(sender, `💖 Saved ${target.name}!`, { hop: true, attack: true, duration: 2.0 });
    triggerCheer(target, `💖 Saved by ${sender.name}!`, { hop: true, duration: 2.6 });
    pushEvent(match, {
      type: 'team_rescue',
      fromId: sender.id,
      targetId: target.id,
      wasSos,
      rowsCleared: rescueRes.rowsCleared || 0,
      holesPatched: rescueRes.holesPatched || 0,
    });
    return {
      ok: true,
      fromId: sender.id,
      targetId: target.id,
      wasSos,
      rowsCleared: rescueRes.rowsCleared || 0,
      holesPatched: rescueRes.holesPatched || 0,
    };
  }

  function usePetUltimate(match, playerId) {
    if (!match || match.status !== 'playing' || match.pureClassic) {
      return { ok: false, reason: 'unavailable' };
    }
    const player = getPlayer(match, playerId);
    if (!player || player.ko) return { ok: false, reason: 'invalid_player' };
    const ultMax = C.PET_ULT_MAX || 100;
    if (!match.isSkillLab && (player.petUltMeter || 0) < ultMax) {
      return { ok: false, reason: 'not_charged', meter: player.petUltMeter || 0 };
    }
    const pet = C.PETS[player.petId] || C.PETS.sparky;
    const ult = pet.ultimate || { id: 'dragon_nova', name: 'Dragon Nova', icon: '🔥', bannerText: 'DRAGON NOVA!', colour: pet.accent };
    player.petUltMeter = 0;
    player.petCastTimer = 0.72;
    player.petDanceTimer = Math.max(player.petDanceTimer || 0, 1.4);
    triggerCheer(player, `${ult.icon} ${ult.name}!`, { hop: true, attack: true, duration: 2.5 });

    // Celebratory Centre-Screen Pet Ultimate Showcase!
    if (match.cutIns) {
      const dur = match.skillCutIns === 'fast' ? 0.72 : 0.95;
      match.cutIns.push({
        id: ++match.arcSeq,
        kind: 'pet_ultimate',
        skillId: ult.id,
        bannerText: ult.bannerText || `${ult.name.toUpperCase()}!`,
        subtitle: ult.desc || `${pet.name} Ultimate!`,
        icon: ult.icon,
        colour: ult.colour || pet.accent,
        casterId: player.id,
        casterName: player.name,
        petId: player.petId,
        petName: pet.name,
        petBadge: pet.badge || '🌟',
        targetId: match.mode === 'coop_boss' ? 'boss' : player.id,
        isOffensive: true,
        timer: 0,
        duration: dur,
        frozenIds: [player.id],
      });
      if (match.cutIns.length > 4) match.cutIns.shift();
    }

    const detail = { ultId: ult.id, ultName: ult.name, bossDmg: 0, rowsCleared: 0, holesPatched: 0, teamShielded: 0 };
    const isCoop = match.mode === 'coop_boss';

    if (pet.id === 'sparky') {
      // 🔥 Dragon Nova: melts top 2 messy rows + blasts heavy Boss damage (or rival pressure in Versus)
      const rb = B.applyRainbowBeam(player.board);
      detail.rowsCleared = (rb && rb.rows) ? rb.rows.length : 0;
      if (isCoop) {
        const dealt = dealBossDamage(match, player, 26, { icon: '🔥', colour: '#ff7b3b' });
        detail.bossDmg = dealt.dealt || 0;
      } else {
        const tid = resolveTargetId(match, player.id);
        const target = tid ? getPlayer(match, tid) : null;
        if (target && !target.ko) {
          const rows = target.difficulty === 'kid' ? 1 : 2;
          B.queueGarbage(target.board, rows, { fromId: player.id, style: 'dragon' });
          spawnSpellArc(match, player.id, target.id, { icon: '🔥', colour: '#ff7b3b', label: 'Dragon Nova!', isSkillOrb: true });
        }
      }
    } else if (pet.id === 'bloop') {
      // 👑 Royal Surge: washes away 2 messiest rows + cleanses slime/frost + shields whole team + splashes Boss (or +6 coins in Versus)
      const wash = B.applyMessyRowWash ? B.applyMessyRowWash(player.board, 2) : { rowsCleared: 0 };
      detail.rowsCleared = wash.rowsCleared || 0;
      for (let i = 0; i < match.players.length; i++) {
        const tm = match.players[i];
        if (tm.ko) continue;
        const sameSide = isCoop || tm.id === player.id || (player.teamId && tm.teamId === player.teamId);
        if (!sameSide) continue;
        const permShield = !!tm.board.bubbleShield && !(tm.board.tempBubbleTimer > 0);
        tm.board.bubbleShield = true;
        tm.board.bubbleExpandTimer = 0.45;
        tm.board.bubbleExpandMax = 0.45;
        if (!permShield) tm.board.tempBubbleTimer = Math.max(tm.board.tempBubbleTimer || 0, 8.0);
        detail.teamShielded++;
        if (tm.id !== player.id) {
          spawnSpellArc(match, player.id, tm.id, { icon: '🫧', colour: '#4fd2ff', label: 'Shield!' });
        }
      }
      if (isCoop) {
        const dealt = dealBossDamage(match, player, 16, { icon: '👑', colour: '#4fd2ff' });
        detail.bossDmg = dealt.dealt || 0;
      } else {
        player.coins = (player.coins || 0) + 6;
        player.coinBounceTimer = 0.4;
      }
    } else if (pet.id === 'mocha') {
      // ✨ Starlight Fix: patches up to 3 trapped holes + queues 2 Golden 1x1 Helper cubes + Boss starlight hit
      let patched = 0;
      for (let k = 0; k < 3; k++) {
        const pr = B.patchSingleTrappedHole ? B.patchSingleTrappedHole(player.board) : null;
        if (pr && pr.patched) patched++;
      }
      detail.holesPatched = patched;
      B.applyGoldenDrop(player.board, 2);
      B.triggerSkillImpactPunch(player.board, '#ffd94a', { hitStop: 0.05, jolt: 0.2 });
      if (isCoop) {
        const dealt = dealBossDamage(match, player, 16, { icon: '✨', colour: '#ffd94a' });
        detail.bossDmg = dealt.dealt || 0;
      }
    } else {
      // 🦖 Dino Stomp: stomps bottom 2 rows cleanly off + heavy Boss stomp damage (or rival pressure in Versus)
      const st = B.applyStarSweep(player.board);
      detail.rowsCleared = (st && st.clearedRows) ? st.clearedRows.length : 0;
      if (isCoop) {
        const dealt = dealBossDamage(match, player, 26, { icon: '🦖', colour: '#63d46d' });
        detail.bossDmg = dealt.dealt || 0;
      } else {
        const tid = resolveTargetId(match, player.id);
        const target = tid ? getPlayer(match, tid) : null;
        if (target && !target.ko) {
          const rows = target.difficulty === 'kid' ? 1 : 2;
          B.queueGarbage(target.board, rows, { fromId: player.id, style: 'slime' });
          spawnSpellArc(match, player.id, target.id, { icon: '🦖', colour: '#63d46d', label: 'Dino Stomp!', isSkillOrb: true });
        }
      }
    }

    pushEvent(match, { type: 'pet_ultimate', playerId: player.id, petId: pet.id, ultId: ult.id, ultName: ult.name });
    return { ok: true, petId: pet.id, ultId: ult.id, ultName: ult.name, detail };
  }

  function getDefaultCheerTarget(match, sender) {
    const standing = getStandingPlayers(match);
    if (!standing.length) return null;
    if (sender && match && (match.isTeams || match.mode === 'coop_boss')) {
      const partner = standing.find((p) => p.id !== sender.id && (match.mode === 'coop_boss' || (sender.teamId && p.teamId === sender.teamId)));
      if (partner) return partner;
    }
    return standing[0];
  }

  function tapSidelineCheer(match, senderId, targetId) {
    if (!match || match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const sender = getPlayer(match, senderId);
    if (!sender || !sender.isSupporter) return { ok: false, reason: 'not_supporter' };
    if ((sender.supporterSparkCooldown || 0) > 0) {
      return { ok: false, reason: 'cooldown', remaining: sender.supporterSparkCooldown };
    }
    const standing = getStandingPlayers(match);
    if (!standing.length) return { ok: false, reason: 'no_target' };
    let target = targetId ? getPlayer(match, targetId) : null;
    if (!target || target.ko) {
      target = sender.cheerTargetId ? getPlayer(match, sender.cheerTargetId) : null;
    }
    if (!target || target.ko) target = getDefaultCheerTarget(match, sender);
    if (!target) return { ok: false, reason: 'no_target' };
    sender.cheerTargetId = target.id;
    sender.cheerSparkCount = (sender.cheerSparkCount || 0) + 1;

    if (sender.cheerSparkCount < 5) {
      return { ok: true, sparked: false, count: sender.cheerSparkCount, targetId: target.id };
    }

    sender.cheerSparkCount = 0;
    sender.supporterSparkCooldown = 2.5;
    target.petDanceTimer = Math.max(target.petDanceTimer || 0, 1.8);
    spawnSpellArc(match, sender.id, target.id, { icon: '💖', colour: '#ff85b3', label: 'Cheer Spark!' });
    triggerCheer(target, '💖 Cheer Spark!', { hop: true, duration: 2.2 });
    const isTeammateTarget = match.mode === 'coop_boss'
      || (match.isTeams && sender.teamId && target.teamId && sender.teamId === target.teamId);
    // Help benefits (coins & Helper cube) ONLY ever go to teammates, NEVER to opponents!
    const isCoopGift = match.mode === 'coop_boss' && isTeammateTarget;
    if (isCoopGift) {
      target.coins = (target.coins || 0) + 2;
      target.coinBounceTimer = 0.35;
      spawnFlyingCoins(match, target.id, 2, 12);
      B.applyGoldenDrop(target.board);
    }
    pushEvent(match, { type: 'cheer_spark', fromId: sender.id, targetId: target.id, coopGift: isCoopGift });
    return {
      ok: true,
      sparked: true,
      count: 0,
      targetId: target.id,
      coinsAwarded: isCoopGift ? 2 : 0,
      helperQueued: isCoopGift,
    };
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
    match.winningTeamId = null;
    match.teamComboCooldown = { sun: 0, moon: 0 };
    match.lastRoundWinnerId = null;
    match.finishReason = '';
    match.partyEventNextTimer = C.PARTY_EVENT_INTERVAL_SEC;
    match.activePartyEvent = null;
    match.lastPartyEventId = null;
    match.cutIns = [];
    if (match.mode === 'coop_boss') {
      match.boss = createBossState(match.players, match.arena);
      match.bossVictory = false;
      match.teamHearts = match.teamHeartsMax;
      match.starlightMeter = 0;
      match.starlightZoneTimer = 0;
    }
    match.spellArcs = [];
    match.impactBursts = [];
    match.flyingCoins = [];
    match.bossDamagePopups = [];
    match.bossSplashParticles = [];
    match.victoryConfetti = [];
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
            isSkillOrb: !!arc.isSkillOrb,
            timer: 0,
            duration: arc.isSkillOrb ? 0.54 : 0.44,
          });
          if (arc.isSkillOrb) {
            const targetP = getPlayer(match, arc.toId);
            if (targetP) markTargetHit(targetP);
          }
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
    if (match.bossDamagePopups) {
      for (let i = match.bossDamagePopups.length - 1; i >= 0; i--) {
        match.bossDamagePopups[i].timer += safeDt;
        if (match.bossDamagePopups[i].timer >= match.bossDamagePopups[i].duration) {
          match.bossDamagePopups.splice(i, 1);
        }
      }
    }
    if (match.bossSplashParticles) {
      for (let i = match.bossSplashParticles.length - 1; i >= 0; i--) {
        match.bossSplashParticles[i].timer += safeDt;
        if (match.bossSplashParticles[i].timer >= match.bossSplashParticles[i].duration) {
          match.bossSplashParticles.splice(i, 1);
        }
      }
    }
    if (match.victoryConfetti) {
      for (let i = match.victoryConfetti.length - 1; i >= 0; i--) {
        match.victoryConfetti[i].timer += safeDt;
        if (match.victoryConfetti[i].timer >= match.victoryConfetti[i].duration) {
          match.victoryConfetti.splice(i, 1);
        }
      }
    }

    // Tick active Fancy Skill Cut-Ins (~1s freeze for caster & target)
    if (match.cutIns && match.cutIns.length) {
      for (let i = match.cutIns.length - 1; i >= 0; i--) {
        match.cutIns[i].timer += safeDt;
        if (match.cutIns[i].timer >= match.cutIns[i].duration) {
          match.cutIns.splice(i, 1);
        }
      }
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
      if (p.petCastTimer > 0) p.petCastTimer = Math.max(0, p.petCastTimer - safeDt);
      if (p.petDanceTimer > 0) p.petDanceTimer = Math.max(0, p.petDanceTimer - safeDt);
      if (p.petRecoilTimer > 0) p.petRecoilTimer = Math.max(0, p.petRecoilTimer - safeDt);
      if (p.petVictoryTimer > 0) p.petVictoryTimer = Math.max(0, p.petVictoryTimer - safeDt);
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
      if ((p.helperTossCooldown || 0) > 0) p.helperTossCooldown = Math.max(0, p.helperTossCooldown - safeDt);
      if ((p.sosTimer || 0) > 0) p.sosTimer = Math.max(0, p.sosTimer - safeDt);
      if ((p.sosCooldown || 0) > 0) p.sosCooldown = Math.max(0, p.sosCooldown - safeDt);
      if ((p.rescueSkillCooldown || 0) > 0) p.rescueSkillCooldown = Math.max(0, p.rescueSkillCooldown - safeDt);
      if ((p.supporterSparkCooldown || 0) > 0) p.supporterSparkCooldown = Math.max(0, p.supporterSparkCooldown - safeDt);
      if (p.petStickerCooldown > 0) p.petStickerCooldown = Math.max(0, p.petStickerCooldown - safeDt);
      if (p.botAttackCooldown > 0) p.botAttackCooldown = Math.max(0, p.botAttackCooldown - safeDt);

      // Tick 3-tier Skill cooldowns & auto-rearm Passive Bubble Shield once ready!
      for (let k = 0; k < 2; k++) {
        if (p.skillCooldowns[k] > 0) {
          p.skillCooldowns[k] = Math.max(0, p.skillCooldowns[k] - safeDt);
          if (
            p.skillCooldowns[k] === 0 &&
            p.skills[k] === 'bubble_shield' &&
            !p.board.bubbleShield &&
            !p.ko &&
            !match.pureClassic &&
            !match.isSkillLab
          ) {
            p.board.bubbleShield = true;
            p.board.bubbleExpandTimer = 0.48;
            p.board.bubbleExpandMax = 0.48;
            triggerCheer(p, 'Shield Ready!', { hop: true, duration: 1.5 });
          }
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

      if ((p.board.tempBubbleTimer || 0) > 0) {
        p.board.tempBubbleTimer = Math.max(0, p.board.tempBubbleTimer - safeDt);
        if (p.board.tempBubbleTimer === 0) {
          const hasReadyPassive = Array.isArray(p.skills) && p.skills.some((sid, idx) => sid === 'bubble_shield' && (p.skillCooldowns[idx] || 0) <= 0);
          if (!hasReadyPassive) p.board.bubbleShield = false;
        }
      }
      if (p.ko || p.isRemote) continue;
      if (isPlayerFrozenByCutIn(match, p.id)) continue;
      // Decay buffered input TTLs and flush as soon as piece is active & hit-pause ends
      if (p.board.inputBuffer && p.board.inputBuffer.length) {
        for (let bIdx = p.board.inputBuffer.length - 1; bIdx >= 0; bIdx--) {
          p.board.inputBuffer[bIdx].ttl -= safeDt;
          if (p.board.inputBuffer[bIdx].ttl <= 0) p.board.inputBuffer.splice(bIdx, 1);
        }
        flushInputBuffer(match, p);
      }
      const soft = !!(softDropMap && softDropMap[p.id]);
      const res = B.stepBoard(p.board, safeDt, soft);
      if (res && res.bombBlasted) {
        pushEvent(match, { type: 'bomb_blast', playerId: p.id, count: res.bombBlastedCount || 0 });
      }
      if (res && res.locked) {
        processLockResult(match, p, res);
      }
      flushInputBuffer(match, p);
      if (match.status !== 'playing') break;
    }

    // Co-op Boss: tick hit wobble, impact flash, attack pose, cast pop-out showcase, speech bubble, Starlight Zone, and Boss moves
    if (match.status === 'playing' && match.mode === 'coop_boss' && match.boss && !match.boss.defeated) {
      const boss = match.boss;
      if (boss.hitTimer > 0) boss.hitTimer = Math.max(0, boss.hitTimer - safeDt);
      if ((boss.impactFlashTimer || 0) > 0) boss.impactFlashTimer = Math.max(0, boss.impactFlashTimer - safeDt);
      if (boss.attackPoseTimer > 0) boss.attackPoseTimer = Math.max(0, boss.attackPoseTimer - safeDt);
      if (boss.bubbleTimer > 0) {
        boss.bubbleTimer = Math.max(0, boss.bubbleTimer - safeDt);
        if (boss.bubbleTimer === 0) boss.bubbleText = '';
      }
      if ((match.starlightZoneTimer || 0) > 0) {
        match.starlightZoneTimer = Math.max(0, match.starlightZoneTimer - safeDt);
        if (match.starlightZoneTimer === 0) {
          match.starlightMeter = 0;
          for (let i = 0; i < match.players.length; i++) {
            match.players[i].board.starlightSpeedMult = 1.0;
          }
        }
      }
      if ((boss.castShowcaseTimer || 0) > 0) {
        boss.castShowcaseTimer = Math.max(0, boss.castShowcaseTimer - safeDt);
        if (boss.castShowcaseTimer === 0) {
          // Cast Pop-Out finished! Now hurl random blocks & land the Boss skill effect!
          const bCfg = C.BOSS_CONFIG[boss.bossId || 'slime_king'] || C.BOSS_CONFIG.slime_king;
          const standing = getStandingPlayers(match);
          const move = boss.pendingCastMove || boss.nextMove || bCfg.moves[0];
          boss.pendingCastMove = null;
          const rows = boss.weakenedNextWave ? 1 : 2;
          boss.weakenedNextWave = false;
          boss.attackPoseTimer = 1.05;
          const blockPalette = ['#ff7597', '#ffad47', '#ffe052', '#6ce077', '#4fd2ff', '#c27dff'];
          for (let i = 0; i < standing.length; i++) {
            const tp = standing[i];
            if (tp.isRemote) continue;
            const isKid = tp.difficulty === 'kid';
            // Boss visibly throws 3 tumbling random blocks onto each player's board!
            for (let bIdx = 0; bIdx < 3; bIdx++) {
              const randCol = blockPalette[Math.floor(match.rng() * blockPalette.length)];
              spawnSpellArc(match, 'boss', tp.id, {
                icon: move.icon,
                colour: move.throwColour || boss.accent || '#4de6c8',
                blockColour: randCol,
                kind: 'boss_thrown_block',
                rot: match.rng() * Math.PI * 2,
                vrot: (match.rng() < 0.5 ? -1 : 1) * (8 + match.rng() * 7),
                spread: (bIdx - 1) * 34,
                leadDelay: bIdx * 0.065,
                duration: 0.54,
              });
            }
            spawnSpellArc(match, 'boss', tp.id, {
              icon: move.icon,
              colour: move.throwColour || boss.accent || '#4de6c8',
              label: move.name,
              kind: 'slime_blob',
              duration: 0.58,
            });
            // Non-garbage specialty Boss moves first check Bubble Shield / Rescue Immunity cleanly
            const isPureSpecial = move.id === 'snowball_freeze' || move.id === 'icicle_tumble'
              || move.id === 'giggle_spores' || move.id === 'bouncy_caps' || move.id === 'mega_toad_hop';
            if (isPureSpecial) {
              if (tp.board.rescueImmunityTimer > 0) continue;
              if (tp.board.bubbleShield) {
                consumeBubbleShield(match, tp, 'boss', { kind: 'boss_attack' });
                continue;
              }
              markTargetHit(tp);
              tp.board.thumpTimer = C.BOARD_THUMP_SEC;
              tp.board.joltTimer = 0.34;
              tp.board.joltMax = 0.34;
              if (move.id === 'snowball_freeze') {
                B.applyFrostLockImpact(tp.board, isKid);
                tp.board.frostLockDrops = isKid ? 1 : 2;
              } else if (move.id === 'icicle_tumble') {
                tp.board.mysteryRibbonRemaining = isKid ? 1 : 2;
                tp.board.mysteryRibbonKid = isKid;
                tp.board.mysteryRibbonPopTimer = 0.58;
                tp.board.mysteryRibbonPopMax = 0.58;
              } else if (move.id === 'giggle_spores') {
                B.applyGiggleTwist(tp.board, isKid);
              } else if (move.id === 'bouncy_caps') {
                B.applyRowScrambler(tp.board, isKid);
              } else if (move.id === 'mega_toad_hop') {
                B.applyRowScrambler(tp.board, isKid);
                const corner = match.rng() < 0.5 ? 'left' : 'right';
                B.applySlimeSplatImpact(tp.board, true, corner);
              }
              continue;
            }
            if (tp.board.rescueImmunityTimer > 0) continue;
            if (tp.board.bubbleShield) {
              consumeBubbleShield(match, tp, 'boss', { kind: 'boss_attack' });
              continue;
            }
            const qRows = (move.id === 'slime_drop' || move.id === 'crown_bounce' || move.id === 'blizzard_roar') ? 1 : rows;
            const res = B.queueGarbage(tp.board, qRows, { fromId: 'boss', style: boss.bossId === 'frost_yeti' ? 'frost' : 'slime' });
            if (res.blockedByShield) {
              consumeBubbleShield(match, tp, 'boss', { kind: 'boss_attack' });
            } else {
              markTargetHit(tp);
              tp.board.thumpTimer = C.BOARD_THUMP_SEC;
              tp.board.joltTimer = 0.36;
              tp.board.joltMax = 0.36;
              if ((move.id === 'slime_drop' || move.id === 'crown_bounce') && tp.board.rescueImmunityTimer <= 0) {
                const corner = match.rng() < 0.5 ? 'left' : 'right';
                B.applySlimeSplatImpact(tp.board, isKid, corner, isKid ? 1 : 2);
              } else if (move.id === 'blizzard_roar' && tp.board.rescueImmunityTimer <= 0) {
                B.applyFrostLockImpact(tp.board, isKid);
                tp.board.frostLockDrops = isKid ? 1 : 2;
              }
            }
          }
          pushEvent(match, { type: 'boss_attack', moveId: move.id, moveName: move.name });
          const movePool = (boss.phase === 2 && bCfg.phase2Move)
            ? bCfg.moves.concat([bCfg.phase2Move])
            : bCfg.moves;
          boss.nextMoveIdx = (boss.nextMoveIdx + 1) % movePool.length;
          boss.nextMove = movePool[boss.nextMoveIdx];
          boss.attackTimer = boss.attackIntervalSec || bCfg.attackIntervalSec;
          boss.attackCounterProgress = 0;
        }
      } else if (boss.telegraphTimer > 0) {
        boss.telegraphTimer = Math.max(0, boss.telegraphTimer - safeDt);
        if (boss.telegraphTimer === 0) {
          // Stage 1: Pop out dramatic Boss Skill Casting animation on ALL players' screens!
          const bCfg = C.BOSS_CONFIG[boss.bossId || 'slime_king'] || C.BOSS_CONFIG.slime_king;
          const standing = getStandingPlayers(match);
          const move = boss.nextMove || bCfg.moves[0];
          const castDur = C.BOSS_CAST_SHOWCASE_SEC || 1.15;
          boss.castShowcaseTimer = castDur;
          boss.pendingCastMove = move;
          boss.attackPoseTimer = castDur + 0.85;
          boss.bubbleText = `${move.icon || '⚡'} ${move.name}`;
          boss.bubbleTimer = castDur + 1.1;
          if (!match.pureClassic && match.cutIns) {
            match.cutIns.push({
              id: ++match.arcSeq,
              kind: 'boss_skill',
              bossId: boss.bossId || 'slime_king',
              bossName: boss.name || bCfg.name,
              bossBadge: bCfg.badge || '👑',
              moveId: move.id,
              bannerText: (move.name || 'BOSS SKILL!').toUpperCase(),
              subtitle: move.subtitle || 'Hurling random blocks!',
              icon: move.icon || '💥',
              colour: move.throwColour || boss.accent || '#4de6c8',
              casterId: 'boss',
              casterName: boss.name || bCfg.name,
              targetId: 'all',
              isOffensive: true,
              timer: 0,
              duration: castDur,
              frozenIds: standing.map((p) => p.id),
            });
            if (match.cutIns.length > 4) match.cutIns.shift();
          }
          pushEvent(match, { type: 'boss_cast_start', bossId: boss.bossId, moveId: move.id, moveName: move.name });
        }
      } else {
        boss.attackTimer = Math.max(0, boss.attackTimer - safeDt);
        if (boss.attackTimer === 0) {
          const standing = getStandingPlayers(match);
          boss.telegraphTimer = C.BOSS_CONFIG.slime_king.telegraphSec;
          boss.attackCounterNeed = Math.max(1, Math.min(3, Math.ceil(standing.length * 0.75)));
          boss.attackCounterProgress = 0;
          pushEvent(match, { type: 'boss_telegraph', moveName: boss.nextMove ? boss.nextMove.name : 'Slime Drop!' });
        }
      }
    }

    // Optional 30-Second Party Events (Versus & Co-op Boss, disabled in Pure Classic & Skill Lab)
    if (match.status === 'playing' && match.partyEventsEnabled && !match.isSkillLab && !match.pureClassic) {
      if (match.activePartyEvent) {
        match.activePartyEvent.timer = Math.max(0, match.activePartyEvent.timer - safeDt);
        if (match.activePartyEvent.timer === 0) {
          match.activePartyEvent = null;
          match.partyEventNextTimer = C.PARTY_EVENT_INTERVAL_SEC;
        }
      } else {
        match.partyEventNextTimer = Math.max(0, (match.partyEventNextTimer || C.PARTY_EVENT_INTERVAL_SEC) - safeDt);
        if (match.partyEventNextTimer === 0) {
          triggerPartyEvent(match);
        }
      }
    }

    if (match.teamComboCooldown) {
      if (match.teamComboCooldown.sun > 0) match.teamComboCooldown.sun = Math.max(0, match.teamComboCooldown.sun - safeDt);
      if (match.teamComboCooldown.moon > 0) match.teamComboCooldown.moon = Math.max(0, match.teamComboCooldown.moon - safeDt);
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
        if (match.isTeams) {
          const teamRanked = getTeamSummary(match);
          match.winningTeamId = teamRanked[0] ? teamRanked[0].teamId : 'sun';
        }
        const ranked = getStandings(match);
        match.status = 'finished';
        match.winnerId = ranked[0] ? ranked[0].id : null;
        pushEvent(match, { type: 'match_end', winnerId: match.winnerId, winningTeamId: match.winningTeamId || null, reason: 'timer' });
      }
    }
  }

  function devTriggerSkill(match, playerId, skillId, targetChoice) {
    if (!match || match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const p = getPlayer(match, playerId);
    const sk = C.SKILLS[skillId];
    if (!p || !sk) return { ok: false, reason: 'unknown_skill' };

    const castLead = C.CAST_FIRST_SEC || 0.24;
    const onSelf = targetChoice === 'self' || sk.target === 'self';

    p.petCastTimer = 0.52;
    p.petAtkTimer = Math.max(p.petAtkTimer || 0, 0.72);

    if (onSelf) {
      spawnSkillCutIn(match, p, skillId, p.id);
      if (skillId === 'star_sweep') {
        const res = B.applyStarSweep(p.board);
        triggerCheer(p, pick(C.CHEER_BUBBLES.selfSkill, match.rng), { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: res };
      }
      if (skillId === 'bubble_shield') {
        p.board.bubbleShield = true;
        p.board.bubbleExpandTimer = 0.56;
        p.board.bubbleExpandMax = 0.56;
        p.board.bubbleDomeFx = { timer: 0.82, maxTimer: 0.82 };
        if (B.triggerSkillImpactPunch) B.triggerSkillImpactPunch(p.board, '#5cd6ff', { hitStop: 0.04, jolt: 0.14 });
        triggerCheer(p, 'Bubble Shield!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: { shield: true } };
      }
      if (skillId === 'golden_drop') {
        B.applyGoldenDrop(p.board);
        triggerCheer(p, 'Golden 1×1!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: { helperQueued: true } };
      }
      if (skillId === 'rainbow_beam') {
        const res = B.applyRainbowBeam(p.board);
        triggerCheer(p, 'Rainbow Beam!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: res };
      }
      if (skillId === 'spark_bomb') {
        const res = B.applySparkBomb(p.board);
        triggerCheer(p, '💣 Spark Bomb!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: res };
      }
      if (skillId === 'magic_paintbrush') {
        const res = B.applyMagicPaintbrush(p.board);
        triggerCheer(p, '🖌️ Rainbow Paint!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: res };
      }
      if (skillId === 'dragon_blast') {
        B.applyDragonBlastImpact(p.board);
        if (match.isSkillLab) {
          const gRes = B.queueGarbage(p.board, 2, { fromId: 'lab_skill', style: 'dragon' });
          if (gRes.blockedByShield) {
            p.shieldPopTimer = 0.85;
            triggerCheer(p, pick(C.CHEER_BUBBLES.blocked, match.rng), { hop: true });
          } else {
            for (let gi = 0; gi < p.board.pendingGarbage.length; gi++) p.board.pendingGarbage[gi].timer = 0;
            const applied = B.applyPendingGarbage(p.board);
            if (applied && applied.toppedOut) handlePlayerTopOut(match, p.id);
          }
        }
        p.board.garbageRiseTimer = 0.36;
        p.board.garbageRiseMax = 0.36;
        p.board.garbageRiseRows = 2;
        p.board.garbageRiseStyle = 'dragon';
        markTargetHit(p);
        triggerCheer(p, '🔥 Dragon Blast!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: { selfPreview: true } };
      }
      if (skillId === 'thunder_zap') {
        if (p.board.bubbleShield) {
          consumeBubbleShield(match, p, 'lab_skill', { skillId });
          return { ok: true, skillId, targetId: p.id, effect: { blockedByShield: true } };
        }
        const tRes = B.applyThunderZapImpact(p.board, false);
        markTargetHit(p);
        triggerCheer(p, '⚡ Thunder Zap!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: Object.assign({ selfPreview: true }, tRes) };
      }
      if (skillId === 'frost_lock') {
        if (p.board.bubbleShield) {
          consumeBubbleShield(match, p, 'lab_skill', { skillId });
          return { ok: true, skillId, targetId: p.id, effect: { blockedByShield: true } };
        }
        const fRes = B.applyFrostLockImpact(p.board, false);
        markTargetHit(p);
        triggerCheer(p, '❄️ Frost Lock!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: Object.assign({ selfPreview: true }, fRes) };
      }
      if (skillId === 'slime_splat') {
        if (p.board.bubbleShield) {
          consumeBubbleShield(match, p, 'lab_skill', { skillId });
          return { ok: true, skillId, targetId: p.id, effect: { blockedByShield: true } };
        }
        const corner = match.rng() < 0.5 ? 'left' : 'right';
        const sRes = B.applySlimeSplatImpact(p.board, false, corner);
        markTargetHit(p);
        triggerCheer(p, '🫧 Slime Splat!', { hop: true, attack: true });
        return { ok: true, skillId, targetId: p.id, effect: Object.assign({ selfPreview: true }, sRes) };
      }
      // Future-proof fallback for any newly added Skill in constants.js
      if (B.triggerSkillImpactPunch) B.triggerSkillImpactPunch(p.board, sk.colour || '#ffd94a', { hitStop: 0.04, jolt: 0.16 });
      triggerCheer(p, `${sk.icon || '✨'} ${sk.name}!`, { hop: true, attack: true });
      return { ok: true, skillId, targetId: p.id, effect: { generic: true } };
    }

    // Target Rival (or Slime King in Co-op Boss)
    if (match.mode === 'coop_boss' && match.boss && !match.boss.defeated) {
      triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
      spawnSkillCutIn(match, p, skillId, 'boss');
      const dmg = (skillId === 'dragon_blast' || skillId === 'thunder_zap') ? 12 : 8;
      if (skillId === 'frost_lock') match.boss.attackTimer += 4.0;
      if (skillId === 'slime_splat') match.boss.weakenedNextWave = true;
      const bossRes = dealBossDamage(match, p, dmg, { icon: sk.icon, colour: sk.colour });
      pushEvent(match, { type: 'skill', playerId: p.id, skillId, targetId: 'boss', damage: bossRes.dealt });
      return { ok: true, skillId, targetId: 'boss', effect: bossRes };
    }

    const targetId = resolveTargetId(match, p.id);
    const target = getPlayer(match, targetId);
    if (!target) return { ok: false, reason: 'no_target' };

    const isKid = target.difficulty === 'kid';
    triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
    spawnSkillCutIn(match, p, skillId, target.id);

    if (skillId === 'dragon_blast') {
      const r = deliverGarbageAttack(match, p, target.id, 2, '🔥 Dragon!', sk.icon, sk.colour, { style: 'dragon', isSkillOrb: true });
      if (match.spellArcs.length) match.spellArcs[match.spellArcs.length - 1].timer = -castLead;
      if (!r.blocked && target.board.rescueImmunityTimer <= 0) B.applyDragonBlastImpact(target.board);
      return { ok: true, skillId, targetId: target.id, effect: r };
    }
    if (skillId === 'thunder_zap') {
      spawnSpellArc(match, p.id, target.id, { icon: sk.icon, colour: sk.colour, label: sk.shortName || sk.name, castLead, isSkillOrb: true });
      const tRes = B.applyThunderZapImpact(target.board, isKid);
      target.lastAttackerId = p.id;
      markTargetHit(target);
      return { ok: true, skillId, targetId: target.id, effect: tRes };
    }

    spawnSpellArc(match, p.id, target.id, { icon: sk.icon, colour: sk.colour, label: sk.shortName || sk.name, castLead, isSkillOrb: true });
    if (skillId === 'frost_lock') {
      B.applyFrostLockImpact(target.board, isKid);
    } else if (skillId === 'slime_splat') {
      const corner = match.rng() < 0.5 ? 'left' : 'right';
      B.applySlimeSplatImpact(target.board, isKid, corner);
    }
    target.lastAttackerId = p.id;
    markTargetHit(target);
    return { ok: true, skillId, targetId: target.id, effect: { applied: true } };
  }

  function devTriggerTrick(match, playerId, trickId, targetChoice, forceKidVariant) {
    if (!match || match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const p = getPlayer(match, playerId);
    const trick = C.TRICKS[trickId];
    if (!p || !trick) return { ok: false, reason: 'unknown_trick' };

    const onSelf = targetChoice === 'self' || trickId === 'magnet_fix';
    if (trickId === 'magnet_fix') {
      const target = onSelf ? p : (getPlayer(match, resolveTargetId(match, p.id)) || p);
      const res = B.applyMagnetFix(target.board);
      triggerCheer(p, 'Magnet tidy!', { hop: true });
      return { ok: true, trickId, targetId: target.id, effect: res };
    }

    if (!onSelf && match.mode === 'coop_boss' && match.boss && !match.boss.defeated) {
      const dmg = Math.max(4, Math.round((trick.cost || 5) * 1.4));
      triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
      const bossRes = dealBossDamage(match, p, dmg, { icon: trick.icon, colour: trick.colour });
      return { ok: true, trickId, targetId: 'boss', effect: bossRes };
    }

    const target = onSelf ? p : getPlayer(match, resolveTargetId(match, p.id));
    if (!target) return { ok: false, reason: 'no_target' };
    const isKid = forceKidVariant != null ? !!forceKidVariant : target.difficulty === 'kid';

    if (!onSelf) {
      triggerCheer(p, pick(C.CHEER_BUBBLES.cast, match.rng), { attack: true, hop: true });
      spawnSpellArc(match, p.id, target.id, { icon: trick.icon, colour: trick.colour, label: trick.shortName || trick.name });
    } else {
      triggerCheer(p, `${trick.icon || '✨'} ${trick.name}!`, { hop: true });
    }

    let effect = {};
    if (trickId === 'giggle_twist') {
      effect = B.applyGiggleTwist(target.board, isKid);
    } else if (trickId === 'mystery_ribbon') {
      target.board.mysteryRibbonRemaining = isKid ? 1 : 2;
      target.board.mysteryRibbonKid = isKid;
      target.board.mysteryRibbonPopTimer = 0.58;
      target.board.mysteryRibbonPopMax = 0.58;
      effect = { wrapped: target.board.mysteryRibbonRemaining, clue: isKid };
    } else if (trickId === 'row_scrambler') {
      effect = B.applyRowScrambler(target.board, isKid);
    } else if (trickId === 'mirror_flip') {
      target.board.mirrorSheenTimer = 0.65;
      target.board.mirrorSheenMax = 0.65;
      target.board.mirrorSheenKid = isKid;
      if (isKid) {
        target.board.rainbowWaveTimer = 4.0;
        effect = { rainbowWave: true };
      } else {
        target.board.mirrorFlipTimer = 5.0;
        target.board.mirrorFlipIntroTimer = 0.62;
        target.board.mirrorFlipIntroMax = 0.62;
        effect = { mirrored: true };
      }
    } else {
      if (B.triggerSkillImpactPunch) B.triggerSkillImpactPunch(target.board, trick.colour || '#ff8ad4', { hitStop: 0.03, jolt: 0.14 });
      effect = { generic: true };
    }

    markTargetHit(target);
    return { ok: true, trickId, targetId: target.id, isKid, effect };
  }

  function devRotateTrickShop(match, playerId) {
    if (!match) return { ok: false };
    const p = getPlayer(match, playerId);
    if (!p || !Array.isArray(p.trickSlots)) return { ok: false };
    for (let s = 0; s < p.trickSlots.length; s++) {
      const slot = p.trickSlots[s];
      slot.cooldown = 0;
      slot.trickId = pickNextTrickForSlot(p.trickSlots, s, match.rng);
      slot.pendingNextId = null;
      slot.rotateTimer = C.TRICK_ROTATE_SEC;
      slot.rotateSeq = (slot.rotateSeq || 0) + 1;
    }
    return { ok: true, slots: p.trickSlots.map((sl) => sl.trickId) };
  }

  function devTriggerBossAttack(match, moveId) {
    if (!match || match.mode !== 'coop_boss' || !match.boss || match.boss.defeated || match.status !== 'playing') {
      return { ok: false, reason: 'not_boss_mode' };
    }
    const moves = (C.BOSS_CONFIG.slime_king && C.BOSS_CONFIG.slime_king.moves) || [];
    if (moveId) {
      const found = moves.find((m) => m.id === moveId);
      if (found) match.boss.nextMove = found;
    }
    match.boss.telegraphTimer = 0.02;
    stepMatch(match, 0.05);
    return { ok: true, move: match.boss.nextMove ? match.boss.nextMove.id : null };
  }

  function devTriggerHeartRescue(match, playerId) {
    if (!match || match.status !== 'playing') return { ok: false };
    const p = getPlayer(match, playerId);
    if (!p || p.ko) return { ok: false };
    if (match.mode === 'coop_boss') {
      if ((match.teamHearts || 0) <= 0) match.teamHearts = 1;
    } else if (match.mode === 'heart_rescue') {
      if ((p.hearts || 0) <= 0) p.hearts = 1;
    } else {
      // Classic Knockout: demonstrate half-board rescue safely without ending match
      p.rescueFlashTimer = 1.1;
      B.applyRescueClear(p.board);
      triggerCheer(p, 'Fresh start!', { hop: true, duration: 2.3 });
      return { ok: true, rescued: true };
    }
    return Object.assign({ ok: true }, handlePlayerTopOut(match, p.id));
  }

  function devTriggerSunsetFever(match) {
    if (!match || match.status !== 'playing' || match.mode === 'coop_boss') return { ok: false, reason: 'versus_only' };
    match.timerRemaining = Math.min(match.timerRemaining || C.SUNSET_FEVER_SEC, C.SUNSET_FEVER_SEC);
    match.sunsetFever = true;
    match.sunsetBannerTimer = 4.0;
    for (let i = 0; i < match.players.length; i++) {
      match.players[i].board.sunsetSpeedMult = 0.86;
    }
    pushEvent(match, { type: 'sunset_fever' });
    return { ok: true };
  }

  function devResetLabStack(match, playerId, rows) {
    if (!match || match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const p = getPlayer(match, playerId);
    if (!p || !p.board) return { ok: false, reason: 'no_player' };
    return B.resetLabBoard(p.board, rows || 5);
  }

  function devSendTestHit(match, playerId, rows) {
    if (!match || match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const p = getPlayer(match, playerId);
    if (!p || !p.board) return { ok: false, reason: 'no_player' };
    const count = Math.max(1, Math.min(4, rows || 2));
    const res = B.queueGarbage(p.board, count, { fromId: 'lab_test' });
    if (res.blockedByShield) {
      consumeBubbleShield(match, p, 'lab_test', { kind: 'lab_test' });
      return { ok: true, blockedByShield: true, appliedRows: 0 };
    }
    for (let gi = 0; gi < p.board.pendingGarbage.length; gi++) p.board.pendingGarbage[gi].timer = 0;
    const applied = B.applyPendingGarbage(p.board);
    p.board.thumpTimer = C.BOARD_THUMP_SEC;
    p.board.joltTimer = 0.34;
    p.board.joltMax = 0.34;
    markTargetHit(p);
    if (applied && applied.toppedOut) {
      handlePlayerTopOut(match, p.id);
    }
    return { ok: true, blockedByShield: false, appliedRows: (applied && applied.added) || res.queued || count };
  }

  function devClearBottomLine(match, playerId) {
    if (!match || match.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const p = getPlayer(match, playerId);
    if (!p || !p.board) return { ok: false, reason: 'no_player' };
    const res = B.clearBottomLineForLab(p.board);
    if (res.ok && res.slimeWashed > 0) {
      triggerCheer(p, 'Slime Washed!', { hop: true });
    }
    return res;
  }

  function computeMatchAwards(match) {
    const out = {};
    if (!match || !Array.isArray(match.players) || !match.players.length) return out;
    const players = match.players;
    const assigned = new Set();

    const pickWinner = (scoreFn) => {
      let bestP = null;
      let bestVal = 0;
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (assigned.has(p.id)) continue;
        const val = scoreFn(p);
        if (val > bestVal) {
          bestVal = val;
          bestP = p;
        }
      }
      return bestP;
    };

    const categories = [
      {
        award: { icon: '👑', title: 'Boss Buster' },
        score: (p) => (match.mode === 'coop_boss' ? (p.bossDamage || 0) : 0),
      },
      {
        award: { icon: '✨', title: 'Starlight Sweeper' },
        score: (p) => ((p.stats && p.stats.allClears) || 0) * 100
          + ((p.stats && p.stats.starlightClears) || 0) * 20
          + ((p.board && p.board.linesClearedTotal >= 4) ? p.board.linesClearedTotal : 0),
      },
      {
        award: { icon: '🛡️', title: 'Bubble Hero' },
        score: (p) => (p.stats && p.stats.shieldsBlocked) || 0,
      },
      {
        award: { icon: '🎭', title: 'Cheeky Trickster' },
        score: (p) => (p.stats && p.stats.tricksBought) || 0,
      },
      {
        award: { icon: '🔥', title: 'Combo Wiz' },
        score: (p) => ((p.stats && p.stats.backToBacks) || 0) * 10
          + (((p.stats && p.stats.maxCombo) || 0) >= 2 ? p.stats.maxCombo : 0),
      },
      {
        award: { icon: '💖', title: 'Comeback Star' },
        score: (p) => (p.rescuesUsed || 0) * 4 + (p.heartsLost || 0),
      },
    ];

    for (let c = 0; c < categories.length; c++) {
      const winner = pickWinner(categories[c].score);
      if (winner) {
        out[winner.id] = Object.assign({}, categories[c].award);
        assigned.add(winner.id);
      }
    }

    const fallbacks = [
      { icon: '🧱', title: 'Tidy Builder' },
      { icon: '🌟', title: 'Sunny Spirit' },
      { icon: '💛', title: 'Cosy Star' },
      { icon: '🍀', title: 'Lucky Charm' },
    ];
    let fbIdx = 0;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!out[p.id]) {
        out[p.id] = Object.assign({}, fallbacks[fbIdx % fallbacks.length]);
        fbIdx++;
      }
    }
    return out;
  }

  return {
    createMatch,
    getPlayer,
    getStandingPlayers,
    getStandings,
    getTeamSummary,
    computeMatchAwards,
    setTargetMode,
    cycleTargetMode,
    setManualTarget,
    resolveTargetId,
    handlePlayerTopOut,
    applyPlayerAction,
    useSkill,
    buyTrick,
    applyIncomingPower,
    tossTeammateHelper,
    callForHelp,
    rescueTeammate,
    usePetUltimate,
    getDefaultCheerTarget,
    tapSidelineCheer,
    sendSupporterSticker,
    sendPetSticker,
    stepMatch,
    resetForRematch,
    spawnSpellArc,
    triggerCheer,
    getTrickCost,
    isPlayerFrozenByCutIn,
    spawnSkillCutIn,
    triggerPartyEvent,
    dealBossDamage,
    advanceStarlightMeter,
    devTriggerSkill,
    devTriggerTrick,
    devRotateTrickShop,
    devTriggerBossAttack,
    devTriggerHeartRescue,
    devTriggerSunsetFever,
    devResetLabStack,
    devSendTestHit,
    devClearBottomLine,
  };
});
