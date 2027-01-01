/* js/audio.js — Cozy Zero-Asset Web Audio SFX Synthesizer for Starlight Blocks */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksAudio = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  let ctx = null;
  let muted = false;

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
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.08, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (_) {}
  }

  return {
    setMuted(flag) {
      muted = !!flag;
    },
    isMuted() {
      return muted;
    },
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
    playTrick() {
      tone(587.33, 0.09, 'sine', 0.08, 0, 880);
      tone(783.99, 0.13, 'triangle', 0.075, 0.07, 1046.5);
    },
    playSkill() {
      tone(523.25, 0.1, 'sine', 0.08, 0, 783.99);
      tone(783.99, 0.16, 'triangle', 0.08, 0.07, 1174.66);
    },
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
      tone(340, 0.11, 'triangle', 0.09, 0, 190);
      tone(580, 0.12, 'sine', 0.075, 0.04, 880);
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
