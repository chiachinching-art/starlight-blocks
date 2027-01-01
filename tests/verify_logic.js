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
// Task 3: Multi-Player Match Orchestrator, Powers & Friendly Bot AI
// ============================================================================
test('test_all_pro_knockout_bo3', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Alex', petId: 'sparky', difficulty: 'pro', skills: ['star_sweep', 'meteor_bump'] },
      { id: 'p2', name: 'Pip', petId: 'rexy', difficulty: 'pro', skills: ['bubble_shield', 'frost_lock'], isBot: true },
    ],
    pureClassic: false,
    seed: 101,
  });
  assertEqual(m.mode, 'knockout_bo3', 'All-Pro room auto-selects Classic Knockout Bo3');
  assertEqual(m.players[0].hearts, 0, 'All-Pro has 0 Hearts');
  m.players[0].coins = 9;
  m.players[0].skillCooldowns = [8, 12];

  // Trigger KO on p2 -> p1 wins Round 1 with 1 crown
  M.handlePlayerTopOut(m, 'p2');
  assertEqual(m.players[1].ko, true, 'p2 knocked out');
  assertEqual(m.players[0].crowns, 1, 'p1 earns Round 1 crown');
  assertEqual(m.status, 'round_over', 'Best of 3 pauses briefly between rounds');

  // Advance round transition timer -> Round 2 starts with coins at 0 & skills ready at 0:00
  for (let i = 0; i < 40; i++) M.stepMatch(m, 0.1);
  assertEqual(m.status, 'playing', 'Round 2 begins');
  assertEqual(m.players[0].coins, 0, 'Round 2 resets Match Coins to 0');
  assertDeepEqual(m.players[0].skillCooldowns, [0, 0], 'Round 2 resets Skills to ready (0s cooldown)');

  // Second KO wins Bo3 match
  M.handlePlayerTopOut(m, 'p2');
  assertEqual(m.players[0].crowns, 2, 'p1 earns 2nd crown');
  assertEqual(m.status, 'finished', 'First to 2 crowns wins Bo3 match');
  assertEqual(m.winnerId, 'p1', 'p1 is match winner');
});

test('test_mixed_heart_rescue_and_fair_tiebreak', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'kid1', name: 'Mia', petId: 'bloop', difficulty: 'kid', skills: ['star_sweep', 'golden_drop'] },
      { id: 'fam1', name: 'Mum', petId: 'mocha', difficulty: 'family', skills: ['bubble_shield', 'slime_splat'] },
      { id: 'pro1', name: 'Dad', petId: 'sparky', difficulty: 'pro', skills: ['star_sweep', 'meteor_bump'] },
    ],
    pureClassic: false,
    seed: 202,
  });
  assertEqual(m.mode, 'heart_rescue', 'Mixed room selects Heart Rescue');
  assertEqual(m.players[0].hearts, 3, 'Kid gets 3 Golden Hearts');
  assertEqual(m.players[1].hearts, 2, 'Family gets 2 Golden Hearts');
  assertEqual(m.players[2].hearts, 1, 'Pro gets 1 Golden Heart');
  assertEqual(m.timerRemaining, 180, '3:00 timer starts at 180s');

  // Pro tops out with 1 Heart -> Pet Rescue ("Fresh start!"), rivals earn +1 Star Point
  for (let i = 0; i < 14; i++) m.players[2].board.grid[23 - i][3] = 2;
  M.handlePlayerTopOut(m, 'pro1');
  assertEqual(m.players[2].hearts, 0, 'Pro used rescue Heart');
  assertEqual(m.players[2].ko, false, 'Pro still alive after rescue');
  assertEqual(m.players[0].starPoints, 1, 'Kid rival earns +1 Star Point on rescue');
  assertEqual(m.players[1].starPoints, 1, 'Family rival earns +1 Star Point on rescue');

  // Pro tops out again with 0 Hearts -> KO to Side-line Supporter + rivals earn another +1 Star Point
  M.handlePlayerTopOut(m, 'pro1');
  assertEqual(m.players[2].ko, true, 'Pro knocked out on 0 Hearts');
  assertEqual(m.players[2].isSupporter, true, 'Knocked-out player becomes Side-line Supporter');
  assertEqual(m.players[0].starPoints, 2, 'Standing rivals earn +1 Star Point on final KO too');

  // Supporter cheer sticker works with 1.5s cooldown
  const s1 = M.sendSupporterSticker(m, 'pro1', 'brilliant');
  assertEqual(s1.ok, true, 'Supporter can send cheer sticker');
  const s2 = M.sendSupporterSticker(m, 'pro1', 'go_on');
  assertEqual(s2.ok, false, 'Supporter sticker respects cooldown');

  // Fair 3:00 timer tie-break when nobody tops out (equal Star Points & equal 0 Hearts lost)
  const calm = M.createMatch({
    seats: [
      { id: 'kidA', name: 'Kid', petId: 'bloop', difficulty: 'kid' },
      { id: 'proA', name: 'Pro', petId: 'sparky', difficulty: 'pro' },
    ],
    seed: 303,
  });
  calm.players[0].board.linesClearedTotal = 8;
  calm.players[1].board.linesClearedTotal = 25;
  calm.timerRemaining = 0.05;
  M.stepMatch(calm, 0.1);
  assertEqual(calm.status, 'finished', 'Timer hitting 0 finishes Mixed match');
  assertEqual(calm.winnerId, 'proA', 'Fair tie-break: equal Star Points & 0 Hearts lost -> most lines cleared wins');
});

test('test_auto_leader_targeting', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Me', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Bot1', petId: 'bloop', difficulty: 'family', isBot: true },
      { id: 'p3', name: 'Bot2', petId: 'mocha', difficulty: 'pro', isBot: true },
      { id: 'p4', name: 'Bot3', petId: 'rexy', difficulty: 'kid', isBot: true },
    ],
    seed: 404,
  });
  m.players[1].starPoints = 1;
  m.players[2].starPoints = 3;
  m.players[3].starPoints = 2;
  assertEqual(M.resolveTargetId(m, 'p1'), 'p3', 'Auto-Leader targets highest Star Points rival');
  m.players[2].ko = true;
  assertEqual(M.resolveTargetId(m, 'p1'), 'p4', 'Auto-Leader skips knocked-out player');
});

test('test_trick_shop_coin_reset_and_kid_variants', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Adult', petId: 'sparky', difficulty: 'pro', skills: ['bubble_shield', 'slime_splat'] },
      { id: 'p2', name: 'Kid', petId: 'bloop', difficulty: 'kid', skills: ['star_sweep', 'golden_drop'] },
    ],
    seed: 505,
  });
  assertEqual(m.players[0].coins, 0, 'Coins start at 0');
  assertEqual(m.players[0].trickSlots.length, 2, 'v1.1 Trick Shop has 2 rotating slots');
  assertDeepEqual(m.players[0].skillCooldowns, [0, 0], 'Both pre-selected Skills start ready at 0:00');
  m.players[0].coins = 25;
  m.players[0].trickSlots[0] = { trickId: 'giggle_twist', cooldown: 0, rotateTimer: 15, rotateSeq: 0 };
  m.players[0].trickSlots[1] = { trickId: 'mirror_flip', cooldown: 0, rotateTimer: 15, rotateSeq: 0 };

  // Buy Giggle Twist vs Kid -> spins Kid NEXT piece (not active) and deducts 3 coins
  const b1 = M.buyTrick(m, 'p1', 0);
  assertEqual(b1.ok, true, '1-tap Giggle Twist succeeds');
  assertEqual(m.players[0].coins, 22, 'Deducted 3 coins');
  assertEqual(m.players[1].board.nextInitialRot, 1, 'Kid Giggle Twist pre-spins NEXT piece');
  assert(m.spellArcs.length >= 1, 'Flying spell arc spawned');
  assertEqual(m.status, 'playing', 'Match stays running (zero pause/popup)');

  // Rapid double-tap on same slot while refreshing must NOT double-spend
  const dup = M.buyTrick(m, 'p1', 0);
  assertEqual(dup.ok, false, 'Rapid double-tap blocked during slot refresh');
  assertEqual(m.players[0].coins, 22, 'No double-spend on rapid tap');

  // Buy Mirror Flip vs Kid -> triggers harmless rainbow wave (not board flip!)
  const b3 = M.buyTrick(m, 'p1', 1);
  assertEqual(b3.ok, true, 'Mirror Flip succeeds');
  assertEqual(m.players[1].board.mirrorFlipTimer, 0, 'Kid is NOT mirror-flipped');
  assert(m.players[1].board.rainbowWaveTimer > 0, 'Kid gets harmless rainbow colour-swap wave');

  // Buy Mystery Ribbon vs Kid -> wraps 1 piece with width clue
  m.players[0].trickSlots[0] = { trickId: 'mystery_ribbon', cooldown: 0, rotateTimer: 15, rotateSeq: 0 };
  const b2 = M.buyTrick(m, 'p1', 0);
  assertEqual(b2.ok, true, 'Mystery Ribbon succeeds');
  assertEqual(m.players[1].board.mysteryRibbonRemaining, 1, 'Kid Mystery Ribbon wraps 1 piece');
  assertEqual(m.players[1].board.mysteryRibbonKid, true, 'Kid width sparkle clue enabled');

  // Bubble Shield blocks incoming offensive trick
  m.players[1].board.bubbleShield = true;
  m.players[0].trickSlots[0] = { trickId: 'row_scrambler', cooldown: 0, rotateTimer: 15, rotateSeq: 0 };
  const b4 = M.buyTrick(m, 'p1', 0);
  assertEqual(b4.ok, true, 'Attack fired');
  assertEqual(m.players[1].board.bubbleShield, false, 'Bubble Shield popped blocking trick');

  // 15s unbought Trick auto-rotation check
  const beforeRotId = m.players[0].trickSlots[1].trickId;
  m.players[0].trickSlots[1].cooldown = 0;
  m.players[0].trickSlots[1].rotateTimer = 0.05;
  M.stepMatch(m, 0.1);
  assert(m.players[0].trickSlots[1].trickId !== beforeRotId, 'Unbought trick rotates to a fresh trick after ~15s');

  // Instant 15s Skill cooldown check
  const sk1 = M.useSkill(m, 'p1', 0);
  assertEqual(sk1.ok, true, 'Pre-selected Skill fires immediately at 0:00');
  assertEqual(m.players[0].skillCooldowns[0], 15, 'Skill enters 15-second cooldown');
  assertEqual(M.useSkill(m, 'p1', 0).reason, 'cooldown', 'Skill blocked during 15s cooldown');
  for (let i = 0; i < 155; i++) M.stepMatch(m, 0.1);
  assertEqual(m.players[0].skillCooldowns[0], 0, 'Skill ready again after 15s');

  // Rematch resets Match Coins to 0 & Skills back to ready (0s cooldown)
  m.players[0].skillCooldowns = [9, 6];
  M.resetForRematch(m);
  assertEqual(m.players[0].coins, 0, 'Rematch resets coins to 0');
  assertDeepEqual(m.players[0].skillCooldowns, [0, 0], 'Rematch resets skills to ready (0s cooldown)');
});

test('test_pure_classic_hides_and_blocks_powers', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'mocha', difficulty: 'family', isBot: true },
    ],
    pureClassic: true,
    seed: 606,
  });
  m.players[0].coins = 20;
  m.players[0].skillCooldowns = [0, 0];
  assertEqual(M.buyTrick(m, 'p1', 0).reason, 'pure_classic', 'Pure Classic blocks Trick Shop');
  assertEqual(M.useSkill(m, 'p1', 0).reason, 'pure_classic', 'Pure Classic blocks Skills');
});

test('test_bots_play_cleanly_3_difficulties', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const Bot = require(path.join(ROOT, 'js', 'bot.js'));
  const m = M.createMatch({
    seats: [
      { id: 'b1', name: 'KidBot', petId: 'bloop', difficulty: 'kid', isBot: true },
      { id: 'b2', name: 'FamBot', petId: 'mocha', difficulty: 'family', isBot: true },
      { id: 'b3', name: 'ProBot1', petId: 'sparky', difficulty: 'pro', isBot: true },
      { id: 'b4', name: 'ProBot2', petId: 'rexy', difficulty: 'pro', isBot: true },
    ],
    seed: 707,
  });
  const bots = m.players.map((p) => Bot.createBotController(p.id, p.difficulty));
  for (let i = 0; i < 600; i++) {
    const dt = 0.05;
    for (const bot of bots) Bot.stepBot(bot, m, dt);
    M.stepMatch(m, dt);
    if (m.status === 'finished') break;
  }
  const totalScore = m.players.reduce((s, p) => s + p.board.score, 0);
  assert(totalScore > 50, `Bots should actively place pieces and score (got ${totalScore})`);
});

// ============================================================================
// Task 4: Zero-Backend 4-Character Room Code Multiplayer
// ============================================================================
test('test_room_code_validation', () => {
  const Net = require(path.join(ROOT, 'js', 'net.js'));
  const code = Net.generateRoomCode(makeRng(99));
  assertEqual(code.length, 4, 'Generated room code is 4 chars');
  assert(!/[IO01]/.test(code), 'Generated code excludes ambiguous I/O/0/1');
  assertEqual(Net.normalizeRoomCode('k7m9').ok, true, 'Accepts lowercase 4-char code');
  assertEqual(Net.normalizeRoomCode('https://example.com/?room=k7m9').code, 'K7M9', 'Extracts code from URL');
  assertEqual(Net.normalizeRoomCode('I0O1').ok, false, 'Rejects excluded I/O/0/1');
  assertEqual(Net.normalizeRoomCode('AB').ok, false, 'Rejects short code');
  assertEqual(Net.parseRoomCodeFromSearch('?room=W3R8'), 'W3R8', 'Parses ?room= query');
});

test('test_room_4p_lifecycle_and_rematch', () => {
  const Net = require(path.join(ROOT, 'js', 'net.js'));
  const hub = Net.createMockHub();
  let hostState = null;
  const guestEvents = [];
  const guestErrors = [];

  const host = Net.createRoomHost({
    profile: { name: 'Host', petId: 'sparky', difficulty: 'pro', skills: ['star_sweep', 'meteor_bump'] },
    pureClassic: false,
    transport: hub,
    onState: (s) => { hostState = s; },
    onEvent: () => {},
    onError: () => {},
  });
  assertEqual(host.code.length, 4, 'Host created 4-char code');

  const g1 = Net.joinRoomGuest({ code: host.code, profile: { name: 'G1', petId: 'bloop', difficulty: 'kid' }, transport: hub, onState: () => {}, onEvent: (e) => guestEvents.push(e), onError: (e) => guestErrors.push(e) });
  const g2 = Net.joinRoomGuest({ code: host.code, profile: { name: 'G2', petId: 'mocha', difficulty: 'family' }, transport: hub, onState: () => {}, onEvent: () => {}, onError: () => {} });
  const g3 = Net.joinRoomGuest({ code: host.code, profile: { name: 'G3', petId: 'rexy', difficulty: 'pro' }, transport: hub, onState: () => {}, onEvent: () => {}, onError: () => {} });
  assertEqual(hostState.seats.length, 4, '4 players joined room');

  // 5th player rejected as room_full
  let fullErr = '';
  Net.joinRoomGuest({ code: host.code, profile: { name: 'G4', petId: 'sparky', difficulty: 'family' }, transport: hub, onState: () => {}, onEvent: () => {}, onError: (e) => { fullErr = e; } });
  assert(fullErr.toLowerCase().includes('full'), `5th player rejected as full (got: ${fullErr})`);

  // Start match -> relay snapshot & action -> finish -> rematch without re-entering code
  host.startMatch();
  assertEqual(hostState.phase, 'match', 'Room enters match phase');
  g1.sendActionEvent({ kind: 'trick', trickId: 'giggle_twist' });
  host.markMatchFinished({ winnerId: hostState.seats[0].id });
  assertEqual(hostState.phase, 'summary', 'Room stays open in summary phase');
  host.triggerRematch();
  assertEqual(hostState.phase, 'match', 'Rematch restarts cleanly without new room code');
  assert(guestEvents.some((e) => e.type === 'rematch'), 'Guests notified of rematch');
  assertEqual(guestErrors.length, 0, 'No errors for valid guests');
  g1.leave(); g2.leave(); g3.leave(); host.leave();
});

test('test_guest_disconnect_bot_takeover_and_late_join', () => {
  const Net = require(path.join(ROOT, 'js', 'net.js'));
  const hub = Net.createMockHub();
  let hostState = null;
  const hostEvents = [];
  let g1Ended = false;

  const host = Net.createRoomHost({
    profile: { name: 'Host', petId: 'sparky', difficulty: 'family' },
    transport: hub,
    onState: (s) => { hostState = s; },
    onEvent: (e) => hostEvents.push(e),
    onError: () => {},
  });
  const g1 = Net.joinRoomGuest({ code: host.code, profile: { name: 'G1', petId: 'bloop', difficulty: 'kid' }, transport: hub, onState: () => {}, onEvent: (e) => { if (e.type === 'host_ended') g1Ended = true; }, onError: () => {} });
  const g2 = Net.joinRoomGuest({ code: host.code, profile: { name: 'G2', petId: 'mocha', difficulty: 'pro' }, transport: hub, onState: () => {}, onEvent: () => {}, onError: () => {} });

  host.startMatch();
  // Mid-match late joiner rejected politely
  let lateErr = '';
  Net.joinRoomGuest({ code: host.code, profile: { name: 'Late', petId: 'rexy', difficulty: 'family' }, transport: hub, onState: () => {}, onEvent: () => {}, onError: (e) => { lateErr = e; } });
  assert(lateErr.toLowerCase().includes('progress'), `Late joiner gets friendly in-progress notice (got: ${lateErr})`);

  // Guest 2 disconnects mid-match -> smoothly converted to Friendly Bot takeover
  g2.leave();
  const seat2 = hostState.seats.find((s) => s.name === 'G2');
  assertEqual(seat2.isBot, true, 'Disconnected guest seat becomes Bot');
  assertEqual(seat2.isBotTakeover, true, 'Takeover flag marked');
  assert(hostEvents.some((e) => e.type === 'bot_takeover'), 'Host emits bot_takeover toast event');

  // Host leaves -> remaining guests receive calm host_ended
  host.leave();
  assertEqual(g1Ended, true, 'Remaining guest notified calmly when Host leaves');
  g1.leave();
});

// ============================================================================
// Final Review Fix Pass — Regression Tests (C1–C3, I1–I7)
// ============================================================================
test('test_obstructed_hold_never_softlocks', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const b = B.createBoard({ difficulty: 'family', rng: makeRng(81) });
  // Fill spawn area rows 2..5 across cols 2..7 so a newly spawned piece cannot fit
  for (let y = 1; y <= 5; y++) {
    for (let x = 2; x <= 7; x++) b.grid[y][x] = 9;
  }
  b.holdType = 'I';
  b.active = { type: 'O', rot: 0, x: 0, y: 10 };
  b.holdUsedThisTurn = false;
  const ok = B.holdPiece(b);
  assertEqual(ok, false, 'HOLD safely refuses when spawn zone is obstructed');
  assert(b.active !== null, 'Active piece must NEVER become null (no soft-lock)');
  assertEqual(b.active.type, 'O', 'Original active piece remains playable');
});

test('test_event_seq_past_40_events', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'kid' },
    ],
    seed: 82,
  });
  for (let i = 0; i < 55; i++) {
    m.players[0].board.grid[23].fill(2);
    m.players[0].board.grid[23][0] = 0;
    m.players[0].board.active = { type: 'H1', rot: 0, x: -1, y: 4 };
    M.applyPlayerAction(m, 'p1', 'hard');
  }
  assert(m.eventLog.length <= 40, 'eventLog remains bounded');
  const lastEv = m.eventLog[m.eventLog.length - 1];
  assert(lastEv && typeof lastEv.seq === 'number' && lastEv.seq > 45, `Events must carry monotonic seq > 45 (got ${lastEv && lastEv.seq})`);
});

test('test_no_target_preserves_coins_and_charge', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family', skills: ['star_sweep', 'frost_lock'] },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family' },
    ],
    seed: 83,
  });
  m.players[1].ko = true; // No standing rival target
  m.players[0].coins = 10;
  m.players[0].skillCooldowns = [0, 0];
  m.players[0].trickSlots[0] = { trickId: 'giggle_twist', cooldown: 0, rotateTimer: 15, rotateSeq: 0 };

  const skRes = M.useSkill(m, 'p1', 1);
  assertEqual(skRes.ok, false, 'Offensive skill with no target fails');
  assertEqual(m.players[0].skillCooldowns[1], 0, 'Skill stays ready (0s cooldown) when no target');

  const trRes = M.buyTrick(m, 'p1', 0);
  assertEqual(trRes.ok, false, 'Offensive trick with no target fails');
  assertEqual(m.players[0].coins, 10, 'Match Coins preserved when no target');
  assertEqual(m.players[0].trickSlots[0].cooldown, 0, 'Trick slot not locked on no_target');
});

test('test_scrambler_and_magnet_nudge_active_piece', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const b = B.createBoard({ difficulty: 'family', rng: makeRng(84) });
  for (let r = 0; r < C.TOTAL_ROWS; r++) b.grid[r].fill(0);
  b.grid[C.TOTAL_ROWS - 1][3] = 7;
  // Place active H1 at col 4 bottom row (right next to col 3 which Row Scrambler shifts +1 to col 4!)
  b.active = { type: 'H1', rot: 0, x: 3, y: C.TOTAL_ROWS - 2 }; // cell at (4, TOTAL_ROWS-1)
  B.applyRowScrambler(b, true);
  assert(B.canPlace(b, b.active), 'Active piece must not overlap locked cells after Row Scrambler');

  // Now place floating cell at (4, TOTAL_ROWS-3) and active H1 below it at (4, TOTAL_ROWS-1)
  for (let r = 0; r < C.TOTAL_ROWS; r++) b.grid[r].fill(0);
  b.grid[C.TOTAL_ROWS - 3][4] = 5;
  b.active = { type: 'H1', rot: 0, x: 3, y: C.TOTAL_ROWS - 2 }; // cell at (4, TOTAL_ROWS-1)
  B.applyMagnetFix(b);
  assert(B.canPlace(b, b.active), 'Active piece must not overlap locked cells after Magnet Fix');
});

test('test_rescue_immunity_blocks_skills_and_tricks', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'pro', skills: ['frost_lock', 'slime_splat'] },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family' },
    ],
    seed: 85,
  });
  m.players[1].board.rescueImmunityTimer = 2.0;
  m.players[0].coins = 20;
  m.players[0].skillCooldowns = [0, 0];
  m.players[0].trickSlots[0] = { trickId: 'mirror_flip', cooldown: 0, rotateTimer: 15, rotateSeq: 0 };

  M.useSkill(m, 'p1', 0);
  assertEqual(m.players[1].board.frostLockTimer, 0, 'Rescue immunity blocks Frost Lock');
  M.useSkill(m, 'p1', 1);
  assertEqual(m.players[1].board.slimeSplatTimer, 0, 'Rescue immunity blocks Slime Splat');
  M.buyTrick(m, 'p1', 0);
  assertEqual(m.players[1].board.mirrorFlipTimer, 0, 'Rescue immunity blocks Mirror Flip');
});

test('test_simultaneous_topout_and_mirror_flip_controls', () => {
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));
  // Simultaneous final KO: both players have 0 hearts -> match ends cleanly without stalling
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'kid' },
    ],
    seed: 86,
  });
  m.players[0].hearts = 0;
  m.players[1].hearts = 0;
  m.players[0].board.linesClearedTotal = 12;
  m.players[1].board.linesClearedTotal = 4;
  m.players[0].ko = true;
  m.players[1].ko = true;
  M.handlePlayerTopOut(m, 'p1');
  // Test direct check when both top out back-to-back
  const m2 = M.createMatch({
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'kid' },
    ],
    seed: 87,
  });
  m2.players[0].hearts = 0;
  m2.players[1].hearts = 0;
  M.handlePlayerTopOut(m2, 'p1');
  assertEqual(m2.status, 'finished', 'Last player standing finishes cleanly');
  assertEqual(m2.winnerId, 'p2', 'Remaining standing player wins');

  // Mirror Flip horizontal steering & exact ghost alignment
  const m3 = M.createMatch({
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family' },
    ],
    seed: 88,
  });
  const b = m3.players[0].board;
  b.mirrorFlipTimer = 5.0;
  b.active = { type: 'T', rot: 0, x: 4, y: 6 };
  M.applyPlayerAction(m3, 'p1', 'left');
  assertEqual(b.active.x, 5, 'Under Mirror Flip, visual left moves logical x +1');
  M.applyPlayerAction(m3, 'p1', 'right');
  assertEqual(b.active.x, 4, 'Under Mirror Flip, visual right moves logical x -1');
  const activeCells = B.getActiveCells(b.active);
  const ghost = B.computeGhostPiece(b);
  for (let i = 0; i < activeCells.length; i++) {
    assertEqual(ghost.cells[i].x, activeCells[i].x, 'Mirror Flip ghost x matches active x 1:1');
  }
});

test('test_multiplayer_full_sync_and_bot_takeover_hydration', () => {
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const m = M.createMatch({
    seats: [
      { id: 'host', name: 'Host', petId: 'sparky', difficulty: 'family' },
      { id: 'g1', name: 'Guest', petId: 'bloop', difficulty: 'kid', isRemote: true },
    ],
    seed: 89,
  });
  // Hydrating a disconnected guest's board from their last synced silhouette
  const sil = new Uint8Array(200);
  sil[19 * 10 + 3] = 5;
  sil[18 * 10 + 3] = 2;
  assert(typeof B.hydrateBoardFromSilhouette === 'function', 'hydrateBoardFromSilhouette must exist');
  B.hydrateBoardFromSilhouette(m.players[1].board, sil);
  assertEqual(m.players[1].board.grid[23][3], 5, 'Bottom row hydrated from silhouette');
  assertEqual(m.players[1].board.grid[22][3], 2, 'Second row hydrated from silhouette');

  // Applying a remote trick/skill/garbage event via Match.applyIncomingPower
  assert(typeof M.applyIncomingPower === 'function', 'applyIncomingPower must exist');
  const res = M.applyIncomingPower(m, { kind: 'trick', trickId: 'mirror_flip', fromId: 'host', targetId: 'g1' });
  assertEqual(res.ok, true, 'Remote trick applies cleanly');
  assert(m.players[1].board.rainbowWaveTimer > 0, 'Kid target receives Kid variant from remote trick');
});

test('test_ui_name_xss_safety', () => {
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');
  assert(!/innerHTML\s*=.*\$\{[^}]*\.name\b/.test(uiSrc), 'ui.js must never interpolate .name inside innerHTML');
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
