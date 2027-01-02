/* js/audio.js — Cosy Zero-Asset Web Audio BGM & Custom SFX Synthesizer for Starlight Blocks */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksAudio = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  let ctx = null;
  let muted = false;
  let musicMuted = false;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmState = { active: false, mode: 'versus', arenaId: 'windmill_meadow', fever: false };

  function ensureContext() {
    if (muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch (_) {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      try {
        ctx.resume();
      } catch (_) {}
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, delay, endFreq) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + (delay || 0);
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(40, freq), now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.08, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.025);
    } catch (_) {}
  }

  // Cosy zero-asset storybook melodies per Arena & Mode
  const ARENA_MELODIES = {
    windmill_meadow: [523.25, 659.25, 783.99, 659.25, 587.33, 739.99, 880.0, 739.99, 523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33],
    arctic_pairs: [659.25, 783.99, 987.77, 783.99, 587.33, 783.99, 880.0, 783.99, 523.25, 659.25, 783.99, 987.77, 1046.5, 987.77, 783.99, 659.25],
    mushroom_forest: [440.0, 523.25, 659.25, 587.33, 493.88, 587.33, 739.99, 659.25, 440.0, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 493.88],
  };

  const BOSS_BASS = [130.81, 0, 146.83, 130.81, 164.81, 0, 146.83, 110.0];

  function clearBgmLoop() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function scheduleBgmLoop() {
    clearBgmLoop();
    if (!bgmState.active || muted || musicMuted || typeof window === 'undefined') return;
    if (bgmState.mode === 'skill_lab') return;
    const isBoss = bgmState.mode === 'coop_boss';
    const baseMs = isBoss ? 240 : 285;
    const stepMs = bgmState.fever ? Math.round(baseMs * 0.80) : baseMs;
    bgmTimer = setInterval(() => {
      if (!bgmState.active || muted || musicMuted) {
        clearBgmLoop();
        return;
      }
      if (!ctx || ctx.state !== 'running') return;
      const notes = ARENA_MELODIES[bgmState.arenaId] || ARENA_MELODIES.windmill_meadow;
      const idx = bgmStep % notes.length;
      const note = notes[idx] * (bgmState.fever ? 1.06 : 1.0);
      const leadWave = bgmState.arenaId === 'arctic_pairs' ? 'sine' : 'triangle';
      tone(note, 0.19, leadWave, 0.024, 0, note * 1.005);
      if (isBoss) {
        const bNote = BOSS_BASS[bgmStep % BOSS_BASS.length];
        if (bNote > 0) tone(bNote, 0.17, 'triangle', 0.036, 0, bNote * 0.98);
      } else if (bgmStep % 4 === 0) {
        tone(note * 0.5, 0.28, 'sine', 0.02, 0);
      }
      bgmStep = (bgmStep + 1) % 64;
    }, stepMs);
  }

  function startBgm(mode, arenaId) {
    bgmState.active = true;
    bgmState.mode = mode || 'versus';
    bgmState.arenaId = arenaId || 'windmill_meadow';
    bgmStep = 0;
    scheduleBgmLoop();
  }

  function setFeverMode(flag) {
    const next = !!flag;
    if (bgmState.fever === next) return;
    bgmState.fever = next;
    if (bgmState.active) scheduleBgmLoop();
  }

  function stopBgm() {
    bgmState.active = false;
    bgmState.fever = false;
    clearBgmLoop();
  }

  function playSkill() {
    tone(523.25, 0.1, 'sine', 0.08, 0, 783.99);
    tone(783.99, 0.16, 'triangle', 0.08, 0.07, 1174.66);
  }

  function playTrick() {
    tone(587.33, 0.09, 'sine', 0.08, 0, 880);
    tone(783.99, 0.13, 'triangle', 0.075, 0.07, 1046.5);
  }

  function playSkillSfx(skillId) {
    switch (skillId) {
      case 'star_sweep':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => tone(n, 0.11, 'triangle', 0.075, i * 0.038, n * 1.05));
        return;
      case 'bubble_shield':
        tone(420, 0.12, 'sine', 0.07, 0, 760);
        tone(680, 0.16, 'sine', 0.065, 0.07, 1020);
        return;
      case 'golden_drop':
        tone(880, 0.1, 'sine', 0.08, 0, 1174.66);
        tone(1174.66, 0.15, 'triangle', 0.075, 0.06, 1567.98);
        return;
      case 'rainbow_beam':
        tone(440, 0.24, 'sine', 0.08, 0, 1480);
        tone(660, 0.22, 'triangle', 0.065, 0.04, 1760);
        return;
      case 'spark_bomb':
        tone(220, 0.14, 'sawtooth', 0.07, 0, 92);
        tone(620, 0.14, 'triangle', 0.075, 0.05, 980);
        return;
      case 'magic_paintbrush':
        [587.33, 698.46, 880, 1046.5].forEach((n, i) => tone(n, 0.12, 'sine', 0.075, i * 0.04, n * 1.08));
        return;
      case 'frost_lock':
        tone(1244.5, 0.14, 'sine', 0.07, 0, 987.77);
        tone(1480.0, 0.18, 'triangle', 0.065, 0.06, 1174.66);
        return;
      case 'dragon_blast':
        tone(175, 0.22, 'sawtooth', 0.075, 0, 95);
        tone(340, 0.18, 'triangle', 0.075, 0.04, 520);
        return;
      case 'slime_splat':
        tone(240, 0.11, 'sine', 0.085, 0, 145);
        tone(165, 0.16, 'triangle', 0.08, 0.08, 310);
        return;
      case 'thunder_zap':
        tone(960, 0.07, 'sawtooth', 0.075, 0, 280);
        tone(740, 0.09, 'sawtooth', 0.07, 0.06, 210);
        tone(1120, 0.11, 'triangle', 0.07, 0.12, 340);
        return;
      default:
        playSkill();
    }
  }

  function playTrickSfx(trickId) {
    switch (trickId) {
      case 'giggle_twist':
        tone(520, 0.08, 'sine', 0.075, 0, 820);
        tone(820, 0.08, 'sine', 0.075, 0.06, 560);
        tone(680, 0.1, 'triangle', 0.07, 0.12, 980);
        return;
      case 'mystery_ribbon':
        tone(659.25, 0.09, 'triangle', 0.075, 0, 783.99);
        tone(987.77, 0.14, 'sine', 0.075, 0.07, 1318.5);
        return;
      case 'magnet_fix':
        tone(320, 0.14, 'sine', 0.075, 0, 640);
        tone(480, 0.16, 'triangle', 0.07, 0.05, 880);
        return;
      case 'row_scrambler':
        tone(280, 0.08, 'triangle', 0.08, 0, 460);
        tone(390, 0.1, 'triangle', 0.075, 0.07, 290);
        return;
      case 'mirror_flip':
        tone(880, 0.16, 'sine', 0.07, 0, 1318.5);
        tone(1318.5, 0.18, 'sine', 0.065, 0.07, 880);
        return;
      default:
        playTrick();
    }
  }

  function playPetChirp(petId) {
    switch (petId) {
      case 'sparky':
        tone(540, 0.07, 'triangle', 0.065, 0, 860);
        tone(760, 0.09, 'sine', 0.06, 0.06, 1040);
        return;
      case 'bloop':
        tone(290, 0.09, 'sine', 0.07, 0, 520);
        tone(430, 0.11, 'sine', 0.065, 0.07, 680);
        return;
      case 'mocha':
        tone(780, 0.08, 'sine', 0.06, 0, 660);
        tone(880, 0.11, 'sine', 0.06, 0.07, 980);
        return;
      case 'rexy':
        tone(240, 0.075, 'triangle', 0.07, 0, 380);
        tone(340, 0.09, 'triangle', 0.065, 0.06, 460);
        return;
      default:
        tone(580, 0.08, 'sine', 0.06, 0, 780);
    }
  }

  return {
    setMuted(flag) {
      muted = !!flag;
      if (muted) clearBgmLoop();
      else if (bgmState.active && !musicMuted) scheduleBgmLoop();
    },
    isMuted() {
      return muted;
    },
    setMusicMuted(flag) {
      musicMuted = !!flag;
      if (musicMuted) clearBgmLoop();
      else if (bgmState.active && !muted) scheduleBgmLoop();
    },
    isMusicMuted() {
      return musicMuted;
    },
    startBgm,
    setFeverMode,
    stopBgm,
    playMove() {
      tone(320, 0.045, 'triangle', 0.045, 0, 360);
    },
    playRotate() {
      tone(460, 0.065, 'sine', 0.06, 0, 640);
    },
    playHardDrop() {
      tone(165, 0.095, 'triangle', 0.095, 0, 88);
      tone(320, 0.05, 'sine', 0.05, 0.01, 220);
    },
    playLock() {
      tone(210, 0.08, 'triangle', 0.075, 0, 145);
    },
    playCountdown(step) {
      if (step <= 0) {
        tone(783.99, 0.14, 'triangle', 0.085, 0, 1046.5);
        tone(1046.5, 0.22, 'sine', 0.08, 0.07, 1318.5);
      } else {
        tone(440 + (3 - Math.min(3, step)) * 55, 0.1, 'triangle', 0.07, 0);
      }
    },
    playWarning() {
      tone(620, 0.09, 'triangle', 0.075, 0, 520);
      tone(620, 0.11, 'triangle', 0.075, 0.11, 480);
    },
    playCoin() {
      tone(987.77, 0.07, 'sine', 0.06, 0, 1318.5);
      tone(1318.5, 0.11, 'triangle', 0.055, 0.05, 1567.98);
    },
    playPetChirp,
    playSkillSfx,
    playTrickSfx,
    playClear(lines, combo) {
      const pitchMult = Math.min(1.55, 1 + Math.max(0, (combo || 1) - 1) * 0.085);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const count = Math.max(1, Math.min(4, lines || 1));
      for (let i = 0; i < count; i++) {
        const f = notes[i] * pitchMult;
        tone(f, 0.14, 'triangle', 0.09, i * 0.05, f * 1.04);
      }
      if (count >= 4) {
        tone(1318.5 * pitchMult, 0.28, 'sine', 0.09, 0.20, 1567.98 * pitchMult);
        tone(1567.98 * pitchMult, 0.30, 'triangle', 0.075, 0.26, 2093.0 * Math.min(1.2, pitchMult));
      }
    },
    playBombBlast() {
      tone(140, 0.18, 'sawtooth', 0.085, 0, 58);
      tone(520, 0.14, 'triangle', 0.08, 0.04, 880);
    },
    playChainPop() {
      [587.33, 739.99, 880, 1174.66].forEach((n, i) => {
        tone(n, 0.13, 'sine', 0.085, i * 0.045, n * 1.06);
      });
    },
    playAttack() {
      tone(440, 0.12, 'triangle', 0.07, 0, 690);
      tone(660, 0.14, 'sine', 0.06, 0.06, 880);
    },
    playTrick,
    playSkill,
    playRescue() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        tone(n, 0.16, 'sine', 0.085, i * 0.065);
      });
    },
    playKO() {
      tone(392, 0.16, 'triangle', 0.08, 0, 293.66);
      tone(293.66, 0.24, 'triangle', 0.075, 0.14, 196);
    },
    playVictory() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => {
        tone(n, 0.19, 'triangle', 0.09, i * 0.08);
      });
    },
    playBossHit() {
      tone(340, 0.11, 'triangle', 0.095, 0, 185);
      tone(580, 0.12, 'sine', 0.08, 0.04, 920);
    },
    playBossCast() {
      tone(220, 0.16, 'sawtooth', 0.075, 0, 330);
      tone(330, 0.18, 'triangle', 0.085, 0.09, 493.88);
      tone(493.88, 0.24, 'triangle', 0.09, 0.18, 659.25);
    },
    playBossThrow() {
      tone(280, 0.12, 'triangle', 0.085, 0, 140);
      tone(440, 0.09, 'sine', 0.06, 0.06, 220);
    },
    playSosAlert() {
      tone(659.25, 0.11, 'triangle', 0.08, 0, 783.99);
      tone(880, 0.15, 'sine', 0.085, 0.11, 1046.5);
    },
    playTeamRescue() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => {
        tone(n, 0.15, 'sine', 0.08, i * 0.05, n * 1.03);
      });
    },
    playPetUltimate() {
      [392, 523.25, 659.25, 783.99, 1046.5, 1567.98].forEach((n, i) => {
        tone(n, 0.18, i % 2 === 0 ? 'triangle' : 'sine', 0.09, i * 0.048, n * 1.04);
      });
    },
    playPartyEvent() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        tone(n, 0.12, 'sine', 0.075, i * 0.05);
      });
    },
    playButton() {
      tone(520, 0.055, 'sine', 0.055, 0, 640);
    },
  };
});
