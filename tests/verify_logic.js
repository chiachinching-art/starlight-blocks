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
// Task 2: Pure 10x20 Board Engine
// ============================================================================
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('test_ghost_exact_grid_alignment', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const b = B.createBoard({ difficulty: 'family', rng: makeRng(42) });
  // Create uneven terrain on bottom 3 rows
  for (let x = 0; x < C.COLS; x++) {
    if (x % 2 === 0) b.grid[C.TOTAL_ROWS - 1][x] = 9;
    if (x === 4 || x === 5) b.grid[C.TOTAL_ROWS - 2][x] = 9;
  }
  for (const type of ['I', 'O', 'T', 'S', 'Z', 'J', 'L', 'H1']) {
    for (let rot = 0; rot < 4; rot++) {
      b.active = { type, rot, x: 3, y: C.BUFFER_ROWS };
      const activeCells = B.getActiveCells(b.active);
      const ghost = B.computeGhostPiece(b);
      assertEqual(ghost.cells.length, activeCells.length, `Ghost cell count for ${type} r${rot}`);
      for (let i = 0; i < ghost.cells.length; i++) {
        assertEqual(ghost.cells[i].x, activeCells[i].x, `Ghost x matches active x for ${type}`);
        assertEqual(ghost.cells[i].y, activeCells[i].y + ghost.dropDistance, `Ghost y delta exact for ${type}`);
        assert(ghost.cells[i].x >= 0 && ghost.cells[i].x < C.COLS, 'Ghost inside 10-col bounds');
        assert(ghost.cells[i].y < C.TOTAL_ROWS, 'Ghost above floor');
        assertEqual(b.grid[ghost.cells[i].y][ghost.cells[i].x], 0, 'Ghost does not overlap occupied cell');
      }
      // Verify 1 row lower would collide
      const lowerBlocked = ghost.cells.some((c) => c.y + 1 >= C.TOTAL_ROWS || b.grid[c.y + 1][c.x] !== 0);
      assert(lowerBlocked, `Ghost for ${type} r${rot} must rest directly on floor/stack`);
    }
  }
});

test('test_hold_once_per_drop_and_wall_kicks', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const b = B.createBoard({ difficulty: 'family', rng: makeRng(7) });
  const firstType = b.active.type;
  assertEqual(B.holdPiece(b), true, 'First HOLD succeeds');
  assertEqual(b.holdType, firstType, 'HOLD stores first piece');
  assertEqual(B.holdPiece(b), false, 'Immediate second HOLD blocked until next lock');
  B.hardDrop(b);
  assertEqual(B.holdPiece(b), true, 'HOLD unlocks after hardDrop');

  // Test I piece wall kick flush against left & right walls without overwriting locked blocks
  b.grid[C.TOTAL_ROWS - 1][0] = 3;
  b.active = { type: 'I', rot: 1, x: -2, y: C.BUFFER_ROWS + 5 };
  // Move inside valid left wall first
  b.active.x = -1;
  if (!B.getActiveCells(b.active).every((c) => c.x >= 0 && c.x < C.COLS)) b.active.x = 0;
  assertEqual(B.rotatePiece(b, 1), true, 'I piece wall kick near left wall');
  for (const c of B.getActiveCells(b.active)) {
    assert(c.x >= 0 && c.x < C.COLS && c.y >= 0 && c.y < C.TOTAL_ROWS, 'Wall-kicked cell inside bounds');
  }
  b.active = { type: 'I', rot: 1, x: 7, y: C.BUFFER_ROWS + 5 };
  assertEqual(B.rotatePiece(b, 1), true, 'I piece wall kick near right wall');
  for (const c of B.getActiveCells(b.active)) {
    assert(c.x >= 0 && c.x < C.COLS && c.y >= 0 && c.y < C.TOTAL_ROWS, 'Right wall-kicked cell inside bounds');
  }
  assertEqual(b.grid[C.TOTAL_ROWS - 1][0], 3, 'Locked cell never overwritten');
});

test('test_kid_helper_cube_and_halved_garbage', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const kid = B.createBoard({ difficulty: 'kid', rng: makeRng(11) });
  const spawnedTypes = [kid.active.type];
  for (let i = 0; i < 12; i++) {
    B.hardDrop(kid);
    if (kid.active) spawnedTypes.push(kid.active.type);
  }
  assert(spawnedTypes.includes('H1'), 'Kid difficulty spawns 1x1 helper cubes');

  const g1 = B.queueGarbage(kid, 1);
  assertEqual(g1.queued, 0, 'Kid halves 1-row nudge to 0');
  const g4 = B.queueGarbage(kid, 4);
  assertEqual(g4.queued, 2, 'Kid halves 4-row attack to 2');
  // Expire warning timer and apply garbage
  kid.pendingGarbage.forEach((p) => { p.timer = 0; });
  B.applyPendingGarbage(kid);
  // Kid garbage rows have a friendly 2-cell easy gap
  const bottomRow = kid.grid[C.TOTAL_ROWS - 1];
  const emptyCount = bottomRow.filter((v) => v === 0).length;
  assertEqual(emptyCount, 2, 'Kid garbage row has 2-cell easy gap');
});

test('test_pro_counter_and_cancel', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const pro = B.createBoard({ difficulty: 'pro', rng: makeRng(19) });
  B.queueGarbage(pro, 2);
  assertEqual(B.getPendingGarbageTotal(pro), 2, 'Pro has 2 pending warning rows');

  // Helper to fill bottom N rows leaving col 0 empty for an I/H1 drop
  const fillRowsWithGap = (count) => {
    for (let r = 0; r < C.TOTAL_ROWS; r++) pro.grid[r].fill(0);
    for (let i = 0; i < count; i++) {
      const y = C.TOTAL_ROWS - 1 - i;
      for (let x = 1; x < C.COLS; x++) pro.grid[y][x] = 6;
    }
  };

  // Non-combo 1-line clear generates 0 attack rows -> cancels 0 pending rows
  fillRowsWithGap(1);
  pro.combo = 0;
  pro.active = { type: 'H1', rot: 0, x: -1, y: C.BUFFER_ROWS }; // H1 offset is [1,1] so x=-1 -> col 0
  const r1 = B.hardDrop(pro);
  assertEqual(r1.linesCleared, 1, '1 line cleared');
  assertEqual(r1.attackSent, 0, 'Non-combo single sends 0');
  assertEqual(B.getPendingGarbageTotal(pro), 2, 'Non-combo single cancels 0 pending rows');

  // 2-line clear generates 1 attack row -> cancels 1 pending row (1 left)
  fillRowsWithGap(2);
  pro.combo = 0;
  pro.active = { type: 'O', rot: 0, x: -1, y: C.BUFFER_ROWS };
  for (let i = 0; i < 2; i++) pro.grid[C.TOTAL_ROWS - 1 - i][1] = 0;
  const r2 = B.hardDrop(pro);
  assertEqual(r2.linesCleared, 2, '2 lines cleared');
  assertEqual(r2.cancelledRows, 1, 'Double cancels 1 pending row');
  assertEqual(r2.attackSent, 0, 'No surplus after cancelling 1 of 2');
  assertEqual(B.getPendingGarbageTotal(pro), 1, '1 pending row remains');

  // 4-line clear generates 4 attack rows (+1 combo bonus = 5? Reset combo=0 first for pure 4)
  fillRowsWithGap(4);
  pro.combo = 0;
  pro.active = { type: 'I', rot: 3, x: -1, y: C.BUFFER_ROWS }; // I rot 3 col offset is x+1 = 0
  const r4 = B.hardDrop(pro);
  assertEqual(r4.linesCleared, 4, '4 lines cleared');
  assertEqual(r4.cancelledRows, 1, 'Quad cancels remaining 1 pending row');
  assertEqual(r4.attackSent, 3, 'Quad sends 3 surplus counter rows back');
  assertEqual(r4.countered, true, 'Countered flag set');
  assertEqual(B.getPendingGarbageTotal(pro), 0, '0 pending rows left');
});

test('test_board_power_effects', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const b = B.createBoard({ difficulty: 'family', rng: makeRng(33) });

  // Fill 4 bottom rows partially
  for (let i = 0; i < 4; i++) {
    const y = C.TOTAL_ROWS - 1 - i;
    b.grid[y][0] = 2;
    b.grid[y][1] = 2;
  }
  const sw = B.applyStarSweep(b);
  assertEqual(sw.clearedRows, 2, 'Star Sweep clears bottom 2 rows');
  assertEqual(B.getStackHeight(b), 2, 'Stack drops from 4 to 2');

  // Golden 1x1 Drop
  B.applyGoldenDrop(b);
  assertEqual(b.nextQueue[0], 'H1', 'Golden 1x1 Drop places H1 at front of NEXT queue');

  // Magnet Fix compacts floating overhang into gap below
  for (let r = 0; r < C.TOTAL_ROWS; r++) b.grid[r].fill(0);
  b.grid[C.TOTAL_ROWS - 3][4] = 5; // floating block 2 rows above floor
  const mag = B.applyMagnetFix(b);
  assert(mag.movedCells >= 1, 'Magnet Fix moves floating cells down');
  assertEqual(b.grid[C.TOTAL_ROWS - 1][4], 5, 'Floating cell dropped cleanly to bottom');

  // Row Scrambler normal vs Kid
  for (let i = 0; i < 4; i++) {
    const y = C.TOTAL_ROWS - 1 - i;
    b.grid[y].fill(0);
    b.grid[y][0] = 7;
  }
  const scKid = B.applyRowScrambler(b, true);
  assertEqual(scKid.rowsScrambled, 1, 'Kid Row Scrambler slides 1 row');
  const scNorm = B.applyRowScrambler(b, false);
  assert(scNorm.rowsScrambled >= 2 && scNorm.rowsScrambled <= 3, 'Normal Row Scrambler slides 2-3 rows');

  // Giggle Twist normal vs Kid
  b.active = { type: 'T', rot: 0, x: 4, y: C.BUFFER_ROWS + 2 };
  const twNorm = B.applyGiggleTwist(b, false);
  assertEqual(twNorm.twisted, true, 'Normal Giggle Twist spins active piece');
  assertEqual(b.active.rot, 1, 'Active T piece rotated to 1');

  b.active = { type: 'T', rot: 0, x: 4, y: C.BUFFER_ROWS + 2 };
  const twKid = B.applyGiggleTwist(b, true);
  assertEqual(twKid.twisted, true, 'Kid Giggle Twist queues twist on NEXT piece');
  assertEqual(b.active.rot, 0, 'Kid active piece untouched mid-fall');
  assertEqual(b.nextInitialRot, 1, 'Kid NEXT piece pre-spun once');

  // Rescue Clear removes bottom half up to 10 rows and grants 2.0s immunity
  for (let i = 0; i < 16; i++) b.grid[C.TOTAL_ROWS - 1 - i][2] = 4;
  const res = B.applyRescueClear(b);
  assertEqual(res.clearedRows, 8, 'Rescue Clear removes half of 16-row stack (8 rows)');
  assertEqual(B.getStackHeight(b), 8, 'Stack safely halved to 8');
  assertEqual(b.rescueImmunityTimer, 2.0, 'Rescue grants 2.0s immunity');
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
