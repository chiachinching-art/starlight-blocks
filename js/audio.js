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
      tone(460, 0.065, 'sine', 0.06, 0, 620);
    },
    playLock() {
      tone(210, 0.08, 'triangle', 0.075, 0, 145);
    },
    playClear(lines) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const count = Math.max(1, Math.min(4, lines || 1));
      for (let i = 0; i < count; i++) {
        tone(notes[i], 0.14, 'triangle', 0.09, i * 0.055, notes[i] * 1.04);
      }
      if (count >= 4) {
        tone(1318.5, 0.24, 'sine', 0.08, 0.22, 1567.98);
      }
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
