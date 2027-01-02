/* js/main.js — Starlight Blocks v1 Application Bootstrap, Game Loop, Touch/Keyboard Input & Test Hooks */
(function () {
  'use strict';

  const C = window.StarlightBlocksConstants;
  const A = window.StarlightBlocksAudio;
  const B = window.StarlightBlocksBoard;
  const M = window.StarlightBlocksMatch;
  const Bot = window.StarlightBlocksBot;
  const Net = window.StarlightBlocksNet;
  const R = window.StarlightBlocksRenderer;
  const UIMod = window.StarlightBlocksUI;
  const DevToolsMod = window.StarlightBlocksDevTools;

  let assets = {};
  let prefs = null;
  let lobbyMode = 'bots'; // 'bots' | 'room'
  let roomCtrl = null;
  let roomState = null;

  let match = null;
  let localPlayerId = 'p1';
  let botControllers = [];
  let isPaused = false;
  let victoryShown = false;
  let victoryOpenedAt = 0;
  let lastFrameTs = 0;
  let elapsedRenderSec = 0;
  let snapshotAccum = 0;
  let lastSeenEventSeq = 0;
  let lastCountdownStep = -1;
  let softDropHeld = false;
  let lastSkillReplaceInfo = null; // Bug 4: { oldName, newName, newId }

  // Automatic Quality Scaler state (when prefs.qualityMode === 'auto')
  const autoQuality = {
    highFrames: 0,
    lowFrames: 0,
    lastCheckTs: 0,
    warmupUntilTs: 0,
  };

  function applyEffectiveQuality(level) {
    if (R && R.setQuality) R.setQuality(level);
    if (prefs) ui.applyComfortClasses(prefs, match ? match.arena : null);
  }

  function stepAutoQualityScaler(ts, rawDeltaMs, workMs) {
    if (!prefs || (prefs.qualityMode || 'auto') !== 'auto') return;
    if (isPaused || document.hidden) return;
    if (ts < (autoQuality.warmupUntilTs || 0)) return;
    if (ts - autoQuality.lastCheckTs < 250) return;
    autoQuality.lastCheckTs = ts;
    const samples = perfState.samples;
    const works = perfState.workSamples;
    if (samples.length < 24) return;
    let sumF = 0;
    let sumW = 0;
    let validN = 0;
    const take = Math.min(30, samples.length);
    for (let i = samples.length - take; i < samples.length; i++) {
      // Ignore tab-switch / modal resume spikes (> 120ms) so desktop never falsely drops to Low
      if (samples[i] > 120) continue;
      sumF += samples[i];
      sumW += works[i] || 0;
      validN++;
    }
    if (validN < 16) return;
    const avgF = sumF / validN;
    const avgW = sumW / validN;
    const cur = R.getQuality ? R.getQuality() : 'high';

    // Only downgrade under real sustained GPU/CPU stress (never on healthy 60Hz desktop ~16.7ms / 2-4ms work)
    if ((avgF > 28 && avgW > 10) || avgF > 36) {
      autoQuality.highFrames += 1;
      autoQuality.lowFrames = 0;
      if (autoQuality.highFrames >= 10) {
        autoQuality.highFrames = 0;
        if (cur === 'high') applyEffectiveQuality('medium');
        else if (cur === 'medium') applyEffectiveQuality('low');
      }
    } else if (avgF <= 18.5 && avgW < 8) {
      // Allow clean recovery on both 60Hz (16.67ms) and 120Hz (8.33ms) displays!
      autoQuality.lowFrames += 1;
      autoQuality.highFrames = 0;
      if (autoQuality.lowFrames >= 12) {
        autoQuality.lowFrames = 0;
        if (cur === 'low') applyEffectiveQuality('medium');
        else if (cur === 'medium') applyEffectiveQuality('high');
      }
    } else {
      autoQuality.highFrames = Math.max(0, autoQuality.highFrames - 1);
    }
  }

  // Performance profiler & toggleable overlay (?perf=1 or Ctrl+Shift+P)
  const perfState = {
    visible: /(?:^|[?&])perf=1(?:&|$)/.test(window.location.search || ''),
    samples: [],
    workSamples: [],
    longTasks: 0,
    longTaskObserverCount: 0,
    peakParticles: 0,
    lastParticles: 0,
    lastOverlayUpdate: 0,
    recording: false,
    recFrames: [],
    recWork: [],
    recLongTasks: 0,
    recPeakParticles: 0,
    rafUncapped: true,
  };

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const po = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        for (let i = 0; i < entries.length; i++) {
          if (entries[i].duration > 50) {
            perfState.longTaskObserverCount += 1;
            perfState.longTasks += 1;
            if (perfState.recording) perfState.recLongTasks += 1;
          }
        }
      });
      po.observe({ entryTypes: ['longtask'] });
    } catch (_) {}
  }

  function countActiveParticles() {
    if (!match) return 0;
    let total = 0;
    if (match.impactBursts) total += match.impactBursts.length * 8;
    if (match.flyingCoins) total += match.flyingCoins.length;
    if (match.spellArcs) total += match.spellArcs.length * 4;
    if (match.boss && match.boss.splashFx) total += match.boss.splashFx.length * 6;
    if (match.boss && match.boss.popups) total += match.boss.popups.length;
    if (match.boss && match.boss.victoryConfetti) total += match.boss.victoryConfetti.length;
    for (let i = 0; i < match.players.length; i++) {
      const b = match.players[i].board;
      if (!b) continue;
      if (b.peelingRows) total += b.peelingRows.length * 10;
      if (b.lineConfetti) total += b.lineConfetti.length;
      if (b.hardDropDust) total += b.hardDropDust.length;
      if (b.flyingBlocks) total += b.flyingBlocks.length;
      if (b.slimeSplashFx) total += b.slimeSplashFx.length;
      if (b.paintChainFx) total += b.paintChainFx.length * 6;
      if (b.bombBlastFx) total += b.bombBlastFx.length * 10;
      if (b.starSweepFx && b.starSweepFx.blocks) total += b.starSweepFx.blocks.length;
    }
    if (R.getActiveParticleCount) total += R.getActiveParticleCount();
    return total;
  }

  function getPerfSnapshot(useRecording) {
    const frames = useRecording ? perfState.recFrames : perfState.samples;
    const works = useRecording ? perfState.recWork : perfState.workSamples;
    const n = frames.length;
    let sumF = 0;
    let maxF = 0;
    let over50 = 0;
    for (let i = 0; i < n; i++) {
      const f = frames[i];
      sumF += f;
      if (f > maxF) maxF = f;
      if (f > 50) over50 += 1;
    }
    let sumW = 0;
    let maxW = 0;
    for (let i = 0; i < works.length; i++) {
      const w = works[i];
      sumW += w;
      if (w > maxW) maxW = w;
    }
    const avgFrameMs = n ? sumF / n : 16.67;
    const fps = avgFrameMs > 0 ? Math.min(240, 1000 / avgFrameMs) : 0;
    const mainC = document.getElementById('mainBoardCanvas');
    const bgC = document.getElementById('meadowBackdropCanvas');
    return {
      frames: n,
      fps: Number(fps.toFixed(1)),
      avgFrameMs: Number(avgFrameMs.toFixed(2)),
      worstFrameMs: Number(maxF.toFixed(2)),
      avgWorkMs: Number((works.length ? sumW / works.length : 0).toFixed(2)),
      worstWorkMs: Number(maxW.toFixed(2)),
      longTasksOver50ms: useRecording ? Math.max(perfState.recLongTasks, over50) : Math.max(perfState.longTasks, over50),
      activeParticles: perfState.lastParticles,
      peakParticles: useRecording ? perfState.recPeakParticles : perfState.peakParticles,
      canvasSize: mainC ? `${mainC.width}x${mainC.height} (css ${Math.round(mainC.clientWidth)}x${Math.round(mainC.clientHeight)})` : 'none',
      backdropSize: bgC ? `${bgC.width}x${bgC.height}` : 'none',
      dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
      rafUncapped: perfState.rafUncapped,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    };
  }

  function updatePerfOverlay(ts) {
    const node = document.getElementById('perfOverlay');
    if (!node) return;
    if (!perfState.visible) {
      if (!node.classList.contains('hidden')) node.classList.add('hidden');
      return;
    }
    if (node.classList.contains('hidden')) node.classList.remove('hidden');
    if (ts - perfState.lastOverlayUpdate < 200) return;
    perfState.lastOverlayUpdate = ts;
    const s = getPerfSnapshot(false);
    node.textContent =
      `FPS: ${s.fps} (rAF uncapped)\n` +
      `Frame: avg ${s.avgFrameMs}ms | worst ${s.worstFrameMs}ms\n` +
      `Work:  avg ${s.avgWorkMs}ms | worst ${s.worstWorkMs}ms\n` +
      `>50ms tasks: ${s.longTasksOver50ms} | Particles: ${s.activeParticles}\n` +
      `Board: ${s.canvasSize} | DPR: ${s.dpr}`;
  }

  // DAS auto-repeat timers for smooth touch & keyboard movement
  const repeatTimers = new Map();

  function clearRepeat(key) {
    const entry = repeatTimers.get(key);
    if (!entry) return;
    if (entry.timeout) clearTimeout(entry.timeout);
    if (entry.interval) clearInterval(entry.interval);
    repeatTimers.delete(key);
  }

  function clearAllRepeats() {
    Array.from(repeatTimers.keys()).forEach(clearRepeat);
    softDropHeld = false;
  }

  function startKeyRepeat(action) {
    const key = `kb_${action}`;
    if (repeatTimers.has(key)) return;
    if (action === 'left') clearRepeat('kb_right');
    else if (action === 'right') clearRepeat('kb_left');
    performAction(action);
    const timeout = setTimeout(() => {
      const interval = setInterval(() => {
        if (!match || isPaused || match.status !== 'playing') {
          clearRepeat(key);
          return;
        }
        performAction(action);
      }, 46);
      repeatTimers.set(key, { timeout: null, interval });
    }, 135);
    repeatTimers.set(key, { timeout, interval: null });
  }

  const ui = UIMod.createUI({
    onSelectPet(petId) {
      prefs.petId = petId;
      ui.savePrefs(prefs);
      if (A.playPetChirp) A.playPetChirp(petId);
      else A.playButton();
      syncRoomProfile();
      refreshLobby();
    },
    onSelectDifficulty(diff) {
      prefs.difficulty = diff;
      // Option A Relaxed Family Ladder: auto-default Solo lobby bots to Kid whenever player chooses Kid (still editable!)
      if (diff === 'kid' && Array.isArray(prefs.botConfigs)) {
        for (let i = 0; i < prefs.botConfigs.length; i++) {
          prefs.botConfigs[i].difficulty = 'kid';
        }
      }
      ui.savePrefs(prefs);
      A.playButton();
      syncRoomProfile();
      refreshLobby();
    },
    onToggleSkill(skillId) {
      const idx = prefs.skills.indexOf(skillId);
      lastSkillReplaceInfo = null;
      if (idx !== -1) {
        // Bug 4 Fix: Allow clicking any selected Skill to deselect it cleanly!
        prefs.skills.splice(idx, 1);
      } else {
        if (prefs.skills.length >= 2) {
          const oldId = prefs.skills.shift();
          const oldSk = C.SKILLS[oldId];
          const newSk = C.SKILLS[skillId];
          lastSkillReplaceInfo = {
            oldId,
            newId: skillId,
            oldName: oldSk ? oldSk.shortName : oldId,
            newName: newSk ? newSk.shortName : skillId,
          };
        }
        prefs.skills.push(skillId);
      }
      ui.savePrefs(prefs);
      A.playButton();
      syncRoomProfile();
      refreshLobby();
    },
    onBotDiffChange(idx, diff) {
      prefs.botConfigs[idx].difficulty = diff;
      ui.savePrefs(prefs);
      refreshLobby();
    },
    onBotPetChange(idx, petId) {
      if (prefs.botConfigs[idx] && C.PETS[petId]) {
        prefs.botConfigs[idx].petId = petId;
        ui.savePrefs(prefs);
        A.playButton();
        refreshLobby();
      }
    },
    onToggleBotTeam(idx) {
      // Keep balanced 2v2: local player is on Sun Team, so tapping any bot makes that bot your Sun partner!
      for (let i = 0; i < 3; i++) {
        if (prefs.botConfigs[i]) {
          prefs.botConfigs[i].teamId = (i === idx) ? 'sun' : 'moon';
        }
      }
      ui.savePrefs(prefs);
      A.playButton();
      refreshLobby();
    },
    onSelectArena(arenaId) {
      if (!C.ARENAS || !C.ARENAS[arenaId]) return;
      prefs.arena = arenaId;
      ui.savePrefs(prefs);
      A.playButton();
      if (roomCtrl && roomCtrl.isHost) roomCtrl.setArena(arenaId);
      refreshLobby();
    },
    onRoomRemoveBot(id) {
      if (roomCtrl && roomCtrl.isHost) roomCtrl.removeBot(id);
    },
    onBuyTrick(slotIdx) {
      triggerTrick(slotIdx);
    },
    onUseSkill(slotIdx) {
      triggerSkill(slotIdx);
    },
    onSendSticker(stickerId) {
      if (!match) return;
      const res = M.sendSupporterSticker(match, localPlayerId, stickerId);
      if (res.ok) {
        A.playButton();
        ui.showToast(`${res.sticker.icon} ${res.sticker.text}`);
        if (roomCtrl) roomCtrl.sendSticker(stickerId);
      }
    },
    onTossHelper(targetId) {
      if (!match || isPaused || match.status !== 'playing') return;
      if ((match.countdownTimer || 0) > 0.4) return;
      const res = M.tossTeammateHelper(match, localPlayerId, targetId);
      if (res.ok) {
        if (A.playSkillSfx) A.playSkillSfx('golden_drop');
        else A.playSkill();
        const tp = M.getPlayer(match, targetId);
        ui.showToast(`🎁 Tossed a Golden Helper to ${tp ? tp.name : 'teammate'}!`);
        if (roomCtrl) roomCtrl.sendActionEvent({ kind: 'helper_toss', targetId });
      } else if (res.reason === 'insufficient_coins') {
        ui.showToast(`🪙 Need ${Math.max(1, res.needed || 1)} more coins to toss a Helper!`);
      } else if (res.reason === 'cooldown') {
        ui.showToast(`⏳ Helper Toss ready in ${Math.ceil(res.remaining || 1)}s!`);
      }
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
    onCallForHelp() {
      triggerCallForHelp();
    },
    onUsePetUltimate() {
      triggerPetUltimate();
    },
    onRescueTeammate(targetId) {
      if (!match || isPaused || match.status !== 'playing') return;
      if ((match.countdownTimer || 0) > 0.4) return;
      if (!M.rescueTeammate) return;
      const res = M.rescueTeammate(match, localPlayerId, targetId);
      if (res.ok) {
        if (A.playTeamRescue) A.playTeamRescue();
        else A.playRescue();
        const tp = M.getPlayer(match, targetId);
        ui.showToast(`💖 Rescued ${tp ? tp.name : 'teammate'}! Cleared messy blocks + Shield!`);
        if (roomCtrl) roomCtrl.sendActionEvent({ kind: 'team_rescue', sourceId: localPlayerId, targetId });
      } else if (res.reason === 'cooldown') {
        ui.showToast(`⏳ Save skill ready in ${Math.ceil(res.remaining || 1)}s!`);
      }
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
    onCycleCheerTarget() {
      if (!match) return;
      const me = M.getPlayer(match, localPlayerId);
      const standing = M.getStandingPlayers(match);
      if (!me || !standing.length) return;
      // Order partner first in 2v2 so cycling always feels natural and team-first
      const ordered = match.isTeams && me.teamId
        ? standing.slice().sort((a, b) => ((b.teamId === me.teamId ? 1 : 0) - (a.teamId === me.teamId ? 1 : 0)))
        : standing;
      const curIdx = ordered.findIndex((p) => p.id === me.cheerTargetId);
      me.cheerTargetId = ordered[(curIdx + 1) % ordered.length].id;
      A.playButton();
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
    onTapCheerSpark() {
      if (!match) return;
      const me = M.getPlayer(match, localPlayerId);
      const res = M.tapSidelineCheer(match, localPlayerId, me ? me.cheerTargetId : null);
      if (res.ok) {
        if (res.sparked) {
          if (A.playPartyEvent) A.playPartyEvent();
          else A.playSkill();
          const tp = M.getPlayer(match, res.targetId);
          ui.showToast(res.helperQueued
            ? `💖 Cheer Spark! Gifted +2 coins & Helper to ${tp ? tp.name : 'team'}!`
            : `💖 Cheer Spark shower for ${tp ? tp.name : 'family'}!`);
          if (roomCtrl) roomCtrl.sendActionEvent({ kind: 'cheer_spark', targetId: res.targetId });
        } else {
          A.playButton();
        }
      }
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
    onSendPetSticker(stickerId) {
      if (!match) return;
      const res = M.sendPetSticker(match, localPlayerId, stickerId);
      if (res.ok) {
        A.playButton();
        if (roomCtrl) roomCtrl.sendSticker(`pet:${stickerId}`);
      }
    },
    onTapRival(rivalId) {
      if (!match || isPaused || match.status !== 'playing') return;
      const locked = M.setManualTarget(match, localPlayerId, rivalId);
      A.playButton();
      if (locked) {
        const rv = M.getPlayer(match, locked);
        if (rv) ui.showToast(`🎯 Targeting ${rv.name}!`);
      } else {
        ui.showToast('🎯 Auto targeting restored');
      }
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
  });

  prefs = ui.loadPrefs();
  A.setMuted(prefs.muted);
  if (A.setMusicMuted) A.setMusicMuted(!!prefs.musicMuted);
  if (R && R.setQuality) {
    const qm = prefs.qualityMode || 'auto';
    R.setQuality(qm === 'auto' ? 'high' : qm);
  }

  function getNormalizedSkills() {
    const list = Array.isArray(prefs.skills) ? prefs.skills.filter((id) => !!C.SKILLS[id]).slice(0, 2) : [];
    const allIds = Object.keys(C.SKILLS);
    while (list.length < 2) {
      const pick = C.DEFAULT_SKILLS.find((k) => !list.includes(k)) || allIds.find((k) => !list.includes(k));
      if (!pick) break;
      list.push(pick);
    }
    return list;
  }

  function getLocalProfile() {
    return {
      name: (prefs.name || 'Star Player').trim().slice(0, 16) || 'Star Player',
      petId: prefs.petId,
      difficulty: prefs.difficulty,
      skills: getNormalizedSkills(),
    };
  }

  function syncRoomProfile() {
    if (roomCtrl && roomState && roomState.phase !== 'match') {
      roomCtrl.setProfile(getLocalProfile());
    }
  }

  function syncDevRoomGuard() {
    if (!devTools) return;
    devTools.setLiveRoomBlocked(!!roomCtrl);
    devTools.syncUI();
  }

  function refreshLobby() {
    const viewState = roomState ? Object.assign({}, roomState, { isLocalHost: !!(roomCtrl && roomCtrl.isHost) }) : null;
    ui.renderLobby(prefs, viewState, lobbyMode, lastSkillReplaceInfo);
    syncDevRoomGuard();
  }

  function triggerTrick(slotIdx) {
    if (!match || isPaused || match.status !== 'playing') return;
    if ((match.countdownTimer || 0) > 0.4) return;
    const res = M.buyTrick(match, localPlayerId, slotIdx);
    if (res.ok) {
      if (A.playTrickSfx) A.playTrickSfx(res.trickId);
      else A.playTrick();
      // Bug 6 Fix: Immediately sync new Trick icon, name & price in the exact same frame!
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      if (roomCtrl && res.targetId && res.targetId !== localPlayerId) {
        roomCtrl.sendActionEvent({ kind: 'trick', trickId: res.trickId, targetId: res.targetId });
      }
    } else if (res.reason === 'insufficient_coins') {
      ui.wiggleTrickSlot(slotIdx);
      const n = Math.max(1, res.needed || 1);
      ui.showToast(`🪙 Need ${n} more ${n === 1 ? 'coin' : 'coins'}!`);
    }
  }

  function triggerSkill(slotIdx) {
    if (!match || isPaused || match.status !== 'playing') return;
    if ((match.countdownTimer || 0) > 0.4) return;
    const res = M.useSkill(match, localPlayerId, slotIdx);
    if (res.ok) {
      if (res.passivePulse) {
        A.playButton();
        ui.showToast('🫧 Bubble Shield Auto-Armed!');
      } else {
        if (A.playSkillSfx) A.playSkillSfx(res.skillId);
        else A.playSkill();
        const meNow = M.getPlayer(match, localPlayerId);
        if (meNow && A.playPetChirp) A.playPetChirp(meNow.petId);
      }
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      if (!res.passivePulse && roomCtrl && res.targetId && res.targetId !== localPlayerId) {
        roomCtrl.sendActionEvent({ kind: 'skill', skillId: res.skillId, targetId: res.targetId });
      }
    }
  }

  function startMatchFromSeats(seats, pureClassic, seed, myId, roomCode, opts) {
    const o = opts || {};
    clearAllRepeats();
    localPlayerId = myId;
    const isGuestRoom = !!(roomCtrl && !roomCtrl.isHost);
    match = M.createMatch({
      seats,
      pureClassic,
      seed,
      countdown: !o.skipCountdown,
      gameMode: o.gameMode || prefs.gameMode || 'versus',
      arena: o.arena || prefs.arena || 'windmill_meadow',
      partyEventsEnabled: o.partyEventsEnabled != null ? o.partyEventsEnabled : !!prefs.partyEventsEnabled,
      skillCutIns: o.skillCutIns || prefs.skillCutIns || 'on',
    });
    match.screenShake = prefs.screenShake !== false;
    botControllers = [];
    // In Room Code multiplayer, Host authoritatively simulates bots and broadcasts their snapshots
    if (!isGuestRoom) {
      match.players.forEach((p) => {
        if (p.isBot) botControllers.push(Bot.createBotController(p.id, p.difficulty));
      });
    }
    isPaused = false;
    victoryShown = false;
    autoQuality.highFrames = 0;
    autoQuality.lowFrames = 0;
    autoQuality.warmupUntilTs = performance.now() + 2500;
    victoryOpenedAt = 0;
    lastSeenEventSeq = 0;
    lastCountdownStep = match.countdownTimer > 0 ? Math.ceil(match.countdownTimer) : -1;
    snapshotAccum = 0;
    if (A.startBgm) {
      if (match.isSkillLab) A.stopBgm();
      else A.startBgm(match.mode, match.arena);
    }
    ui.closeVictoryDialog();
    ui.closeSettingsDialog();
    ui.closeHowToPlayDialog();
    ui.closeSkillPickerDialog();
    ui.setupMatchDOM(match, localPlayerId, roomCode);
    ui.applyComfortClasses(prefs, match.arena);
    syncDevRoomGuard();
    ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
  }

  function startSkillLab() {
    if (roomCtrl) return;
    const seats = [
      Object.assign({ id: 'p1', isBot: false }, getLocalProfile()),
    ];
    startMatchFromSeats(seats, false, Date.now() % 1e9, 'p1', null, {
      gameMode: 'skill_lab',
      skipCountdown: true,
      partyEventsEnabled: false,
    });
    if (devTools) {
      devTools.refreshRosters();
      devTools.syncUI();
    }
  }

  function restartSoloMatch() {
    if (!match || roomCtrl) return;
    clearAllRepeats();
    M.resetForRematch(match, { countdown: true });
    botControllers = match.players.filter((p) => p.isBot).map((p) => Bot.createBotController(p.id, p.difficulty));
    victoryShown = false;
    victoryOpenedAt = 0;
    isPaused = false;
    lastSeenEventSeq = 0;
    ui.closeSettingsDialog();
    ui.closeVictoryDialog();
    ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
  }

  function startSoloMatch() {
    const isTeams = prefs.gameMode === 'versus_teams';
    const seats = [
      Object.assign({ id: 'p1', isBot: false, teamId: isTeams ? 'sun' : null }, getLocalProfile()),
    ];
    const count = isTeams ? 3 : prefs.botCount;
    let sunPartnerSet = false;
    for (let i = 0; i < count; i++) {
      const b = prefs.botConfigs[i];
      let botTeam = null;
      if (isTeams) {
        if (!sunPartnerSet && (b.teamId === 'sun' || (i === 0 && !prefs.botConfigs.slice(0, 3).some((x) => x.teamId === 'sun')))) {
          botTeam = 'sun';
          sunPartnerSet = true;
        } else {
          botTeam = 'moon';
        }
      }
      seats.push({
        id: `bot${i + 1}`,
        name: b.name,
        petId: b.petId,
        difficulty: b.difficulty,
        teamId: botTeam,
        skills: Bot.pickBotSkills ? Bot.pickBotSkills(b.difficulty, i, Math.random) : C.DEFAULT_SKILLS.slice(),
        isBot: true,
      });
    }
    startMatchFromSeats(seats, prefs.pureClassic, Math.floor(Math.random() * 1e9), 'p1', null, {
      gameMode: prefs.gameMode,
      arena: prefs.arena,
      partyEventsEnabled: prefs.partyEventsEnabled,
      skillCutIns: prefs.skillCutIns,
    });
  }

  function handleRoomEvent(ev) {
    if (!ev) return;
    if (ev.type === 'match_start' || ev.type === 'rematch') {
      const st = ev.state;
      const myId = roomCtrl ? roomCtrl.seatId : 'host';
      const isGuestRoom = !!(roomCtrl && !roomCtrl.isHost);
      const seats = st.seats.map((s) => Object.assign({}, s, {
        isRemote: isGuestRoom ? s.id !== myId : (!s.isBot && s.id !== myId),
      }));
      startMatchFromSeats(seats, st.pureClassic, st.seed, myId, st.code, {
        gameMode: st.gameMode || 'versus',
        arena: st.arena || 'windmill_meadow',
        partyEventsEnabled: !!st.partyEventsEnabled,
        skillCutIns: prefs.skillCutIns || 'on',
      });
      return;
    }
    if (ev.type === 'bot_takeover' && match) {
      const p = M.getPlayer(match, ev.seatId);
      if (p) {
        p.isBot = true;
        if (roomCtrl && roomCtrl.isHost) {
          if (p.remoteSilhouette) {
            B.hydrateBoardFromSilhouette(p.board, p.remoteSilhouette);
          }
          p.remoteSilhouette = null;
          p.isRemote = false;
          if (!botControllers.some((b) => b.playerId === p.id)) {
            botControllers.push(Bot.createBotController(p.id, p.difficulty));
          }
        }
        ui.showToast(`🤖 Friendly Bot took over for ${ev.name}!`);
      }
      return;
    }
    if (ev.type === 'match_summary' && match && !victoryShown) {
      match.status = 'finished';
      if (ev.summary && ev.summary.winnerId) match.winnerId = ev.summary.winnerId;
      if (ev.summary && ev.summary.finishReason) match.finishReason = ev.summary.finishReason;
      victoryShown = true;
      victoryOpenedAt = performance.now();
      clearAllRepeats();
      A.playVictory();
      ui.showVictoryDialog(match, !!(roomCtrl && !roomCtrl.isHost));
      return;
    }
    if (ev.type === 'host_ended' || ev.type === 'disconnected') {
      leaveRoomAndReturn();
      ui.showToast(ev.message || 'Host ended the room — returning to the Lobby.');
      return;
    }
    if (!match) return;
    if (ev.type === 'snapshot' && ev.snap) {
      const pid = ev.snap.playerId || ev.fromId;
      if (pid === localPlayerId) return;
      const p = M.getPlayer(match, pid);
      if (p) {
        p.remoteSilhouette = new Uint8Array(ev.snap.sil || []);
        p.hearts = ev.snap.hearts;
        p.heartsLost = ev.snap.heartsLost != null ? ev.snap.heartsLost : p.heartsLost;
        p.crowns = ev.snap.crowns;
        p.starPoints = ev.snap.starPoints;
        p.ko = !!ev.snap.ko;
        p.whiteFlag = !!ev.snap.ko;
        p.board.linesClearedTotal = ev.snap.lines || 0;
      }
    } else if (ev.type === 'sticker' && ev.fromId !== localPlayerId) {
      const from = M.getPlayer(match, ev.fromId);
      if (String(ev.stickerId || '').startsWith('pet:')) {
        const sid = String(ev.stickerId).slice(4);
        const st = (C.PET_STICKERS || []).find((x) => x.id === sid);
        if (st) {
          if (from) M.triggerCheer(from, `${st.icon} ${st.text}`, { hop: true, duration: 2.2 });
          ui.showToast(`${st.icon} ${from ? from.name + ': ' : ''}${st.text}`);
        }
      } else {
        const st = C.SUPPORTER_STICKERS.find((x) => x.id === ev.stickerId);
        if (st) ui.showToast(`${st.icon} ${from ? from.name + ': ' : ''}${st.text}`);
      }
    } else if (ev.type === 'action_event' && ev.fromId !== localPlayerId && ev.payload) {
      const pl = ev.payload;
      const sourceId = pl.sourceId || ev.fromId;
      if (pl.kind === 'rescue' || pl.kind === 'ko') {
        const p = M.getPlayer(match, sourceId);
        if (p && !p.ko) {
          M.handlePlayerTopOut(match, sourceId);
        }
      } else if (pl.kind === 'call_for_help' && M.callForHelp) {
        M.callForHelp(match, sourceId);
        if (A.playSosAlert) A.playSosAlert();
        const caller = M.getPlayer(match, sourceId);
        if (caller) ui.showToast(`🆘 ${caller.name} needs help! Tap Save!`);
      } else if (pl.kind === 'team_rescue' && M.rescueTeammate) {
        const sender = M.getPlayer(match, sourceId);
        if (sender) sender.rescueSkillCooldown = 0;
        const r = M.rescueTeammate(match, sourceId, pl.targetId);
        if (r && r.ok) {
          if (A.playTeamRescue) A.playTeamRescue();
          if (pl.targetId === localPlayerId && sender) {
            ui.showToast(`💖 ${sender.name} rescued your board!`);
          }
        }
      } else if (pl.kind === 'pet_ultimate' && M.usePetUltimate) {
        const caster = M.getPlayer(match, sourceId);
        if (caster) caster.petUltMeter = C.PET_ULT_MAX || 100;
        const r = M.usePetUltimate(match, sourceId);
        if (r && r.ok && A.playPetUltimate) A.playPetUltimate();
      } else if (pl.targetId === localPlayerId || (roomCtrl && roomCtrl.isHost && M.getPlayer(match, pl.targetId) && M.getPlayer(match, pl.targetId).isBot)) {
        M.applyIncomingPower(match, Object.assign({}, pl, { fromId: sourceId }));
        if (pl.kind === 'trick') A.playTrick();
        else if (pl.kind === 'skill') A.playSkill();
        else if (pl.kind === 'garbage') A.playAttack();
      }
    }
  }

  function leaveRoomAndReturn() {
    clearAllRepeats();
    if (A.stopBgm) A.stopBgm();
    if (roomCtrl) {
      const c = roomCtrl;
      roomCtrl = null;
      c.leave();
    }
    roomState = null;
    match = null;
    isPaused = false;
    lobbyMode = 'bots';
    ui.showLobbyView();
    refreshLobby();
  }

  function triggerPetUltimate() {
    if (!match || isPaused || match.status !== 'playing') return;
    if ((match.countdownTimer || 0) > 0.4) return;
    if (!M.usePetUltimate) return;
    const res = M.usePetUltimate(match, localPlayerId);
    if (res.ok) {
      if (A.playPetUltimate) A.playPetUltimate();
      else A.playSkill();
      const pet = C.PETS[(M.getPlayer(match, localPlayerId) || {}).petId] || C.PETS.sparky;
      const ult = pet.ultimate || { icon: '🔥', name: 'Ultimate' };
      ui.showToast(`${ult.icon} ${pet.name} unleashed ${ult.name}!`);
      if (roomCtrl) roomCtrl.sendActionEvent({ kind: 'pet_ultimate', sourceId: localPlayerId });
    }
    ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
  }

  function triggerCallForHelp() {
    if (!match || isPaused || match.status !== 'playing') return;
    if ((match.countdownTimer || 0) > 0.4) return;
    if (!M.callForHelp) return;
    const res = M.callForHelp(match, localPlayerId);
    if (res.ok) {
      if (A.playSosAlert) A.playSosAlert();
      else A.playWarning();
      ui.showToast('🆘 Called for help! Teammates can tap Save!');
      if (roomCtrl) roomCtrl.sendActionEvent({ kind: 'call_for_help', sourceId: localPlayerId });
    } else if (res.reason === 'cooldown') {
      ui.showToast(`⏳ Call for Help ready in ${Math.ceil(res.remaining || 1)}s!`);
    }
    ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
  }

  function performAction(action) {
    if (!match || isPaused || match.status !== 'playing') return;
    const res = M.applyPlayerAction(match, localPlayerId, action);
    if (!res || !res.ok) return;
    if (action === 'left' || action === 'right' || action === 'soft') A.playMove();
    else if (action === 'rotCW' || action === 'rotCCW') A.playRotate();
    else if (action === 'hard' && A.playHardDrop) A.playHardDrop();
    else if (action === 'hold') A.playButton();
    // Priority 3: Redraw main board immediately on input so active piece & ghost match in the exact same frame!
    if (!res.buffered) {
      const me = M.getPlayer(match, localPlayerId);
      if (me) {
        R.renderMainBoard(document.getElementById('mainBoardCanvas'), me, assets, elapsedRenderSec, { screenShake: match.screenShake !== false, arenaId: match.arena });
        if (action === 'hold' || action === 'hard') {
          R.renderHoldPiece(document.getElementById('portraitHoldCanvas'), me.board.holdType);
          R.renderHoldPiece(document.getElementById('desktopHoldCanvas'), me.board.holdType);
          R.renderNextQueue(document.getElementById('nextQueueCanvas'), me, elapsedRenderSec);
        }
      }
    }
  }

  function consumeMatchAudioEvents() {
    if (!match) return;
    for (let i = 0; i < match.eventLog.length; i++) {
      const ev = match.eventLog[i];
      if (!ev || ev.seq <= lastSeenEventSeq) continue;
      lastSeenEventSeq = ev.seq;

      if (ev.type === 'lock' && ev.playerId === localPlayerId) {
        A.playLock();
      } else if (ev.type === 'clear' && ev.playerId === localPlayerId) {
        A.playClear(ev.lines, ev.combo);
        if (ev.coins && A.playCoin) A.playCoin();
      } else if (ev.type === 'bomb_blast' && ev.playerId === localPlayerId) {
        if (A.playBombBlast) A.playBombBlast();
      } else if (ev.type === 'paint_chain' && ev.playerId === localPlayerId) {
        if (A.playChainPop) A.playChainPop();
      } else if (ev.type === 'garbage' && roomCtrl) {
        const src = M.getPlayer(match, ev.from);
        if (src && !src.isRemote && ev.to !== ev.from) {
          roomCtrl.sendActionEvent({ kind: 'garbage', sourceId: ev.from, rows: ev.rows, targetId: ev.to });
        }
      } else if ((ev.type === 'trick' || ev.type === 'skill') && roomCtrl && roomCtrl.isHost) {
        const src = M.getPlayer(match, ev.playerId);
        if (src && src.isBot && ev.targetId && ev.targetId !== ev.playerId) {
          roomCtrl.sendActionEvent({
            kind: ev.type,
            sourceId: ev.playerId,
            trickId: ev.trickId,
            skillId: ev.skillId,
            targetId: ev.targetId,
          });
        }
      } else if (ev.type === 'rescue') {
        A.playRescue();
        if (ev.playerId === localPlayerId) {
          if (roomCtrl) roomCtrl.sendActionEvent({ kind: 'rescue', sourceId: localPlayerId });
        } else if (roomCtrl && roomCtrl.isHost) {
          const p = M.getPlayer(match, ev.playerId);
          if (p && p.isBot) roomCtrl.sendActionEvent({ kind: 'rescue', sourceId: p.id });
        }
      } else if (ev.type === 'sunset_fever') {
        A.playSkill();
        if (A.setFeverMode) A.setFeverMode(true);
      } else if (ev.type === 'boss_telegraph') {
        if (A.playWarning) A.playWarning();
      } else if (ev.type === 'boss_cast_start') {
        if (A.playBossCast) A.playBossCast();
      } else if (ev.type === 'boss_attack') {
        if (A.playBossThrow) A.playBossThrow();
      } else if (ev.type === 'boss_hit') {
        if (A.playBossHit) A.playBossHit();
      } else if (ev.type === 'call_for_help') {
        if (ev.playerId !== localPlayerId) {
          if (A.playSosAlert) A.playSosAlert();
          ui.showToast(`🆘 ${ev.playerName || 'Teammate'} calls for help! Tap Save!`);
        }
      } else if (ev.type === 'team_rescue') {
        if (ev.targetId === localPlayerId) {
          if (A.playTeamRescue) A.playTeamRescue();
          const saver = M.getPlayer(match, ev.fromId);
          ui.showToast(`💖 ${saver ? saver.name : 'Teammate'} saved your board!`);
        }
      } else if (ev.type === 'pet_ultimate') {
        if (ev.playerId !== localPlayerId) {
          if (A.playPetUltimate) A.playPetUltimate();
          const caster = M.getPlayer(match, ev.playerId);
          if (caster) ui.showToast(`🌟 ${caster.name} used ${ev.ultName || 'Pet Ultimate'}!`);
        }
      } else if (ev.type === 'boss_countered') {
        A.playSkill();
        if (match && match.mode === 'coop_boss') ui.showToast('🪃 Boss Attack Countered!');
      } else if (ev.type === 'starlight_zone') {
        if (A.playPartyEvent) A.playPartyEvent();
        if (match && match.mode === 'coop_boss') ui.showToast('🌟 Starlight Zone! Double Boss Damage!');
      } else if (ev.type === 'party_event') {
        if (A.playPartyEvent) A.playPartyEvent();
      } else if (ev.type === 'team_combo') {
        if (A.playPartyEvent) A.playPartyEvent();
        ui.showToast(`${ev.banner || '☀️ TEAM COMBO!'} +2🪙 & +1 row!`);
      } else if (ev.type === 'crown_bounty') {
        const holder = M.getPlayer(match, ev.playerId);
        if (holder) ui.showToast(`👑 ${holder.name} claimed the Star Crown (+1 row)!`);
      } else if (ev.type === 'ko') {
        A.playKO();
        if (ev.playerId === localPlayerId && roomCtrl) {
          roomCtrl.sendActionEvent({ kind: 'ko', sourceId: localPlayerId });
        } else if (roomCtrl && roomCtrl.isHost) {
          const p = M.getPlayer(match, ev.playerId);
          if (p && p.isBot) roomCtrl.sendActionEvent({ kind: 'ko', sourceId: p.id });
        }
      } else if (ev.type === 'shield_block') {
        if (ev.by === localPlayerId) {
          ui.showToast('🫧 Your Bubble Shield blocked the attack!');
        } else {
          const blocker = M.getPlayer(match, ev.by);
          if (blocker) ui.showToast(`🫧 ${blocker.name}’s Bubble Shield blocked an attack!`);
        }
      } else if (ev.type === 'match_end') {
        if (A.stopBgm) A.stopBgm();
        A.playVictory();
      }
    }
  }

  function tick(ts) {
    const rawDeltaMs = lastFrameTs ? Math.max(0, ts - lastFrameTs) : 16.67;
    const dt = lastFrameTs ? Math.min(0.05, Math.max(0, rawDeltaMs / 1000)) : 0.016;
    lastFrameTs = ts;
    elapsedRenderSec += dt;
    const workStart = performance.now();

    if (match) {
      if (!isPaused) {
        for (let i = 0; i < botControllers.length; i++) {
          Bot.stepBot(botControllers[i], match, dt);
        }
        const softMap = softDropHeld ? { [localPlayerId]: true } : null;
        M.stepMatch(match, dt, softMap);
        if (match.countdownTimer != null && !match.isSkillLab) {
          const curStep = match.countdownTimer > 0 ? Math.ceil(match.countdownTimer) : 0;
          if (lastCountdownStep > 0 && curStep < lastCountdownStep) {
            if (A.playCountdown) A.playCountdown(curStep);
            lastCountdownStep = curStep === 0 ? -1 : curStep;
          }
        }
        consumeMatchAudioEvents();

        if (roomCtrl) {
          snapshotAccum += dt;
          if (snapshotAccum >= 0.2) {
            snapshotAccum = 0;
            const emitSnapFor = (p) => {
              if (!p) return;
              roomCtrl.sendSnapshot({
                playerId: p.id,
                sil: Array.from(B.getSilhouette(p.board)),
                hearts: p.hearts,
                heartsLost: p.heartsLost,
                crowns: p.crowns,
                starPoints: p.starPoints,
                ko: p.ko,
                lines: p.board.linesClearedTotal,
              });
            };
            emitSnapFor(M.getPlayer(match, localPlayerId));
            if (roomCtrl.isHost) {
              match.players.forEach((p) => {
                if (p.isBot) emitSnapFor(p);
              });
            }
          }
        }
      }

      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);

      if (match.status === 'finished' && !victoryShown) {
        victoryShown = true;
        victoryOpenedAt = performance.now();
        clearAllRepeats();
        if (roomCtrl && roomCtrl.isHost) {
          roomCtrl.markMatchFinished({ winnerId: match.winnerId, finishReason: match.finishReason });
        }
        ui.showVictoryDialog(match, !!(roomCtrl && !roomCtrl.isHost));
      }
    }

    const workMs = performance.now() - workStart;
    if (rawDeltaMs > 0 && rawDeltaMs < 2000) {
      perfState.samples.push(rawDeltaMs);
      if (perfState.samples.length > 120) perfState.samples.shift();
      perfState.workSamples.push(workMs);
      if (perfState.workSamples.length > 120) perfState.workSamples.shift();
      const pt = countActiveParticles();
      perfState.lastParticles = pt;
      if (pt > perfState.peakParticles) perfState.peakParticles = pt;
      if (perfState.recording) {
        perfState.recFrames.push(rawDeltaMs);
        perfState.recWork.push(workMs);
        if (pt > perfState.recPeakParticles) perfState.recPeakParticles = pt;
      }
    }
    updatePerfOverlay(ts);
    stepAutoQualityScaler(ts, rawDeltaMs, workMs);

    requestAnimationFrame(tick);
  }

  // ============================================================================
  // DOM & INPUT BINDINGS
  // ============================================================================
  function bindEvents() {
    document.getElementById('playerNameInput').addEventListener('input', (e) => {
      prefs.name = e.target.value.slice(0, 16);
      ui.savePrefs(prefs);
      syncRoomProfile();
    });

    document.getElementById('tabBots').addEventListener('click', () => {
      lobbyMode = 'bots';
      A.playButton();
      refreshLobby();
    });

    document.getElementById('tabRoom').addEventListener('click', () => {
      lobbyMode = 'room';
      A.playButton();
      refreshLobby();
    });

    document.getElementById('botCountBtns').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-count]');
      if (!btn) return;
      prefs.botCount = Number(btn.dataset.count);
      ui.savePrefs(prefs);
      A.playButton();
      refreshLobby();
    });

    document.getElementById('pureClassicToggle').addEventListener('change', (e) => {
      prefs.pureClassic = !!e.target.checked;
      if (prefs.pureClassic) prefs.partyEventsEnabled = false;
      ui.savePrefs(prefs);
      if (roomCtrl && roomCtrl.isHost) {
        roomCtrl.setPureClassic(prefs.pureClassic);
        roomCtrl.setPartyEventsEnabled(prefs.partyEventsEnabled);
      }
      refreshLobby();
    });

    document.getElementById('partyEventsToggle').addEventListener('change', (e) => {
      prefs.partyEventsEnabled = !!e.target.checked;
      ui.savePrefs(prefs);
      if (roomCtrl && roomCtrl.isHost) roomCtrl.setPartyEventsEnabled(prefs.partyEventsEnabled);
      A.playButton();
      refreshLobby();
    });

    document.getElementById('gameModeRow').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-gmode]');
      if (!btn) return;
      const gm = btn.dataset.gmode;
      prefs.gameMode = gm === 'coop_boss' ? 'coop_boss' : (gm === 'versus_teams' ? 'versus_teams' : 'versus');
      if (prefs.gameMode === 'versus_teams') prefs.botCount = 3;
      ui.savePrefs(prefs);
      if (roomCtrl && roomCtrl.isHost) roomCtrl.setGameMode(prefs.gameMode);
      A.playButton();
      refreshLobby();
    });

    document.getElementById('createRoomBtn').addEventListener('click', () => {
      A.playButton();
      if (roomCtrl) roomCtrl.leave();
      roomCtrl = Net.createRoomHost({
        profile: getLocalProfile(),
        pureClassic: prefs.pureClassic,
        gameMode: prefs.gameMode,
        arena: prefs.arena,
        partyEventsEnabled: prefs.partyEventsEnabled,
        onState: (st) => { roomState = st; refreshLobby(); },
        onEvent: handleRoomEvent,
        onError: (msg) => { document.getElementById('roomStatusText').textContent = msg; },
      });
      roomState = roomCtrl.getState();
      refreshLobby();
    });

    document.getElementById('joinRoomBtn').addEventListener('click', () => {
      const code = document.getElementById('roomCodeInput').value;
      const norm = Net.normalizeRoomCode(code);
      if (!norm.ok) {
        document.getElementById('roomStatusText').textContent = norm.error;
        return;
      }
      A.playButton();
      if (roomCtrl) roomCtrl.leave();
      document.getElementById('roomStatusText').textContent = `Connecting to room ${norm.code}…`;
      roomCtrl = Net.joinRoomGuest({
        code: norm.code,
        profile: getLocalProfile(),
        onState: (st) => {
          const prevPhase = roomState ? roomState.phase : null;
          roomState = st;
          if (st && st.phase === 'lobby' && (prevPhase === 'match' || prevPhase === 'summary' || match)) {
            clearAllRepeats();
            match = null;
            isPaused = false;
            ui.showLobbyView();
          }
          refreshLobby();
        },
        onEvent: handleRoomEvent,
        onError: (msg) => {
          document.getElementById('roomStatusText').textContent = msg;
          roomCtrl = null;
          roomState = null;
          refreshLobby();
        },
      });
    });

    document.getElementById('roomAddBotBtn').addEventListener('click', () => {
      if (roomCtrl && roomCtrl.isHost) {
        roomCtrl.addBot('family');
        A.playButton();
      }
    });

    document.getElementById('copyRoomLinkBtn').addEventListener('click', () => {
      if (!roomCtrl) return;
      const link = Net.buildJoinLink(roomCtrl.code);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).catch(() => {});
      }
      ui.showToast(`📋 Copied Room Code ${roomCtrl.code}!`);
      A.playButton();
    });

    document.getElementById('leaveRoomBtn').addEventListener('click', () => {
      A.playButton();
      leaveRoomAndReturn();
    });

    document.getElementById('startMatchBtn').addEventListener('click', () => {
      A.playButton();
      if (lobbyMode === 'room') {
        if (roomCtrl && roomCtrl.isHost) roomCtrl.startMatch();
      } else {
        startSoloMatch();
      }
    });

    // Sound & Settings buttons
    const toggleMute = () => {
      prefs.muted = !prefs.muted;
      A.setMuted(prefs.muted);
      ui.savePrefs(prefs);
      ui.applyComfortClasses(prefs, match ? match.arena : null);
    };
    document.getElementById('lobbySoundBtn').addEventListener('click', toggleMute);
    document.getElementById('matchSoundBtn').addEventListener('click', toggleMute);
    document.getElementById('toggleSoundDialogBtn').addEventListener('click', toggleMute);
    const musicBtn = document.getElementById('toggleMusicDialogBtn');
    if (musicBtn) {
      musicBtn.addEventListener('click', () => {
        prefs.musicMuted = !prefs.musicMuted;
        if (A.setMusicMuted) A.setMusicMuted(prefs.musicMuted);
        ui.savePrefs(prefs);
        ui.applyComfortClasses(prefs, match ? match.arena : null);
        A.playButton();
      });
    }

    document.getElementById('howToPlayBtn').addEventListener('click', () => {
      A.playButton();
      ui.openHowToPlayDialog();
    });
    document.getElementById('closeHowToPlayBtn').addEventListener('click', () => {
      A.playButton();
      ui.closeHowToPlayDialog();
    });
    document.getElementById('gotItHowToBtn').addEventListener('click', () => {
      A.playButton();
      ui.closeHowToPlayDialog();
    });

    const chooseSkillsBtn = document.getElementById('chooseSkillsBtn');
    if (chooseSkillsBtn) {
      chooseSkillsBtn.addEventListener('click', () => {
        A.playButton();
        ui.openSkillPickerDialog();
      });
    }
    const closeSkillPickerBtn = document.getElementById('closeSkillPickerBtn');
    if (closeSkillPickerBtn) {
      closeSkillPickerBtn.addEventListener('click', () => {
        A.playButton();
        ui.closeSkillPickerDialog();
      });
    }
    const doneSkillPickerBtn = document.getElementById('doneSkillPickerBtn');
    if (doneSkillPickerBtn) {
      doneSkillPickerBtn.addEventListener('click', () => {
        A.playButton();
        ui.closeSkillPickerDialog();
      });
    }
    const skillPickerDlg = document.getElementById('skillPickerDialog');
    if (skillPickerDlg) {
      skillPickerDlg.addEventListener('click', (e) => {
        if (e.target === skillPickerDlg) ui.closeSkillPickerDialog();
      });
    }

    document.getElementById('targetStrategyBtn').addEventListener('click', () => {
      if (!match || isPaused) return;
      const mode = M.cycleTargetMode(match, localPlayerId);
      A.playButton();
      ui.showToast(`🎯 Target mode: ${(C.TARGET_MODE_LABELS && C.TARGET_MODE_LABELS[mode]) || mode}`);
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    });

    document.getElementById('petStickerToggleBtn').addEventListener('click', () => {
      A.playButton();
      ui.togglePetStickerPopover();
    });

    document.getElementById('lobbySettingsBtn').addEventListener('click', () => {
      A.playButton();
      ui.openSettingsDialog(false, false);
    });
    const openMatchPause = () => {
      A.playButton();
      const liveMp = !!roomCtrl;
      if (!liveMp) isPaused = true;
      clearAllRepeats();
      ui.togglePetStickerPopover(false);
      ui.openSettingsDialog(true, liveMp, match ? match.mode : null, match ? !!match.pureClassic : false, match ? !!match.isTeams : false);
    };
    document.getElementById('matchSettingsBtn').addEventListener('click', openMatchPause);
    document.getElementById('matchPauseBtn').addEventListener('click', openMatchPause);
    document.getElementById('closeSettingsBtn').addEventListener('click', () => {
      ui.closeSettingsDialog();
      isPaused = false;
    });
    document.getElementById('resumeMatchBtn').addEventListener('click', () => {
      ui.closeSettingsDialog();
      isPaused = false;
    });
    document.getElementById('restartMatchBtn').addEventListener('click', () => {
      A.playButton();
      restartSoloMatch();
    });
    document.getElementById('settingsDialog').addEventListener('close', () => {
      isPaused = false;
    });
    document.getElementById('quitMatchBtn').addEventListener('click', () => {
      if (roomCtrl && roomCtrl.isHost) {
        roomCtrl.returnToLobby();
        match = null;
        isPaused = false;
        ui.showLobbyView();
        refreshLobby();
      } else {
        leaveRoomAndReturn();
      }
    });

    document.getElementById('toggleFlipBtn').addEventListener('click', () => {
      prefs.flipControls = !prefs.flipControls;
      ui.savePrefs(prefs);
      ui.applyComfortClasses(prefs, match ? match.arena : null);
      A.playButton();
    });
    document.getElementById('toggleSpacingBtn').addEventListener('click', () => {
      prefs.thumbSpacing = prefs.thumbSpacing === 'wide' ? 'compact' : 'wide';
      ui.savePrefs(prefs);
      ui.applyComfortClasses(prefs, match ? match.arena : null);
      A.playButton();
    });
    document.getElementById('toggleCutInBtn').addEventListener('click', () => {
      prefs.skillCutIns = prefs.skillCutIns === 'fast' ? 'on' : 'fast';
      if (match) match.skillCutIns = prefs.skillCutIns;
      ui.savePrefs(prefs);
      ui.applyComfortClasses(prefs, match ? match.arena : null);
      A.playButton();
    });
    const shakeBtn = document.getElementById('toggleShakeBtn');
    if (shakeBtn) {
      shakeBtn.addEventListener('click', () => {
        prefs.screenShake = prefs.screenShake === false;
        if (match) match.screenShake = prefs.screenShake;
        ui.savePrefs(prefs);
        ui.applyComfortClasses(prefs, match ? match.arena : null);
        A.playButton();
      });
    }
    const qualBtn = document.getElementById('toggleQualityBtn');
    if (qualBtn) {
      qualBtn.addEventListener('click', () => {
        const order = ['auto', 'high', 'medium', 'low'];
        const cur = prefs.qualityMode || 'auto';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        prefs.qualityMode = next;
        if (R && R.setQuality) R.setQuality(next === 'auto' ? 'high' : next);
        ui.savePrefs(prefs);
        ui.applyComfortClasses(prefs, match ? match.arena : null);
        A.playButton();
      });
    }
    window.addEventListener('resize', () => {
      ui.invalidateLayout();
    });

    // Victory dialog buttons (with ~1.5s Space auto-restart guard)
    document.getElementById('rematchBtn').addEventListener('click', () => {
      if (performance.now() - victoryOpenedAt < (C.VICTORY_INPUT_GUARD_MS || 1500)) return;
      A.playButton();
      if (roomCtrl && roomCtrl.isHost) {
        roomCtrl.triggerRematch();
      } else if (match) {
        M.resetForRematch(match, { countdown: true });
        botControllers = match.players.filter((p) => p.isBot).map((p) => Bot.createBotController(p.id, p.difficulty));
        victoryShown = false;
        victoryOpenedAt = 0;
        isPaused = false;
        lastSeenEventSeq = 0;
        ui.closeVictoryDialog();
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      }
    });
    document.getElementById('victoryLobbyBtn').addEventListener('click', () => {
      A.playButton();
      if (roomCtrl && roomCtrl.isHost) {
        roomCtrl.returnToLobby();
        match = null;
        ui.showLobbyView();
        refreshLobby();
      } else {
        leaveRoomAndReturn();
      }
    });

    // Option A Touch Controls with smooth DAS repeat
    const touchBtns = document.querySelectorAll('#thumbArc [data-action]');
    touchBtns.forEach((btn) => {
      const action = btn.dataset.action;
      const repeatable = action === 'left' || action === 'right' || action === 'soft';

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.classList.add('pressed');
        performAction(action);
        if (action === 'soft') softDropHeld = true;
        if (repeatable) {
          clearRepeat(action);
          const timeout = setTimeout(() => {
            const interval = setInterval(() => performAction(action), 46);
            repeatTimers.set(action, { timeout: null, interval });
          }, 135);
          repeatTimers.set(action, { timeout, interval: null });
        }
      });

      const release = () => {
        btn.classList.remove('pressed');
        if (action === 'soft') softDropHeld = false;
        clearRepeat(action);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });

    // Desktop Keyboard Controls
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyP') {
        e.preventDefault();
        perfState.visible = !perfState.visible;
        updatePerfOverlay(performance.now() + 300);
        return;
      }
      const victoryDlg = document.getElementById('victoryDialog');
      if (victoryDlg && victoryDlg.open) {
        // Space Auto-Restart Guard: never accidentally trigger Play Again on Space/Enter!
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
        }
        return;
      }
      const devPinDlg = document.getElementById('devPinDialog');
      if (devPinDlg && devPinDlg.open) return;
      if (!match) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      const code = e.code;
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        if (match && match.isSkillLab) return;
        const dlg = document.getElementById('settingsDialog');
        if (dlg.open) {
          ui.closeSettingsDialog();
          isPaused = false;
        } else {
          if (!roomCtrl) isPaused = true;
          clearAllRepeats();
          ui.togglePetStickerPopover(false);
          ui.openSettingsDialog(true, !!roomCtrl, match ? match.mode : null, match ? !!match.pureClassic : false, match ? !!match.isTeams : false);
        }
        return;
      }
      if (isPaused || match.status !== 'playing') return;

      if (code === 'ArrowLeft' || code === 'KeyA') { e.preventDefault(); if (!e.repeat) startKeyRepeat('left'); }
      else if (code === 'ArrowRight' || code === 'KeyD') { e.preventDefault(); if (!e.repeat) startKeyRepeat('right'); }
      else if (code === 'ArrowDown' || code === 'KeyS') { e.preventDefault(); softDropHeld = true; if (!e.repeat) startKeyRepeat('soft'); }
      else if (code === 'ArrowUp' || code === 'KeyW' || code === 'KeyX') { e.preventDefault(); if (!e.repeat) performAction('rotCW'); }
      else if (code === 'KeyZ') { e.preventDefault(); if (!e.repeat) performAction('rotCCW'); }
      else if (code === 'Space') { e.preventDefault(); if (!e.repeat) performAction('hard'); }
      else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') { e.preventDefault(); if (!e.repeat) performAction('hold'); }
      else if (code === 'KeyQ') { e.preventDefault(); if (!e.repeat) triggerSkill(0); }
      else if (code === 'KeyE') { e.preventDefault(); if (!e.repeat) triggerSkill(1); }
      else if (code === 'KeyR') { e.preventDefault(); if (!e.repeat) triggerPetUltimate(); }
      else if (code === 'KeyH') { e.preventDefault(); if (!e.repeat) triggerCallForHelp(); }
      else if (code === 'Digit1') { e.preventDefault(); if (!e.repeat) triggerTrick(0); }
      else if (code === 'Digit2') { e.preventDefault(); if (!e.repeat) triggerTrick(1); }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') clearRepeat('kb_left');
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') clearRepeat('kb_right');
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        softDropHeld = false;
        clearRepeat('kb_soft');
      }
    });
    window.addEventListener('blur', clearAllRepeats);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearAllRepeats();
    });
  }

  window.__SB_PERF__ = {
    setVisible(v) {
      perfState.visible = !!v;
      updatePerfOverlay(performance.now() + 300);
    },
    startRecording() {
      perfState.recording = true;
      perfState.recFrames = [];
      perfState.recWork = [];
      perfState.recLongTasks = 0;
      perfState.recPeakParticles = 0;
    },
    stopRecording() {
      perfState.recording = false;
      return getPerfSnapshot(true);
    },
    getSnapshot() {
      return getPerfSnapshot(false);
    },
  };

  // Clean test / E2E staging hook
  window.__SB_TEST__ = {
    getMatch() { return match; },
    getState() {
      const me = match ? M.getPlayer(match, localPlayerId) : null;
      return {
        prefs,
        lobbyMode,
        inMatch: !!match,
        matchMode: match ? match.mode : null,
        arena: match ? match.arena : prefs.arena,
        pureClassic: match ? match.pureClassic : prefs.pureClassic,
        partyEventsEnabled: match ? !!match.partyEventsEnabled : !!prefs.partyEventsEnabled,
        activePartyEvent: match ? match.activePartyEvent : null,
        skillCutIns: match ? match.skillCutIns : prefs.skillCutIns,
        screenShake: match ? match.screenShake !== false : prefs.screenShake !== false,
        qualityMode: prefs.qualityMode || 'auto',
        effectiveQuality: R.getQuality ? R.getQuality() : 'high',
        linesClearedTotal: me ? me.board.linesClearedTotal : 0,
        skillLinesCleared: me ? (me.board.skillLinesCleared || 0) : 0,
        inputBufferLen: me && me.board.inputBuffer ? me.board.inputBuffer.length : 0,
        cutInCount: match && match.cutIns ? match.cutIns.length : 0,
        boss: match && match.boss ? { hp: match.boss.hp, maxHp: match.boss.maxHp, hitTimer: match.boss.hitTimer, defeated: match.boss.defeated } : null,
        teamHearts: match ? match.teamHearts : 0,
        starlightZoneTimer: match ? match.starlightZoneTimer : 0,
        coins: me ? me.coins : 0,
        skillCooldowns: me ? me.skillCooldowns.slice() : [0, 0],
        trickSlots: me ? me.trickSlots.map((s) => ({ trickId: s.trickId, cooldown: s.cooldown, rotateTimer: s.rotateTimer })) : [],
        ghost: me ? B.computeGhostPiece(me.board) : null,
        active: me ? me.board.active : null,
        activeVisible: me && me.board.active ? B.getActiveCells(me.board.active).some((c) => c.y >= C.BUFFER_ROWS) : false,
        pendingGarbage: me ? B.getPendingGarbageTotal(me.board) : 0,
        targetId: match ? M.resolveTargetId(match, localPlayerId) : null,
        targetMode: me ? me.targetMode : 'leader',
        hasStarCrown: me ? !!me.hasStarCrown : false,
        sunsetFever: match ? !!match.sunsetFever : false,
        countdownTimer: match ? (match.countdownTimer || 0) : 0,
        isPaused,
        victoryShown,
        spellArcCount: match ? match.spellArcs.length : 0,
        roomCode: roomCtrl ? roomCtrl.code : null,
      };
    },
    startDemoMatch(opts) {
      const o = opts || {};
      const count = o.players || 4;
      const pureClassic = !!o.pureClassic;
      const allPro = !!o.allPro;
      const seats = [
        {
          id: 'p1',
          name: o.name || 'Star Player',
          petId: o.petId || 'sparky',
          difficulty: allPro ? 'pro' : (o.difficulty || 'family'),
          skills: Array.isArray(o.skills) && o.skills.length === 2 ? o.skills : ['rainbow_beam', 'thunder_zap'],
          isBot: false,
        },
      ];
      const botSpecs = [
        { id: 'bot1', name: 'Pip', petId: 'bloop', difficulty: allPro ? 'pro' : 'kid', isBot: true },
        { id: 'bot2', name: 'Clover', petId: 'mocha', difficulty: allPro ? 'pro' : 'family', isBot: true },
        { id: 'bot3', name: 'Bramble', petId: 'rexy', difficulty: 'pro', isBot: true },
      ];
      for (let i = 0; i < count - 1; i++) seats.push(botSpecs[i]);
      startMatchFromSeats(seats, pureClassic, o.seed || 1234, 'p1', null, {
        skipCountdown: o.withCountdown ? false : true,
        gameMode: o.gameMode || 'versus',
        arena: o.arena || 'windmill_meadow',
        partyEventsEnabled: !!o.partyEventsEnabled,
        skillCutIns: o.skillCutIns || 'on',
      });

      if (o.populateBoard) {
        const me = M.getPlayer(match, 'p1');
        // Build a lively mid-match storybook stack + rival stacks
        const demoRows = [
          [1, 1, 1, 1, 0, 2, 2, 6, 6, 6],
          [3, 3, 3, 0, 0, 2, 2, 7, 7, 6],
          [4, 4, 3, 5, 5, 0, 7, 7, 1, 1],
          [9, 4, 4, 9, 5, 5, 9, 0, 9, 9],
        ];
        for (let r = 0; r < demoRows.length; r++) {
          me.board.grid[C.TOTAL_ROWS - demoRows.length + r] = demoRows[r].slice();
        }
        me.board.active = { type: 'T', rot: 0, x: 3, y: C.BUFFER_ROWS + 3 };
        me.board.holdType = 'I';
        me.coins = pureClassic ? 0 : (o.coins != null ? o.coins : 8);
        me.skillCooldowns = pureClassic ? [0, 0] : (Array.isArray(o.skillCooldowns) ? o.skillCooldowns.slice(0, 2) : [0, 0]);
        me.starPoints = 2;
        M.triggerCheer(me, 'Super star!', { hop: true, attack: true, duration: 5.0 });

        if (o.withCallout) {
          me.board.callouts.push({
            text: o.withCallout === true ? 'DOUBLE!' : String(o.withCallout),
            colour: '#ffd94a',
            accent: '#fffbe0',
            row: 12,
            timer: 0.9,
            maxTimer: 1.15,
            big: true,
          });
        }
        if (o.withFlyingCoins && !pureClassic) {
          match.flyingCoins.push(
            { id: ++match.arcSeq, playerId: 'p1', row: 16, colOffset: -0.1, timer: 0.24, duration: 0.6 },
            { id: ++match.arcSeq, playerId: 'p1', row: 16, colOffset: 0.12, timer: 0.16, duration: 0.6 }
          );
        }

        match.players.slice(1).forEach((rv, idx) => {
          const h = idx === 0 ? 15 : (idx === 1 ? 10 : 6);
          for (let y = C.TOTAL_ROWS - h; y < C.TOTAL_ROWS; y++) {
            for (let x = 0; x < C.COLS; x++) {
              if ((x + y + idx) % 4 !== 0) rv.board.grid[y][x] = ((x + y + idx) % 7) + 1;
            }
          }
          rv.starPoints = idx === 2 ? 3 : idx;
          rv.board.linesClearedTotal = (idx + 1) * 4;
        });

        if (o.withSpellArc && !pureClassic) {
          const targetId = M.resolveTargetId(match, 'p1');
          M.spawnSpellArc(match, 'p1', targetId, {
            icon: o.boomerang ? '🪃' : '🔥',
            colour: o.boomerang ? '#5cc9ff' : '#ff8a47',
            label: o.boomerang ? 'COUNTER!' : 'Dragon',
            isBoomerang: !!o.boomerang,
            isSkillOrb: !o.boomerang,
            duration: 10,
          });
          match.spellArcs[match.spellArcs.length - 1].timer = 4.6;
        }
        if (o.pendingWarningRows) {
          B.queueGarbage(me.board, o.pendingWarningRows, { fromId: 'bot3', delay: o.warningTimer != null ? o.warningTimer : 0.65 });
          if (me.board.pendingGarbage[0]) me.board.pendingGarbage[0].maxTimer = C.WARNING_DELAY_SEC;
        }
        if (o.sunsetFever) {
          match.sunsetFever = true;
          match.sunsetBannerTimer = 3.5;
          match.timerRemaining = 42;
        }
        if (o.withCrown) {
          me.hasStarCrown = true;
          match.bountyHolderId = 'p1';
        }
        if (o.withRescueBanner) {
          me.rescueFlashTimer = 1.0;
        }
        if (o.withPartyEvent) {
          M.triggerPartyEvent(match, typeof o.withPartyEvent === 'string' ? o.withPartyEvent : 'coin_rain');
        }
        if (o.withCutIn) {
          const skId = typeof o.withCutIn === 'string' ? o.withCutIn : 'dragon_blast';
          const cutIn = M.spawnSkillCutIn(match, me, skId, o.gameMode === 'coop_boss' ? 'boss' : 'bot3');
          if (cutIn) cutIn.timer = cutIn.duration * 0.45;
        }
        if (o.withBossHit && match.boss) {
          M.dealBossDamage(match, me, 28, { icon: '⭐', colour: '#ff9642' });
          match.boss.hitTimer = 0.7;
        }
        if (o.withBossHalfHp && match.boss) {
          const halfNeed = Math.ceil(match.boss.hp - match.boss.maxHp * 0.45);
          if (halfNeed > 0) M.dealBossDamage(match, me, halfNeed, { icon: '⭐', colour: '#ff9642' });
          match.boss.hitTimer = 0.7;
        }
        if (o.withBossTelegraph && match.boss) {
          match.boss.telegraphTimer = 2.4;
          match.boss.attackCounterNeed = 2;
          match.boss.attackCounterProgress = 0;
        }
        if (o.withBossAttack && match.boss) {
          match.boss.telegraphTimer = 0.04;
          M.stepMatch(match, 0.08);
          match.boss.attackPoseTimer = 0.85;
          if (match.spellArcs.length) {
            match.spellArcs.forEach((a) => { a.timer = a.duration * 0.52; });
          }
        }
        if (o.withStarlightZone && match.mode === 'coop_boss') {
          M.advanceStarlightMeter(match, 100);
        }
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      }
    },
    triggerSkillFxDemo(skillId, onSelf) {
      if (!match) return { ok: false };
      const me = M.getPlayer(match, localPlayerId);
      const sk = C.SKILLS[skillId];
      if (!me || !sk) return { ok: false };
      const targetId = onSelf ? me.id : (match.mode === 'coop_boss' ? 'boss' : (M.resolveTargetId(match, me.id) || 'bot3'));
      const cutIn = M.spawnSkillCutIn(match, me, skillId, targetId);
      if (cutIn) cutIn.timer = cutIn.duration * 0.42;
      if (skillId === 'dragon_blast') {
        B.applyDragonBlastImpact(me.board);
        B.stepBoard(me.board, 0.30, false);
        me.board.garbageRiseTimer = 0.24;
        me.board.garbageRiseMax = 0.36;
        me.board.garbageRiseRows = 2;
        me.board.garbageRiseStyle = 'dragon';
      } else if (skillId === 'star_sweep') {
        B.applyStarSweep(me.board);
        B.stepBoard(me.board, 0.34, false);
      } else if (skillId === 'rainbow_beam') {
        B.applyRainbowBeam(me.board);
        B.stepBoard(me.board, 0.36, false);
      } else if (skillId === 'spark_bomb') {
        B.applySparkBomb(me.board);
        const bomb = { x: 4, y: C.TOTAL_ROWS - 3, timer: 0.01, maxTimer: 0.78 };
        B.detonateSparkBomb(me.board, bomb);
        B.stepBoard(me.board, 0.14, false);
        me.board.activeBombs.push({ x: 6, y: C.TOTAL_ROWS - 4, timer: 0.42, maxTimer: 0.78 });
      } else if (skillId === 'magic_paintbrush') {
        B.applyMagicPaintbrush(me.board);
        B.stepBoard(me.board, 0.30, false);
      } else if (skillId === 'thunder_zap') {
        B.applyThunderZapImpact(me.board);
        B.stepBoard(me.board, 0.36, false);
      } else if (skillId === 'frost_lock') {
        me.board.frostLockTimer = 3.2;
        me.board.frostLockMax = 4.5;
        me.board.frostLockKid = false;
        me.board.frostWindFx = { timer: 0.55, maxTimer: 0.92 };
        B.triggerSkillImpactPunch(me.board, '#74d7ff', { hitStop: 0, jolt: 0.22 });
      } else if (skillId === 'bubble_shield') {
        me.board.bubbleShield = true;
        me.board.bubbleExpandTimer = 0.28;
        me.board.bubbleExpandMax = 0.56;
        B.triggerSkillImpactPunch(me.board, '#5cd6ff', { hitStop: 0, jolt: 0.14 });
      } else if (skillId === 'golden_drop') {
        B.applyGoldenDrop(me.board);
        B.stepBoard(me.board, 0.34, false);
      } else if (skillId === 'slime_splat') {
        me.board.slimeSplatTimer = 3.2;
        me.board.slimeSplatMax = 4.0;
        me.board.slimeImpactTimer = 0.38;
        me.board.slimeColour = '#4de6c8';
        me.board.slimeCorner = 'right';
        B.applySlimeSplatImpact(me.board, false, 'right');
        B.stepBoard(me.board, 0.20, false);
      }
      if (!onSelf && sk.target === 'rival' && targetId !== 'boss') {
        M.spawnSpellArc(match, me.id, targetId, { icon: sk.icon, colour: sk.colour, label: sk.shortName, isSkillOrb: true, duration: 10 });
        match.spellArcs[match.spellArcs.length - 1].timer = 5.2;
        const rv = M.getPlayer(match, targetId);
        if (rv) {
          rv.hitShakeTimer = 0.42;
          rv.edgeFlashTimer = 0.55;
          match.impactBursts.push({ id: ++match.arcSeq, targetId, colour: sk.colour, timer: 0.16, duration: 0.46, isSkillOrb: true });
        }
      }
      me.petCastTimer = 0.45;
      me.petAtkTimer = 0.55;
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      return { ok: true, skillId, cutInActive: match.cutIns.length > 0 };
    },
    triggerBubblePopDemo() {
      if (!match) return { ok: false };
      const me = M.getPlayer(match, localPlayerId);
      if (!me) return { ok: false };
      me.board.bubbleShield = false;
      me.shieldPopTimer = 0.52;
      B.triggerBubbleShieldPop(me.board);
      B.stepBoard(me.board, 0.22, false);
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      return { ok: true };
    },
    triggerFrostShatterDemo() {
      if (!match) return { ok: false };
      const me = M.getPlayer(match, localPlayerId);
      if (!me) return { ok: false };
      me.board.frostLockTimer = 0;
      B.triggerFrostShatter(me.board);
      B.stepBoard(me.board, 0.18, false);
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      return { ok: true };
    },
    triggerTrickFxDemo(trickId) {
      if (!match) return { ok: false };
      const me = M.getPlayer(match, localPlayerId);
      if (!me) return { ok: false };
      match.cutIns = [];
      if (trickId === 'giggle_twist') {
        B.applyGiggleTwist(me.board, false);
        if (me.board.giggleTwistFx) me.board.giggleTwistFx.timer = me.board.giggleTwistFx.maxTimer * 0.55;
      } else if (trickId === 'mystery_ribbon') {
        me.board.mysteryRibbonRemaining = 2;
        me.board.mysteryRibbonKid = false;
        me.board.mysteryRibbonPopTimer = 0.35;
        me.board.mysteryRibbonPopMax = 0.58;
      } else if (trickId === 'magnet_fix') {
        // Ensure a visible gap so magnet moves blocks
        me.board.grid[C.TOTAL_ROWS - 1][4] = 0;
        me.board.grid[C.TOTAL_ROWS - 2][4] = 3;
        me.board.grid[C.TOTAL_ROWS - 3][4] = 5;
        B.applyMagnetFix(me.board);
        if (me.board.magnetFixFx) me.board.magnetFixFx.timer = me.board.magnetFixFx.maxTimer * 0.55;
      } else if (trickId === 'row_scrambler') {
        B.applyRowScrambler(me.board, false);
        if (me.board.rowScrambleFx) me.board.rowScrambleFx.timer = me.board.rowScrambleFx.maxTimer * 0.55;
      } else if (trickId === 'mirror_flip') {
        me.board.mirrorFlipTimer = 4.6;
        me.board.mirrorSheenTimer = 0.34;
        me.board.mirrorSheenMax = 0.65;
        me.board.mirrorSheenKid = false;
      }
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      return { ok: true, trickId };
    },
    clearCutIns() {
      if (!match) return;
      match.cutIns = [];
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
    triggerBossVictory() {
      if (!match || !match.boss) return;
      const me = M.getPlayer(match, localPlayerId);
      M.dealBossDamage(match, me, match.boss.hp + 10);
      victoryShown = true;
      victoryOpenedAt = performance.now();
      ui.showVictoryDialog(match, false);
    },
    openHowToPlay() { ui.openHowToPlayDialog(); },
    closeHowToPlay() { ui.closeHowToPlayDialog(); },
    openSkillPicker() { ui.openSkillPickerDialog(); },
    closeSkillPicker() { ui.closeSkillPickerDialog(); },
    openPause() {
      isPaused = true;
      ui.openSettingsDialog(true, false, match ? match.mode : null, match ? !!match.pureClassic : false, match ? !!match.isTeams : false);
    },
    closePause() {
      ui.closeSettingsDialog();
      isPaused = false;
    },
    triggerDemoVictory() {
      if (!match) return;
      match.status = 'finished';
      match.winnerId = localPlayerId;
      victoryShown = true;
      victoryOpenedAt = performance.now();
      ui.showVictoryDialog(match, false);
    },
    setComfort(opts) {
      if (opts.flipControls != null) prefs.flipControls = !!opts.flipControls;
      if (opts.thumbSpacing) prefs.thumbSpacing = opts.thumbSpacing;
      if (opts.qualityMode) {
        prefs.qualityMode = opts.qualityMode;
        if (R && R.setQuality) R.setQuality(opts.qualityMode === 'auto' ? 'high' : opts.qualityMode);
      }
      if (opts.skillCutIns) {
        prefs.skillCutIns = opts.skillCutIns;
        if (match) match.skillCutIns = opts.skillCutIns;
      }
      if (opts.screenShake != null) {
        prefs.screenShake = !!opts.screenShake;
        if (match) match.screenShake = prefs.screenShake;
      }
      ui.applyComfortClasses(prefs, match ? match.arena : null);
    },
    setHitPause(sec) {
      if (!match) return;
      const me = M.getPlayer(match, localPlayerId);
      if (me && me.board) me.board.hitPauseTimer = sec || 0;
    },
    performAction(action) {
      performAction(action);
      return window.__SB_TEST__.getState();
    },
    useSkillSlot(idx) {
      if (!match) return { ok: false };
      const res = M.useSkill(match, localPlayerId, idx);
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      return res;
    },
    buyTrickSlot(idx) {
      if (!match) return { ok: false };
      const res = M.buyTrick(match, localPlayerId, idx);
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      return res;
    },
    stepDemo(sec) {
      if (!match) return;
      const steps = Math.max(1, Math.ceil((sec || 0.1) / 0.05));
      const dt = (sec || 0.1) / steps;
      for (let i = 0; i < steps; i++) M.stepMatch(match, dt);
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
    rematch() {
      if (!match) return;
      M.resetForRematch(match);
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
    },
    returnToLobby() {
      match = null;
      ui.showLobbyView();
      refreshLobby();
    },
    createMockRoom() {
      const hub = Net.createMockHub();
      lobbyMode = 'room';
      roomCtrl = Net.createRoomHost({
        profile: getLocalProfile(),
        pureClassic: prefs.pureClassic,
        transport: hub,
        onState: (st) => { roomState = st; refreshLobby(); },
        onEvent: handleRoomEvent,
        onError: () => {},
      });
      roomState = roomCtrl.getState();
      refreshLobby();
      return { code: roomCtrl.code, link: Net.buildJoinLink(roomCtrl.code) };
    },
  };

  const devTools = DevToolsMod ? DevToolsMod.createDevTools({
    getContext() {
      const me = match ? M.getPlayer(match, localPlayerId) : null;
      return {
        inMatch: !!match,
        matchMode: match ? match.mode : null,
        arenaId: match ? match.arena : (prefs ? prefs.arena : 'windmill_meadow'),
        petId: me ? me.petId : (prefs ? prefs.petId : 'sparky'),
        perfVisible: !!perfState.visible,
      };
    },
    closeSettings() {
      ui.closeSettingsDialog();
      isPaused = false;
    },
    onToast(msg) {
      ui.showToast(msg);
    },
    onEnterSkillLab() {
      if (roomCtrl) return;
      startSkillLab();
    },
    onExitSkillLab() {
      clearAllRepeats();
      match = null;
      isPaused = false;
      ui.showLobbyView();
      refreshLobby();
    },
    onTriggerSkill(skillId) {
      if (!match || roomCtrl || match.status !== 'playing') return { ok: false };
      if ((match.countdownTimer || 0) > 0) match.countdownTimer = 0;
      const res = M.devTriggerSkill(match, localPlayerId, skillId, 'self');
      if (res.ok) {
        if (A.playSkillSfx) A.playSkillSfx(skillId);
        else A.playSkill();
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      }
      return res;
    },
    onTriggerTrick(trickId, _targetChoice, forceKidVariant) {
      if (!match || roomCtrl || match.status !== 'playing') return { ok: false };
      if ((match.countdownTimer || 0) > 0) match.countdownTimer = 0;
      const res = M.devTriggerTrick(match, localPlayerId, trickId, 'self', forceKidVariant);
      if (res.ok) {
        if (A.playTrickSfx) A.playTrickSfx(trickId);
        else A.playTrick();
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      }
      return res;
    },
    onResetLabStack(rows) {
      if (!match || roomCtrl) return { ok: false };
      const res = M.devResetLabStack(match, localPlayerId, rows || 5);
      if (res && res.ok) {
        A.playButton();
        ui.showToast('🔄 Sample stack reset!');
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      }
      return res;
    },
    onSendTestHit(rows) {
      if (!match || roomCtrl) return { ok: false };
      const res = M.devSendTestHit(match, localPlayerId, rows || 2);
      if (res && res.ok) {
        if (res.blockedByShield) {
          A.playSkill();
          ui.showToast('🫧 Bubble Shield blocked the Test Hit!');
        } else {
          A.playTrick();
          ui.showToast(`💥 Test Hit delivered (+${res.appliedRows} rows)!`);
        }
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      }
      return res;
    },
    onClearBottomLine() {
      if (!match || roomCtrl) return { ok: false };
      const res = M.devClearBottomLine(match, localPlayerId);
      if (res && res.ok) {
        A.playClear(res.paintBlasted > 0 ? 4 : 1, 1);
        if (res.slimeWashed > 0) {
          ui.showToast(`🫧 Washed sticky slime off ${res.slimeWashed} block${res.slimeWashed === 1 ? '' : 's'}! Clear again to pop!`);
        } else {
          ui.showToast(res.paintBlasted > 0
            ? `🌈 Rainbow Pop! Cleared line + ${res.paintBlasted} painted blocks!`
            : '✨ Bottom line cleared!');
        }
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      }
      return res;
    },
    onClearBoard() {
      if (!match || roomCtrl) return { ok: false };
      const me = M.getPlayer(match, localPlayerId);
      if (!me) return { ok: false };
      const res = B.clearBoardGrid(me.board);
      A.playButton();
      ui.showToast('🧹 Board cleared!');
      ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      return res;
    },
    onSetAutoFall(autoFallOn) {
      if (!match || roomCtrl) return;
      const me = M.getPlayer(match, localPlayerId);
      if (me && me.board) me.board.devPauseFalling = !autoFallOn;
      A.playButton();
      ui.showToast(autoFallOn ? '▶ Auto-Fall On' : '⏸ Auto-Fall Off');
    },
    onSwitchPet(petId) {
      if (!C.PETS[petId]) return;
      prefs.petId = petId;
      ui.savePrefs(prefs);
      if (match) {
        const me = M.getPlayer(match, localPlayerId);
        if (me) me.petId = petId;
        ui.updateMatchHUD(match, localPlayerId, assets, elapsedRenderSec);
      } else {
        refreshLobby();
      }
      A.playButton();
      ui.showToast(`${C.PETS[petId].badge} Switched Pet to ${C.PETS[petId].name}!`);
    },
    onSwitchArena(arenaId) {
      if (!C.ARENAS[arenaId]) return;
      prefs.arena = arenaId;
      ui.savePrefs(prefs);
      if (match) {
        match.arena = arenaId;
      }
      ui.applyComfortClasses(prefs, arenaId);
      const bg = document.getElementById('meadowBackdropCanvas');
      if (bg && R && R.renderMeadowBackdrop) {
        R.renderMeadowBackdrop(bg, elapsedRenderSec, false, !!(match && match.sunsetFever), arenaId, true);
      }
      if (!match) refreshLobby();
      A.playButton();
      ui.showToast(`${C.ARENAS[arenaId].icon} Arena: ${C.ARENAS[arenaId].name}`);
    },
    onTogglePerfOverlay() {
      perfState.visible = !perfState.visible;
      updatePerfOverlay(performance.now() + 300);
      A.playButton();
    },
  }) : null;

  window.__SB_DEV__ = devTools;

  async function init() {
    bindEvents();
    if (devTools) devTools.bindEvents();
    const urlCode = Net.parseRoomCodeFromSearch();
    if (urlCode) {
      lobbyMode = 'room';
      document.getElementById('roomCodeInput').value = urlCode;
    }
    refreshLobby();
    assets = await R.loadAssets();
    requestAnimationFrame(tick);
  }

  init();
})();
