'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const results = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, err });
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg || 'Value mismatch'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertDeepEqual(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg || 'Deep mismatch'}: expected ${b}, got ${a}`);
}

// ============================================================================
// Task 1: Starter Assets, Constants & Audio
// ============================================================================
const EXPECTED_ASSETS = [
  'map_windmill_meadow.webp',
  'pet_dragon.webp',
  'pet_dragon_atk.webp',
  'pet_slime_pup.webp',
  'pet_slime_pup_atk.webp',
  'pet_owl_chick.webp',
  'pet_owl_chick_atk.webp',
  'pet_dino.webp',
  'pet_dino_atk.webp',
];

test('test_assets_present', () => {
  for (const file of EXPECTED_ASSETS) {
    const full = path.join(ROOT, 'assets', file);
    assert(fs.existsSync(full), `Missing asset: ${file}`);
    assert(fs.statSync(full).size > 1000, `Asset looks empty: ${file}`);
  }
});

test('test_constants_spec_values', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  assertEqual(C.COLS, 10, 'COLS');
  assertEqual(C.VISIBLE_ROWS, 20, 'VISIBLE_ROWS');
  assertEqual(C.BUFFER_ROWS, 4, 'BUFFER_ROWS');
  assertEqual(C.TOTAL_ROWS, 24, 'TOTAL_ROWS');
  assertEqual(C.MIXED_MATCH_SECONDS, 180, 'MIXED_MATCH_SECONDS');
  assertEqual(C.KO_WINS_NEEDED, 2, 'KO_WINS_NEEDED');

  assertDeepEqual(Object.keys(C.PETS), ['sparky', 'bloop', 'mocha', 'rexy'], '4 starter pets');
  assertEqual(C.DIFFICULTIES.kid.hearts, 3, 'Kid hearts');
  assertEqual(C.DIFFICULTIES.family.hearts, 2, 'Family hearts');
  assertEqual(C.DIFFICULTIES.pro.hearts, 1, 'Pro hearts');
  assertEqual(C.DIFFICULTIES.kid.fallSec, 1.05, 'Kid fall speed');
  assertEqual(C.DIFFICULTIES.family.fallSec, 0.68, 'Family fall speed');
  assertEqual(C.DIFFICULTIES.pro.fallSec, 0.40, 'Pro fall speed');

  const skills = Object.values(C.SKILLS);
  assertEqual(skills.length, 6, '6 skills');
  assertEqual(skills.filter((s) => s.category === 'defence').length, 3, '3 defence skills');
  assertEqual(skills.filter((s) => s.category === 'mischief').length, 3, '3 mischief skills');

  assertEqual(C.TRICKS.giggle_twist.cost, 3, 'Giggle Twist cost');
  assertEqual(C.TRICKS.mystery_ribbon.cost, 4, 'Mystery Ribbon cost');
  assertEqual(C.TRICKS.magnet_fix.cost, 5, 'Magnet Fix cost');
  assertEqual(C.TRICKS.row_scrambler.cost, 6, 'Row Scrambler cost');
  assertEqual(C.TRICKS.mirror_flip.cost, 10, 'Mirror Flip cost');
  assert(C.SUPPORTER_STICKERS.length === 4, '4 supporter stickers');
});

test('test_british_english_copy', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const usRegex = /\b(color|colors|defense|defenses|center|centered|favorite|favorites|practice|sidelines)\b/i;
  const strings = [];
  (function walk(v) {
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  })(C);
  for (const s of strings) {
    assert(!usRegex.test(s), `American English found in constants: "${s}"`);
  }
});

test('test_audio_safe_noop', () => {
  const AudioMod = require(path.join(ROOT, 'js', 'audio.js'));
  AudioMod.setMuted(false);
  assertEqual(AudioMod.isMuted(), false, 'unmuted');
  AudioMod.playMove();
  AudioMod.playRotate();
  AudioMod.playLock();
  AudioMod.playClear(4);
  AudioMod.playAttack();
  AudioMod.playTrick();
  AudioMod.playSkill();
  AudioMod.playRescue();
  AudioMod.playKO();
  AudioMod.playVictory();
  AudioMod.playButton();
  AudioMod.setMuted(true);
  assertEqual(AudioMod.isMuted(), true, 'muted');
});

// ============================================================================
// Runner Summary
// ============================================================================
const passed = results.filter((r) => r.ok).length;
const failed = results.filter((r) => !r.ok);
for (const f of failed) {
  console.error(`FAIL ${f.name}: ${f.err && f.err.message ? f.err.message : f.err}`);
}
console.log(`verify_logic: ${passed}/${results.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
