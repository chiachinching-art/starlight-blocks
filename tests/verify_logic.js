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
  'arena_arctic_pairs_portrait.webp',
  'arena_mushroom_forest_portrait.webp',
  'boss_slime_king_idle.webp',
  'boss_slime_king_hit.webp',
  'boss_slime_king_attack.webp',
  'fx_fire_dragon.webp',
  'vfx_dragon_flame.webp',
  'vfx_thunder_zap.webp',
  'vfx_star_comet.webp',
  'vfx_comic_burst.webp',
  'vfx_frost_icicles.webp',
  'fx_spark_bomb.webp',
  'fx_magic_paintbrush.webp',
  'fx_frost_lock.webp',
  'fx_thunder_zap.webp',
  'fx_rainbow_wand.webp',
  'fx_bubble_shield.webp',
  'fx_golden_drop.webp',
  'fx_slime_splat.webp',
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
  assertEqual(C.DIFFICULTIES.family.fallSec, 0.74, 'Family fall speed');
  assertEqual(C.DIFFICULTIES.pro.fallSec, 0.46, 'Pro fall speed');
  assertEqual(C.MAX_PENDING_GARBAGE, 4, 'Global breathing room cap');
  assertEqual(C.WARNING_DELAY_SEC, 2.0, '2s warning bar delay');
  assertEqual(C.SUNSET_FEVER_SEC, 45, '45s Sunset Fever');
  assertEqual(C.PIECES_PER_COIN, 2, '2 pieces per beginner coin (faster early coins)');
  assertEqual(C.PET_STICKERS.length, 4, '4 pet stickers');

  const skills = Object.values(C.SKILLS);
  assertEqual(skills.length, 10, '10 skills');
  assertEqual(skills.filter((s) => s.category === 'defence').length, 5, '5 defence skills');
  assertEqual(skills.filter((s) => s.category === 'passive').length, 1, '1 passive skill (Bubble Shield)');
  assertEqual(skills.filter((s) => s.category === 'mischief').length, 4, '4 mischief skills');
  assertEqual(C.getSkillCooldownSec('golden_drop'), 16, '16s Golden 1×1 fast cooldown');
  assertEqual(C.getSkillCooldownSec('rainbow_beam'), 24, '24s Rainbow Top-Shave cooldown');
  assertEqual(C.getSkillCooldownSec('spark_bomb'), 28, '28s Tactical cooldown');
  assertEqual(C.getSkillCooldownSec('magic_paintbrush'), 28, '28s Tactical cooldown');
  assertEqual(C.getSkillCooldownSec('frost_lock'), 28, '28s Tactical cooldown');
  assertEqual(C.getSkillCooldownSec('slime_splat'), 28, '28s Tactical cooldown');
  assertEqual(C.getSkillCooldownSec('bubble_shield'), 28, '28s Passive cooldown');
  assertEqual(C.getSkillCooldownSec('star_sweep'), 35, '35s Heavy Hitter cooldown');
  assertEqual(C.getSkillCooldownSec('dragon_blast'), 35, '35s Heavy Hitter cooldown');
  assertEqual(C.getSkillCooldownSec('thunder_zap'), 32, '32s Thunder Zap cooldown');
  assertEqual(Object.keys(C.ARENAS).length, 3, '3 storybook arenas');
  assertEqual(Object.keys(C.PARTY_EVENTS).length, 6, '6 party events (v2.10)');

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

  // v1.2 Rival Tennis: clearing a single line in time cancels 1 incoming warning row with COUNTER!
  fillRowsWithGap(1);
  pro.combo = 0;
  pro.active = { type: 'H1', rot: 0, x: -1, y: C.BUFFER_ROWS }; // H1 offset is [1,1] so x=-1 -> col 0
  const r1 = B.hardDrop(pro);
  assertEqual(r1.linesCleared, 1, '1 line cleared');
  assertEqual(r1.cancelledRows, 1, 'Single line cancels 1 incoming warning row');
  assertEqual(r1.countered, true, 'Countered flag set on single clear');
  assertEqual(r1.attackSent, 0, 'No surplus bounced back on single');
  assertEqual(B.getPendingGarbageTotal(pro), 1, '1 pending row remains');
  assert(pro.callouts.some((c) => c.text === 'COUNTER!'), 'COUNTER! callout pushed');

  // Re-queue 1 row so 2 are pending, then 2-line clear cancels 2 incoming rows
  B.queueGarbage(pro, 1);
  assertEqual(B.getPendingGarbageTotal(pro), 2, '2 pending rows queued');
  fillRowsWithGap(2);
  pro.combo = 0;
  pro.active = { type: 'O', rot: 0, x: -1, y: C.BUFFER_ROWS };
  for (let i = 0; i < 2; i++) pro.grid[C.TOTAL_ROWS - 1 - i][1] = 0;
  const r2 = B.hardDrop(pro);
  assertEqual(r2.linesCleared, 2, '2 lines cleared');
  assertEqual(r2.cancelledRows, 2, 'Double cancels 2 pending rows');
  assertEqual(r2.attackSent, 0, 'No surplus after cancelling 2 of 2');
  assertEqual(B.getPendingGarbageTotal(pro), 0, '0 pending rows remain');

  // Re-queue 1 row, then 4-line clear cancels 1 and bounces 3 surplus rows back!
  B.queueGarbage(pro, 1);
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
      { id: 'p1', name: 'Alex', petId: 'sparky', difficulty: 'pro', skills: ['star_sweep', 'dragon_blast'] },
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
      { id: 'pro1', name: 'Dad', petId: 'sparky', difficulty: 'pro', skills: ['star_sweep', 'dragon_blast'] },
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

  // 3-tier Skill cooldown check (Slot 0 = star_sweep -> 35s, or whatever skill is in slot 0)
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const slot0Cd = C.getSkillCooldownSec(m.players[0].skills[0]);
  const sk1 = M.useSkill(m, 'p1', 0);
  assertEqual(sk1.ok, true, 'Pre-selected Skill fires immediately at 0:00');
  if (!C.SKILLS[m.players[0].skills[0]].passive) {
    assertEqual(m.players[0].skillCooldowns[0], slot0Cd, `Skill enters ${slot0Cd}-second cooldown`);
    assertEqual(M.useSkill(m, 'p1', 0).reason, 'cooldown', 'Skill blocked during cooldown');
    for (let i = 0; i < Math.ceil(slot0Cd * 10) + 5; i++) M.stepMatch(m, 0.1);
    assertEqual(m.players[0].skillCooldowns[0], 0, 'Skill ready again after cooldown');
  }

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
    profile: { name: 'Host', petId: 'sparky', difficulty: 'pro', skills: ['star_sweep', 'dragon_blast'] },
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
// v1.2 Option A Ladder, Rival Tennis PvP, Sunset Fever & Beginner Coins Tests
// ============================================================================
test('test_v12_option_a_ladder_and_breathing_room', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const Bot = require(path.join(ROOT, 'js', 'bot.js'));

  // 1. Global Breathing Room: incoming warning garbage never queues past 4 rows
  const famBoard = B.createBoard({ difficulty: 'family', rng: makeRng(501) });
  B.queueGarbage(famBoard, 3);
  assertEqual(B.getPendingGarbageTotal(famBoard), 3, '3 rows queued');
  const over = B.queueGarbage(famBoard, 3);
  assertEqual(over.queued, 1, 'Only 1 additional row fits under 4-row cap');
  assertEqual(B.getPendingGarbageTotal(famBoard), 4, 'Never exceeds 4 pending warning rows');

  // 2. Kid-vs-Kid sends 0 garbage
  const kvkm = M.createMatch({
    seats: [
      { id: 'k1', name: 'Kid A', petId: 'sparky', difficulty: 'kid' },
      { id: 'k2', name: 'Kid B', petId: 'bloop', difficulty: 'kid', isBot: true },
    ],
    seed: 502,
  });
  // Fill 4 rows on k1 and clear with I piece
  for (let i = 0; i < 4; i++) {
    for (let x = 1; x < C.COLS; x++) kvkm.players[0].board.grid[C.TOTAL_ROWS - 1 - i][x] = 3;
  }
  kvkm.players[0].board.active = { type: 'I', rot: 3, x: -1, y: C.BUFFER_ROWS };
  M.applyPlayerAction(kvkm, 'k1', 'hard');
  assertEqual(B.getPendingGarbageTotal(kvkm.players[1].board), 0, 'Kid-vs-Kid sends 0 garbage');

  // 3. Simulate 60s of Kid, Family, and Pro bots to verify Option A pacing order
  const simLines = (diff) => {
    const m = M.createMatch({
      seats: [
        { id: 'b1', name: 'Bot', petId: 'bloop', difficulty: diff, isBot: true },
        { id: 'p2', name: 'Idle', petId: 'sparky', difficulty: 'family', isBot: false },
      ],
      pureClassic: true,
      seed: 777,
    });
    const bot = Bot.createBotController('b1', diff);
    for (let t = 0; t < 600; t++) {
      // Keep idle player alive
      m.players[1].board.grid.forEach((r) => r.fill(0));
      Bot.stepBot(bot, m, 0.1);
      M.stepMatch(m, 0.1);
    }
    return m.players[0].board.linesClearedTotal;
  };
  const kidL = simLines('kid');
  const famL = simLines('family');
  const proL = simLines('pro');
  assert(kidL <= 6, `Kid bot should be gentle (<=6 lines in 60s, got ${kidL})`);
  assert(famL > kidL && famL <= 14, `Family bot should be casual adult pace (${famL} lines in 60s, kid=${kidL})`);
  assert(proL > famL && proL <= 28, `Pro bot should be brisk human pace (${proL} lines in 60s, family=${famL})`);
});

test('test_v12_pvp_targeting_crown_sunset_and_stickers', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family' },
      { id: 'b1', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
      { id: 'b2', name: 'Clover', petId: 'mocha', difficulty: 'family', isBot: true },
      { id: 'b3', name: 'Bramble', petId: 'rexy', difficulty: 'pro', isBot: true },
    ],
    seed: 601,
  });

  // Tap-to-target manual lock
  M.setManualTarget(m, 'p1', 'b2');
  assertEqual(M.resolveTargetId(m, 'p1'), 'b2', 'Manual tap-to-target locks onto Clover');
  // Cycle strategy pill clears manual lock -> Revenge
  assertEqual(M.cycleTargetMode(m, 'p1'), 'revenge', 'Cycles Leader -> Revenge');
  m.players[0].lastAttackerId = 'b3';
  assertEqual(M.resolveTargetId(m, 'p1'), 'b3', 'Revenge targets last attacker Bramble');
  // Cycle -> Almost KO (highest stack)
  assertEqual(M.cycleTargetMode(m, 'p1'), 'almost_ko', 'Cycles Revenge -> Almost KO');
  m.players[1].board.grid[C.BUFFER_ROWS + 2][0] = 5; // Pip has very high stack
  assertEqual(M.resolveTargetId(m, 'p1'), 'b1', 'Almost KO targets highest stack Pip');

  // Star Crown Bounty on Heart take
  m.players[1].lastAttackerId = 'p1';
  M.handlePlayerTopOut(m, 'b1');
  assertEqual(m.players[0].hasStarCrown, true, 'Taking rival Heart awards Star Crown');
  // Rematch resets Star Crown to false
  M.resetForRematch(m);
  assertEqual(m.players[0].hasStarCrown, false, 'Star Crown resets next match');

  // Final 45-second Sunset Fever -> warm flag, pace lift, double Match Coins on line clears
  m.timerRemaining = 45.05;
  M.stepMatch(m, 0.1);
  assertEqual(m.sunsetFever, true, 'Sunset Fever triggers at 0:45 remaining');
  assert(m.players[0].board.sunsetSpeedMult < 1.0, 'Sunset Fever gently lifts fall pace');
  // Clear 1 normal (non-All-Clear) line during Sunset Fever -> 2 base coins * 2 = 4 coins
  m.players[0].coins = 0;
  m.players[0].board.piecesPlaced = 0;
  m.players[0].board.grid[C.TOTAL_ROWS - 2][5] = 1;
  for (let x = 1; x < C.COLS; x++) m.players[0].board.grid[C.TOTAL_ROWS - 1][x] = 2;
  m.players[0].board.active = { type: 'H1', rot: 0, x: -1, y: C.BUFFER_ROWS };
  M.applyPlayerAction(m, 'p1', 'hard');
  assertEqual(m.players[0].coins, 8, 'Sunset Fever awards double Match Coins on Golden 1×1 line clear ((2+2)x2=8)');

  // 1-Tap Pet Stickers
  const st = M.sendPetSticker(m, 'p1', 'woohoo');
  assertEqual(st.ok, true, 'Pet sticker sends cleanly');
  assert(m.players[0].petBubble.includes('Woohoo!'), 'Pet sticker pops beside Pet');
});

test('test_v12_beginner_coins_trick_prices_and_first_piece_visible', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  // All Trick Shop prices strictly 3-10 coins
  Object.values(C.TRICKS).forEach((t) => {
    assert(t.cost >= 3 && t.cost <= 10, `Trick ${t.id} cost must be 3-10 (got ${t.cost})`);
  });

  // First falling piece renders visibly at top immediately on spawn
  for (const type of ['I', 'O', 'T', 'S', 'Z', 'J', 'L', 'H1']) {
    const b = B.createBoard({ difficulty: 'family', rng: makeRng(88) });
    b.nextQueue = [type, 'O', 'T', 'S', 'Z'];
    B.spawnNextPiece(b);
    const cells = B.getActiveCells(b.active);
    assert(cells.every((c) => c.y >= C.BUFFER_ROWS), `Piece ${type} must spawn visibly inside visible top rows`);
  }

  // +1 Match Coin for every 3 pieces placed (without clearing lines)
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Kid', petId: 'sparky', difficulty: 'kid' },
      { id: 'b1', name: 'Pip', petId: 'bloop', difficulty: 'kid', isBot: true },
    ],
    seed: 909,
  });
  assertEqual(m.players[0].coins, 0, 'Fresh start 0 coins');
  // Unaffordable trick gives needed count
  const failBuy = M.buyTrick(m, 'p1', 0);
  assertEqual(failBuy.ok, false, 'Cannot buy trick with 0 coins');
  assertEqual(failBuy.reason, 'insufficient_coins', 'Reports insufficient_coins');
  assert(failBuy.needed >= 3, 'Reports exact needed coins');

  // Drop 3 pieces in different columns so no lines clear
  for (let i = 0; i < 3; i++) {
    m.players[0].board.active = { type: 'H1', rot: 0, x: i * 2, y: C.BUFFER_ROWS };
    M.applyPlayerAction(m, 'p1', 'hard');
  }
  assertEqual(m.players[0].coins, 1, '3 placed pieces award +1 Match Coin');
});

test('test_v20_rainbow_beam_thunder_zap_and_cutins', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['rainbow_beam', 'thunder_zap'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'kid', isBot: true },
      { id: 'p3', name: 'Clover', petId: 'mocha', difficulty: 'family', isBot: true },
    ],
    seed: 2020,
    skillCutIns: 'on',
  });

  // Stack 6 blocks in column 4 (tallest peak) + extra top block in col 5 for p1
  const b1 = m.players[0].board;
  for (let y = C.TOTAL_ROWS - 6; y < C.TOTAL_ROWS; y++) b1.grid[y][4] = 3;
  b1.grid[C.TOTAL_ROWS - 5][5] = 4;
  b1.grid[C.TOTAL_ROWS - 1][2] = 2;

  const rb = M.useSkill(m, 'p1', 0);
  assertEqual(rb.ok, true, 'Rainbow Beam fires');
  assertEqual(rb.effect.rows.length, 2, 'Rainbow Beam sweeps top 2 occupied rows horizontally');
  assertEqual(rb.effect.rows[0], C.VISIBLE_ROWS - 6, 'Rainbow Beam starts at highest occupied row');
  assertEqual(rb.effect.zapped, 3, 'Rainbow Beam slices all blocks in top 2 peak rows');
  // v2.2: Compact side/bottom callouts NEVER freeze player input or obscure the board!
  assertEqual(M.isPlayerFrozenByCutIn(m, 'p1'), false, 'Compact callout never freezes caster');
  assertEqual(M.isPlayerFrozenByCutIn(m, 'p2'), false, 'Other players NOT frozen by self skill callout');
  assert(m.cutIns.length >= 1, 'Compact callout spawns for Rainbow Beam');
  assert(m.players[0].petCastTimer > 0, 'Pet strikes cast-first pose before spell launches');

  // Step past callout duration -> clears cleanly
  for (let i = 0; i < 25; i++) M.stepMatch(m, 0.05);
  assertEqual(m.cutIns.length, 0, 'Compact callout clears cleanly');

  // v2.8 Thunder Zap on Kid rival p2 -> punches 1 jagged hole in lower stack (no garbage rows pushed!)
  for (let x = 0; x < C.COLS; x++) m.players[1].board.grid[C.TOTAL_ROWS - 1][x] = 3;
  M.setManualTarget(m, 'p1', 'p2');
  const tz = M.useSkill(m, 'p1', 1);
  assertEqual(tz.ok, true, 'Thunder Zap fires');
  assertEqual(tz.targetId, 'p2', 'Thunder Zap hits targeted Kid rival');
  assertEqual(tz.effect.holesPunched, 1, 'Kid rival receives 1 jagged hole from Thunder Zap');
  assertEqual(B.getPendingGarbageTotal(m.players[1].board), 0, 'Thunder Zap does not push up garbage rows');
  assert(m.players[1].board.thunderFlashTimer > 0, 'Target board flashes golden lightning');
  assertEqual(M.isPlayerFrozenByCutIn(m, 'p1'), false, 'Compact callout never freezes caster on offensive skill');
  assertEqual(M.isPlayerFrozenByCutIn(m, 'p2'), false, 'Compact callout never freezes target on offensive skill');

  // Fast cut-in toggle finishes in ~0.36s
  m.skillCutIns = 'fast';
  m.cutIns = [];
  m.players[0].skillCooldowns = [0, 0];
  M.useSkill(m, 'p1', 0);
  assert(m.cutIns[0].duration < 0.5, 'Fast callout duration is snappy (< 0.5s)');
});

test('test_v20_coop_boss_mode_full_flow', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    gameMode: 'coop_boss',
    arena: 'arctic_pairs',
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'kid', skills: ['rainbow_beam', 'dragon_blast'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2021,
  });
  assertEqual(m.mode, 'coop_boss', 'Co-op Boss mode active');
  assert(m.boss && m.boss.hp === m.boss.maxHp && m.boss.maxHp > 80, 'Slime King starts at full HP');
  assert(m.teamHearts >= 4, 'Shared Team Golden Hearts initialized');

  // Line clear deals Boss damage, triggers hit wobble, and fills Starlight Zone meter
  const b1 = m.players[0].board;
  for (let x = 0; x < C.COLS; x++) b1.grid[C.TOTAL_ROWS - 1][x] = x === 4 ? 0 : 1;
  b1.active = { type: 'H1', rot: 0, x: 3, y: C.BUFFER_ROWS };
  const hpBefore = m.boss.hp;
  M.applyPlayerAction(m, 'p1', 'hard');
  assert(m.boss.hp < hpBefore, 'Clearing a line damages Slime King');
  assert(m.boss.hitTimer > 0, 'Slime King enters dizzy hit wobble reaction');
  assert(m.starlightMeter > 0, 'Starlight Zone meter advances on line clears');
  assert(m.players[0].bossDamage > 0, 'Tracks per-player Boss damage');

  // Filling Starlight Zone activates 6s burst with gentler speed & double damage
  M.advanceStarlightMeter(m, 100);
  assert(m.starlightZoneTimer >= 5.5, 'Starlight Zone triggers ~6s burst');
  assert(m.players[0].board.starlightSpeedMult > 1.2, 'Starlight Zone grants gentler piece speed');
  const dmgBefore = m.boss.hp;
  M.dealBossDamage(m, m.players[0], 10);
  assertEqual(dmgBefore - m.boss.hp, 20, 'Starlight Zone deals double damage to Slime King');

  // Team Rescue uses 1 shared Team Heart and sweeps bottom half of board
  const heartsBefore = m.teamHearts;
  for (let y = C.BUFFER_ROWS; y < C.TOTAL_ROWS; y++) b1.grid[y][0] = 2;
  const r = M.handlePlayerTopOut(m, 'p1');
  assertEqual(r.rescued, true, 'Top-out triggers Team Rescue');
  assertEqual(m.teamHearts, heartsBefore - 1, 'Team Rescue consumes 1 shared Team Heart');
  assertEqual(m.players[0].rescuesUsed, 1, 'Tracks per-player rescues');

  // Defeating Slime King finishes match with bossVictory = true
  M.dealBossDamage(m, m.players[0], m.boss.hp + 50);
  assertEqual(m.status, 'finished', 'Defeating Slime King ends Co-op match');
  assertEqual(m.bossVictory, true, 'Marks Co-op Boss victory');
});

test('test_v20_party_events_and_room_sync', () => {
  const M = require(path.join(ROOT, 'js', 'match.js'));
  const Net = require(path.join(ROOT, 'js', 'net.js'));

  const m = M.createMatch({
    gameMode: 'versus',
    arena: 'mushroom_forest',
    partyEventsEnabled: true,
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2022,
  });
  assertEqual(m.partyEventsEnabled, true, 'Party events enabled in Versus');

  // Lucky Mystery Tricks discounts tricks by 2 coins
  M.triggerPartyEvent(m, 'lucky_tricks');
  assertEqual(M.getTrickCost(m, 'giggle_twist'), 1, 'Giggle Twist discounted from 3 to 1 coin');
  assertEqual(M.getTrickCost(m, 'mirror_flip'), 8, 'Mirror Flip discounted from 10 to 8 coins');

  // Helper Cube Shower gives every standing player a Golden 1x1 cube next
  M.triggerPartyEvent(m, 'helper_shower');
  assertEqual(m.players[0].board.nextQueue[0], 'H1', 'Player 1 gets Golden 1x1 cube');
  assertEqual(m.players[1].board.nextQueue[0], 'H1', 'Player 2 gets Golden 1x1 cube');

  // Pure Classic disables Party Events
  const mc = M.createMatch({
    pureClassic: true,
    partyEventsEnabled: true,
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
  });
  assertEqual(mc.partyEventsEnabled, false, 'Pure Classic disables Party Events');

  // Room Code syncs gameMode, arena, and partyEventsEnabled
  const hub = Net.createMockHub();
  let guestState = null;
  const host = Net.createRoomHost({
    profile: { name: 'Host', petId: 'sparky', difficulty: 'family' },
    gameMode: 'coop_boss',
    arena: 'arctic_pairs',
    partyEventsEnabled: false,
    transport: hub,
  });
  Net.joinRoomGuest({
    code: host.code,
    profile: { name: 'Guest', petId: 'rexy', difficulty: 'kid' },
    transport: hub,
    onState: (st) => { guestState = st; },
  });
  assertEqual(guestState.gameMode, 'coop_boss', 'Room syncs Co-op Boss mode');
  assertEqual(guestState.arena, 'arctic_pairs', 'Room syncs Arena');
  host.leave();
});

// ============================================================================
// v2.1 Live Block Animations, All-8 Skill Cut-Ins & Animated Co-op Boss Fight
// ============================================================================
test('test_v21_all_8_skills_have_fx_art_and_board_animations', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const allSkillIds = Object.keys(C.SKILLS);
  assertEqual(allSkillIds.length, 10, 'Exactly 10 preset Skills (6 Defence, 4 Mischief)');
  for (const id of allSkillIds) {
    const sk = C.SKILLS[id];
    assert(sk.fxAsset && C.FX_ASSETS[sk.fxAsset], `Skill ${id} must have a painted fxAsset wired`);
    const assetPath = path.join(ROOT, C.FX_ASSETS[sk.fxAsset]);
    assert(fs.existsSync(assetPath), `Missing FX asset file for ${id}: ${C.FX_ASSETS[sk.fxAsset]}`);
    assert(fs.statSync(assetPath).size < 82 * 1024, `FX asset ${C.FX_ASSETS[sk.fxAsset]} should be compressed (<80KB)`);
  }

  // Verify on-board FX triggers for all 8 skills
  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['dragon_blast', 'star_sweep'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', skills: ['rainbow_beam', 'thunder_zap'], isBot: true },
    ],
    seed: 2101,
  });
  const p1 = m.players[0];
  const p2 = m.players[1];
  for (let x = 0; x < 9; x++) {
    p1.board.grid[C.TOTAL_ROWS - 1][x] = 2;
    p1.board.grid[C.TOTAL_ROWS - 2][x] = 3;
    p2.board.grid[C.TOTAL_ROWS - 1][x] = 4;
    p2.board.grid[C.TOTAL_ROWS - 2][x] = 5;
  }

  M.useSkill(m, 'p1', 0); // dragon_blast -> p2
  assert(p2.board.dragonBlastFx && p2.board.dragonBlastFx.timer > 0, 'Dragon Blast triggers on-board dragonBlastFx');
  M.useSkill(m, 'p1', 1); // star_sweep -> p1
  assert(p1.board.starSweepFx && p1.board.starSweepFx.poppedBlocks.length > 0, 'Star Sweep records poppedBlocks');
  M.useSkill(m, 'p2', 0); // rainbow_beam -> p2
  assert(p2.board.rainbowBeamFx && p2.board.rainbowBeamFx.zappedBlocks.length > 0, 'Rainbow Beam records sequential zappedBlocks');
  M.useSkill(m, 'p2', 1); // thunder_zap -> p1
  assert(p1.board.thunderFx && p1.board.thunderFx.timer > 0, 'Thunder Zap triggers thunderFx');

  // Test remaining 4 skills (frost_lock, bubble_shield, golden_drop, slime_splat)
  const m2 = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['frost_lock', 'bubble_shield'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', skills: ['golden_drop', 'slime_splat'], isBot: true },
    ],
    seed: 2102,
  });
  M.useSkill(m2, 'p1', 0); // frost_lock -> p2
  assertEqual(m2.players[1].board.frostLockDrops, 3, 'Frost Lock freezes bottom 2 rows for 3 piece drops');
  assert(m2.players[0].board.bubbleShield, 'Passive Bubble Shield starts auto-armed at 0:00');
  const pulseRes = M.useSkill(m2, 'p1', 1); // tapping passive bubble_shield pulses Auto-Armed!
  assert(pulseRes.ok && pulseRes.passivePulse, 'Tapping armed Bubble Shield gives friendly Auto-Armed pulse');
  M.useSkill(m2, 'p2', 0); // golden_drop -> p2
  assert(m2.players[1].board.goldenDropFx && m2.players[1].board.goldenDropFx.timer > 0, 'Golden 1x1 triggers swoop FX');
  // Clear p1's bubble shield first so slime_splat lands
  m2.players[0].board.bubbleShield = false;
  for (let x = 0; x < 6; x++) m2.players[0].board.grid[C.TOTAL_ROWS - 1][x] = 2;
  M.useSkill(m2, 'p2', 1); // slime_splat -> p1
  assert(m2.players[0].board.slimeSplatTimer > 0 && m2.players[0].board.slimeImpactTimer > 0, 'Slime Splat sets impact squash + belly-flop');
});

test('test_v21_all_5_shop_tricks_trigger_board_animations', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2103,
  });
  const p1 = m.players[0];
  const p2 = m.players[1];
  p1.coins = 50;
  for (let x = 0; x < 8; x++) p2.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  p1.board.grid[C.TOTAL_ROWS - 3][2] = 6; // floating block for magnet_fix

  const tricks = ['giggle_twist', 'mystery_ribbon', 'magnet_fix', 'row_scrambler', 'mirror_flip'];
  for (const tid of tricks) {
    p1.trickSlots[0].trickId = tid;
    p1.trickSlots[0].cooldown = 0;
    const res = M.buyTrick(m, 'p1', 0);
    assert(res.ok, `Trick ${tid} purchase must succeed`);
  }
  assert(p2.board.giggleTwistFx && p2.board.giggleTwistFx.timer > 0, 'Giggle Twist sets dizzy star orbit FX');
  assert((p2.board.mysteryRibbonSwapFx && p2.board.mysteryRibbonSwapFx.timer > 0) || p2.board.mysteryRibbonPopTimer > 0, 'Mystery Ribbon sets swap/bow pop FX');
  assert(p1.board.magnetFixFx && p1.board.magnetFixFx.moves.length > 0, 'Magnet Fix records sliding block moves');
  assert(p2.board.rowScrambleFx && p2.board.rowScrambleFx.rows.length > 0, 'Row Scrambler records wavy row shifts');
  assert(p2.board.mirrorSheenTimer > 0, 'Mirror Flip sets sparkling mirror sheen FX');
});

test('test_v21_animated_coop_boss_lifecycle', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  assert(C.BOSS_CONFIG.slime_king.attackSrc === 'assets/boss_slime_king_attack.webp', 'Boss attack sprite wired');
  const m = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Clover', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2104,
  });

  // Hit spawns damage popup & jelly splash
  M.dealBossDamage(m, m.players[0], 15);
  assert(m.bossDamagePopups.length >= 1 && m.bossDamagePopups[0].text === '-15!', 'Boss hit spawns chunky damage number');
  assert(m.bossSplashParticles.length >= 6, 'Boss hit spawns turquoise jelly splash droplets');

  // Crossing 50% HP triggers "My crown!" bubble & enraged bounce
  M.dealBossDamage(m, m.players[0], Math.ceil(m.boss.maxHp * 0.45));
  assertEqual(m.boss.enraged, true, 'Below 50% HP sets enraged state');
  assert(m.boss.bubbleText.toLowerCase().includes('my crown!'), 'Below 50% HP pops "My Crown!" Phase 2 bubble');

  // Uncountered telegraph triggers Boss Skill Pop-Out Showcase first, then fires attackPoseTimer, thrown blocks & slime_blob projectiles
  m.boss.telegraphTimer = 0.05;
  M.stepMatch(m, 0.1);
  assert(m.boss.castShowcaseTimer > 0.5, 'Uncountered telegraph enters Boss Skill Pop-Out showcase');
  assert(m.cutIns.some((c) => c.kind === 'boss_skill'), 'Boss Skill Pop-Out cut-in appears on all screens');
  for (let s = 0; s < 14; s++) M.stepMatch(m, 0.1);
  assert(m.boss.attackPoseTimer > 0.5, 'Boss attack swaps to attack pose');
  assert(m.spellArcs.some((a) => a.fromId === 'boss' && a.kind === 'boss_thrown_block'), 'Boss hurls tumbling random blocks');
  assert(m.spellArcs.some((a) => a.fromId === 'boss' && a.kind === 'slime_blob'), 'Boss lobs turquoise slime blobs');

  // Defeating Boss bursts victory confetti & cheers Pets
  M.dealBossDamage(m, m.players[0], m.boss.hp + 10);
  assertEqual(m.boss.defeated, true, 'Boss defeated');
  assert(m.victoryConfetti.length >= 20, 'Victory spawns stars & confetti burst');
  assertEqual(m.players[0].petBubble, 'We did it!', 'Team Pets cheer on victory');
});

// ============================================================================
// v2.2 Spark Bomb 3x3 Blast, Magic Paintbrush Chain-Pop, Piece Juice & Co-op Tricks
// ============================================================================
test('test_v22_spark_bomb_3x3_and_magic_paintbrush_chain_pop', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['spark_bomb', 'magic_paintbrush'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2201,
  });
  const p1 = m.players[0];
  // Build a 3x3 messy cluster around col 4..6, bottom 3 rows
  for (let y = C.TOTAL_ROWS - 3; y < C.TOTAL_ROWS; y++) {
    for (let x = 3; x <= 6; x++) p1.board.grid[y][x] = 2;
  }

  // 1. v2.8 Starlight Spark Bomb queues BOMB piece, blasts full cross (entire row + 3 blocks down) on landing!
  const sb = M.useSkill(m, 'p1', 0);
  assertEqual(sb.ok, true, 'Spark Bomb skill fires');
  assertEqual(p1.board.nextQueue[0], 'BOMB', 'Spark Bomb queues BOMB piece next');
  assert(p1.petCastTimer > 0, 'Pet strikes cast-first pose before bomb lobs');
  p1.board.active = { type: 'BOMB', rot: 0, x: 4, y: C.BUFFER_ROWS };
  const dropBomb = M.applyPlayerAction(m, 'p1', 'hard');
  assert(dropBomb.lockResult && dropBomb.lockResult.linesCleared >= 1, 'Spark Bomb blasts entire row on landing & counts line clear');
  assert(p1.board.bombBlastFx.length >= 1, 'Bomb spawns cross starburst boom FX');

  // 2. v2.8 Magic Paintbrush sweeps bottom 4 rows, fills up to 3 trapped holes & immediately bursts completed rows!
  for (let y = C.TOTAL_ROWS - 4; y < C.TOTAL_ROWS; y++) p1.board.grid[y].fill(0);
  for (let x = 0; x < C.COLS; x++) {
    p1.board.grid[C.TOTAL_ROWS - 1][x] = (x === 2 || x === 6) ? 0 : 4; // 2 trapped holes
    p1.board.grid[C.TOTAL_ROWS - 2][x] = 5; // roof over holes
  }
  p1.board.grid[C.TOTAL_ROWS - 2][0] = 0; // 1 hole in row above -> 3 total holes filled -> bottom 2 rows burst!
  const mp = M.useSkill(m, 'p1', 1);
  assertEqual(mp.ok, true, 'Magic Paintbrush skill fires');
  assertEqual(mp.effect.paintedCount, 3, 'Magic Paintbrush fills 3 trapped holes');
  assert(mp.effect.clearedRows >= 1, 'Magic Paintbrush immediately bursts completed rows in rainbow confetti');
  assert(p1.board.paintbrushFx && p1.board.paintbrushFx.timer > 0, 'Magic Paintbrush triggers sweep FX');
  assert(p1.board.paintChainFx.length >= 1, 'Magic Paintbrush spawns rainbow confetti clear FX');
});

test('test_v28_frost_lock_slime_2clear_thunder_holes_and_passive_bubble_shield', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['frost_lock', 'slime_splat'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', skills: ['bubble_shield', 'thunder_zap'], isBot: true },
    ],
    seed: 2801,
  });
  const p1 = m.players[0];
  const p2 = m.players[1];

  // 1. Passive Bubble Shield starts auto-armed, blocks Frost Lock, enters 28s cooldown, and auto-rearms!
  assertEqual(p2.board.bubbleShield, true, 'Bubble Shield starts auto-armed at 0:00');
  const blockedRes = M.useSkill(m, 'p1', 0);
  assert(blockedRes.ok && blockedRes.effect.blocked, 'Bubble Shield auto-blocks incoming Frost Lock');
  assertEqual(p2.board.bubbleShield, false, 'Bubble Shield pops after blocking');
  assertEqual(p2.skillCooldowns[0], 28, 'Bubble Shield enters 28s cooldown after blocking');
  for (let i = 0; i < 285; i++) M.stepMatch(m, 0.1);
  assertEqual(p2.skillCooldowns[0], 0, 'Bubble Shield cooldown completes');
  assertEqual(p2.board.bubbleShield, true, 'Bubble Shield auto-rearms itself once ready');

  // 2. Frost Lock freezes bottom 2 rows for 3 piece drops, then shatters and clears completed row!
  p2.board.bubbleShield = false;
  p1.skillCooldowns = [0, 0];
  for (let x = 0; x < C.COLS; x++) p2.board.grid[C.TOTAL_ROWS - 1][x] = x === 9 ? 0 : 2;
  M.useSkill(m, 'p1', 0); // frost_lock -> p2
  assertEqual(p2.board.frostLockDrops, 3, 'Frost Lock starts at 3 drops');
  // Clear brief skill hit-stop before dropping pieces
  M.stepMatch(m, 0.1);
  // Complete bottom row with 1st drop -> stays frozen!
  p2.board.active = { type: 'H1', rot: 0, x: 8, y: C.BUFFER_ROWS };
  const d1 = M.applyPlayerAction(m, 'p2', 'hard');
  assertEqual(p2.board.frostLockDrops, 2, '1st drop decrements Frost Lock to 2');
  assertEqual(d1.lockResult.linesCleared, 0, 'Frozen bottom row does not clear while iced');
  // 2nd drop -> 1 remaining
  p2.board.active = { type: 'H1', rot: 0, x: 0, y: C.BUFFER_ROWS };
  M.applyPlayerAction(m, 'p2', 'hard');
  assertEqual(p2.board.frostLockDrops, 1, '2nd drop decrements Frost Lock to 1');
  // 3rd drop -> shatters & immediately clears full bottom row!
  p2.board.active = { type: 'H1', rot: 0, x: 1, y: C.BUFFER_ROWS };
  const d3 = M.applyPlayerAction(m, 'p2', 'hard');
  assertEqual(p2.board.frostLockDrops, 0, '3rd drop shatters Frost Lock');
  assertEqual(d3.lockResult.linesCleared, 1, 'Full frozen row immediately bursts clear on shatter');

  // 3. v3.2 Slime Splat places 4 bouncy empty-space puddles blocking placement for 2 piece drops, then pops cleanly!
  B.clearBoardGrid(p2.board);
  for (let x = 0; x < 9; x++) p2.board.grid[C.TOTAL_ROWS - 1][x] = 3;
  const sl = M.useSkill(m, 'p1', 1); // slime_splat -> p2
  assertEqual(sl.effect.puddlesPlaced, 4, 'Slime Splat places 4 empty-space slime puddles');
  assertEqual(sl.effect.drops, 2, 'Slime puddles last 2 drops for Family/Pro');
  // Verify slime puddle blocks canPlace at one of the slimed empty cells
  const p0 = sl.effect.puddles[0];
  const p0GridY = p0.row + C.BUFFER_ROWS;
  assertEqual(p2.board.grid[p0GridY][p0.x], 0, 'Slime puddle sits on an empty cell');
  assertEqual(p2.board.slimeGrid[p0GridY][p0.x], 2, 'Slime puddle starts with 2 drops remaining');
  assertEqual(B.canPlace(p2.board, { type: 'H1', rot: 0, x: p0.x - 1, y: p0GridY - 1 }), false, 'Slime puddle blocks piece placement');
  M.stepMatch(m, 0.1);
  // 1st drop -> decrements puddles 2 -> 1
  p2.board.active = { type: 'H1', rot: 0, x: 8, y: C.BUFFER_ROWS };
  M.applyPlayerAction(m, 'p2', 'hard');
  let afterFirstMax = 0;
  for (let y = 0; y < C.TOTAL_ROWS; y++) {
    for (let x = 0; x < C.COLS; x++) if (p2.board.slimeGrid[y][x] > afterFirstMax) afterFirstMax = p2.board.slimeGrid[y][x];
  }
  assertEqual(afterFirstMax, 1, '1st drop decrements slime puddles to 1');
  // 2nd drop -> pops all puddles cleanly to 0!
  p2.board.active = { type: 'H1', rot: 0, x: 0, y: C.BUFFER_ROWS };
  M.applyPlayerAction(m, 'p2', 'hard');
  let remainingSlime = 0;
  for (let y = 0; y < C.TOTAL_ROWS; y++) {
    for (let x = 0; x < C.COLS; x++) if (p2.board.slimeGrid[y][x] > 0) remainingSlime++;
  }
  assertEqual(remainingSlime, 0, 'All slime puddles pop cleanly after 2 drops');

  // 4. Thunder Zap punches 2 jagged holes in rival lower stack (no garbage rows!)
  B.clearBoardGrid(p1.board);
  for (let y = C.TOTAL_ROWS - 3; y < C.TOTAL_ROWS; y++) {
    for (let x = 0; x < C.COLS; x++) p1.board.grid[y][x] = 5;
  }
  const tz = M.useSkill(m, 'p2', 1); // thunder_zap -> p1
  assertEqual(tz.effect.holesPunched, 2, 'Thunder Zap punches 2 jagged holes');
  assertEqual(B.getPendingGarbageTotal(p1.board), 0, 'Thunder Zap pushes 0 garbage rows');
});

test('test_v22_piece_juice_4line_celebration_and_coop_tricks', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2202,
  });
  const b = m.players[0].board;
  b.active = { type: 'T', rot: 0, x: 4, y: C.BUFFER_ROWS + 2 };
  M.applyPlayerAction(m, 'p1', 'right');
  assert(b.moveLean > 0, 'Moving right sets positive piece lean');
  M.applyPlayerAction(m, 'p1', 'rotCW');
  assert(b.rotSpring > 0, 'Rotating triggers springy overshoot');

  // Set up a 4-line STARLIGHT! clear
  for (let y = C.TOTAL_ROWS - 4; y < C.TOTAL_ROWS; y++) {
    for (let x = 0; x < C.COLS; x++) b.grid[y][x] = x === 0 ? 0 : 1;
  }
  b.active = { type: 'I', rot: 1, x: -2, y: C.BUFFER_ROWS + 4 };
  const res = M.applyPlayerAction(m, 'p1', 'hard');
  assertEqual(res.lockResult.linesCleared, 4, '4-line STARLIGHT! clear');
  assert(b.peelingRows.length >= 4, '4-line clear creates peeling left-to-right row FX');
  assert(b.rowDropBounce && b.rowDropBounce.rowsDropped === 4, 'Upper rows slide & bounce smoothly');
  assert(b.hitPauseTimer > 0, '4-line clear triggers brief hit-pause');
  assert(b.lineConfetti.length >= 16, '4-line clear bursts confetti');
  assert(b.hardDropDust.length > 0, 'Hard drop kicks up dust burst');
  assert(m.players[0].petDanceTimer > 0, 'Pet dances on 4-line celebration');

  // Every Trick has Co-op Boss wording with zero "rival" references
  for (const tr of Object.values(C.TRICKS)) {
    assert(tr.bossName && tr.bossShortName && tr.bossDesc, `Trick ${tr.id} has Co-op Boss labels`);
    assert(!/\brival\b/i.test(tr.bossDesc), `Trick ${tr.id} bossDesc must not mention rival: "${tr.bossDesc}"`);
  }
});

// ============================================================================
// 38. v2.4/v2.5 Input Buffering, Dragon Blast Rename, Skill Row Counter & Atomic Trick Swap
// ============================================================================
test('38. v2.4/v2.5 input buffering, Dragon Blast rename, Skill row clears & atomic Trick swap', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  // Dragon Blast renamed everywhere (zero Meteor Bump!)
  assert(!C.SKILLS.meteor_bump, 'meteor_bump removed from C.SKILLS');
  assertEqual(C.SKILLS.dragon_blast.name, 'Dragon Blast', 'Dragon Blast skill name');
  assertEqual(C.SKILLS.dragon_blast.bannerText, 'DRAGON BLAST!', 'Dragon Blast callout text');
  assertEqual(C.SKILLS.dragon_blast.fxAsset, 'fx_fire_dragon', 'Dragon Blast uses fx_fire_dragon sprite');
  assertEqual(C.SKILLS.thunder_zap.fxAsset, 'vfx_thunder_zap', 'Thunder Zap uses vfx_thunder_zap');
  assertEqual(C.SKILLS.star_sweep.fxAsset, 'vfx_star_comet', 'Star Sweep uses vfx_star_comet');
  assertEqual(C.SKILLS.frost_lock.fxAsset, 'vfx_frost_icicles', 'Frost Lock uses vfx_frost_icicles');

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['star_sweep', 'meteor_bump'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2401,
  });
  const p1 = m.players[0];
  assertEqual(p1.skills[1], 'dragon_blast', 'Legacy meteor_bump preference cleanly migrates to dragon_blast');
  const b = p1.board;

  // Bug 2: Star Sweep skill-cleared rows count cleanly in linesClearedTotal & skillLinesCleared
  for (let x = 0; x < C.COLS; x++) {
    b.grid[C.TOTAL_ROWS - 1][x] = x === 0 ? 0 : 2;
    b.grid[C.TOTAL_ROWS - 2][x] = x === 1 ? 0 : 3;
  }
  const beforeLines = b.linesClearedTotal;
  const sw = B.applyStarSweep(b);
  assertEqual(sw.clearedRows, 2, 'Star Sweep clears 2 bottom rows');
  assertEqual(b.linesClearedTotal, beforeLines + 2, 'Star Sweep rows counted in linesClearedTotal');
  assertEqual(b.skillLinesCleared, 2, 'Star Sweep tracks skillLinesCleared');

  // Bug 6: Buying a Trick immediately swaps slot.trickId atomically while keeping cooldown guard
  p1.coins = 20;
  p1.trickSlots[0] = { trickId: 'giggle_twist', cooldown: 0, rotateTimer: 15, rotateSeq: 0 };
  const buyRes = M.buyTrick(m, 'p1', 0);
  assertEqual(buyRes.ok, true, 'Trick purchase succeeds');
  assert(p1.trickSlots[0].trickId !== 'giggle_twist', 'Trick slot swaps immediately to new Trick on purchase');
  assert(p1.trickSlots[0].cooldown > 0, 'Trick slot still guards against double-spend');

  // Priority 3: Input buffering during hit-pause carries rapid inputs into active piece with 0 dropped inputs
  b.active = { type: 'T', rot: 0, x: 4, y: C.BUFFER_ROWS + 2 };
  b.hitPauseTimer = 0.12;
  const r1 = M.applyPlayerAction(m, 'p1', 'right');
  const r2 = M.applyPlayerAction(m, 'p1', 'right');
  const r3 = M.applyPlayerAction(m, 'p1', 'rotCW');
  assertEqual(r1.buffered, true, 'Input 1 buffered during hit-pause');
  assertEqual(r2.buffered, true, 'Input 2 buffered during hit-pause');
  assertEqual(r3.buffered, true, 'Input 3 buffered during hit-pause');
  assertEqual(b.inputBuffer.length, 3, 'All 3 rapid inputs buffered');

  // Step past hit-pause -> buffered inputs flush cleanly onto the piece
  M.stepMatch(m, 0.08);
  M.stepMatch(m, 0.08);
  assertEqual(b.inputBuffer.length, 0, 'Input buffer flushed cleanly');
  assertEqual(b.active.x, 6, 'Piece moved exactly +2 columns from buffered right inputs (0 dropped, 0 drift)');
  assertEqual(b.active.rot, 1, 'Piece rotated from buffered rotCW input');

  // Ghost piece always matches active piece columns in the exact same frame
  const activeCells = B.getActiveCells(b.active);
  const ghost = B.computeGhostPiece(b);
  assertDeepEqual(
    ghost.cells.map((c) => c.x).sort((a, z) => a - z),
    activeCells.map((c) => c.x).sort((a, z) => a - z),
    'Ghost piece X columns match active piece in exact same frame'
  );
});

// ============================================================================
// 39. v2.5 Skill Spectacle, Physical Block Reactions, 3-Beat Punch & Rival Orbs
// ============================================================================
test('39. v2.5 all 10 Skills physical block reactions, <1.2s timing, zero Meteor Bump & rival orbs', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  // Zero leftover "Meteor Bump" copy in index.html or js/constants.js
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const constSrc = fs.readFileSync(path.join(ROOT, 'js', 'constants.js'), 'utf8');
  assert(!/Meteor Bump/i.test(html), 'Zero Meteor Bump in index.html');
  assert(!/Meteor Bump/i.test(constSrc), 'Zero Meteor Bump in js/constants.js');

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['dragon_blast', 'thunder_zap'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
      { id: 'p3', name: 'Clover', petId: 'mocha', difficulty: 'family', isBot: true },
      { id: 'p4', name: 'Bramble', petId: 'rexy', difficulty: 'family', isBot: true },
    ],
    seed: 2501,
  });
  const p1 = m.players[0];
  const p2 = m.players[1];

  // Populate all players' stacks so physical block reactions have blocks to move regardless of target
  for (const pl of m.players) {
    for (let y = C.TOTAL_ROWS - 6; y < C.TOTAL_ROWS; y++) {
      for (let x = 0; x < C.COLS; x++) {
        if ((x + y) % 4 !== 0) pl.board.grid[y][x] = ((x + y) % 7) + 1;
      }
    }
  }

  // 1. Dragon Blast -> hop impulses + dragonBlastFx (<1.2s) + skillFrameGlow + bold rival skill orb
  p1.skillCooldowns = [0, 0];
  const dbRes = M.useSkill(m, 'p1', 0);
  assert(dbRes.ok, 'Dragon Blast casts');
  const dbTarget = M.getPlayer(m, dbRes.targetId);
  assert(dbTarget.board.dragonBlastFx && dbTarget.board.dragonBlastFx.maxTimer <= 1.2, 'Dragon Blast finishes under 1.2s');
  assert(dbTarget.board.blockImpulses.some((i) => i.mode === 'hop'), 'Dragon Blast hops hit blocks off grid');
  assert(dbTarget.board.skillFrameGlow && dbTarget.board.skillFrameGlow.timer > 0, 'Dragon Blast triggers board-frame glow');
  assert(m.spellArcs.some((a) => a.isSkillOrb && a.toId === dbRes.targetId), 'Dragon Blast launches bold skill orb in 4P');

  // 2. Thunder Zap -> 3 bolt cols + jolt impulses (<1.2s)
  const tzRes = M.useSkill(m, 'p1', 1);
  assert(tzRes.ok, 'Thunder Zap casts');
  const tzTarget = M.getPlayer(m, tzRes.targetId);
  assert(tzTarget.board.thunderFx && tzTarget.board.thunderFx.cols.length === 2 && tzTarget.board.thunderFx.maxTimer <= 1.2, 'Thunder Zap slams 2 bolts under 1.2s');
  assert(tzTarget.board.blockImpulses.some((i) => i.mode === 'jolt'), 'Thunder Zap jolts hit blocks upward');

  // 3. Star Sweep -> bowling-pin flyingBlocks + rowDropBounce (<1.2s)
  const swRes = B.applyStarSweep(p1.board);
  assert(swRes.clearedRows > 0, 'Star Sweep clears bottom rows');
  assert(p1.board.starSweepFx.maxTimer <= 1.2, 'Star Sweep finishes under 1.2s');
  assert(p1.board.flyingBlocks.length > 0 && p1.board.rowDropBounce, 'Star Sweep flicks blocks like bowling pins & bounces upper stack');

  // 4. Spark Bomb -> 3x3 tumbling flyingBlocks + neighbouring wobble impulses
  p1.board.flyingBlocks = [];
  p1.board.blockImpulses = [];
  B.detonateSparkBomb(p1.board, { x: 4, y: C.TOTAL_ROWS - 3, timer: 0, maxTimer: 0.78 });
  assert(p1.board.flyingBlocks.some((f) => f.smoke), 'Spark Bomb tumbles 3x3 blocks outward in smoke');
  assert(p1.board.blockImpulses.some((i) => i.mode === 'wobble'), 'Spark Bomb wobbles neighbouring blocks');

  // 5. Frost Lock -> expiry shatters into crystal-blue shards
  p2.board.frostLockTimer = 0.05;
  p2.board.frostLockMax = 4.5;
  B.stepBoard(p2.board, 0.08, false);
  assert(p2.board.frostShatterFx && p2.board.frostShatterFx.shards.length >= 10, 'Frost Lock shatters into crystal shards on expiry');

  // 6. Magic Paintbrush -> painted blocks hop
  p1.board.blockImpulses = [];
  const mpRes = B.applyMagicPaintbrush(p1.board);
  assert(mpRes.paintedCount > 0 && p1.board.paintbrushFx.maxTimer <= 1.2, 'Magic Paintbrush paints patch under 1.2s');
  assert(p1.board.blockImpulses.some((i) => i.mode === 'hop'), 'Magic Paintbrush hops painted blocks');

  // 7. Bubble Shield -> attack pops shield into 10 floating soap bubbles
  p2.board.bubbleShield = true;
  B.triggerBubbleShieldPop(p2.board);
  assert(p2.board.bubblePopFx && p2.board.bubblePopFx.bubbles.length === 10, 'Bubble Shield pops into 10 floating soap bubbles');

  // 8. Golden 1x1 Drop -> spotlight & golden ripple through touching blocks
  p1.board.blockImpulses = [];
  B.applyGoldenDrop(p1.board);
  assert(p1.board.goldenDropFx.maxTimer <= 1.2, 'Golden 1x1 Drop finishes under 1.2s');
  assert(p1.board.blockImpulses.some((i) => i.mode === 'ripple'), 'Golden 1x1 Drop sends golden ripple through touching blocks');

  // 9. Rainbow Beam -> zaps tallest column under 1.2s
  const rbRes = B.applyRainbowBeam(p1.board);
  assert(rbRes.zapped > 0 && p1.board.rainbowBeamFx.maxTimer <= 1.2, 'Rainbow Beam zaps up to 4 blocks under 1.2s');

  // 10. Slime Splat -> turquoise squash impulses & splash droplets
  p2.board.blockImpulses = [];
  p2.board.slimeSplashFx = [];
  B.applySlimeSplatImpact(p2.board, false, 'right');
  assert(p2.board.blockImpulses.some((i) => i.mode === 'squash'), 'Slime Splat squashes blocks underneath flat');
  assert(p2.board.slimeSplashFx.length >= 8, 'Slime Splat splashes turquoise jelly droplets outward');
});

// ============================================================================
// Task 40: v2.6 Future-Proof Developer Testing Toolbox Logic & British English
// ============================================================================
test('v2.6 Developer Toolbox passcode, live auto-populating rosters, engine dev hooks & 100% British English', () => {
  const C = require('../js/constants.js');
  const B = require('../js/board.js');
  const M = require('../js/match.js');
  const Dev = require('../js/devtools.js');

  assertEqual(C.APP_VERSION, 'v3.4', 'APP_VERSION is v3.4');
  assertEqual(C.DEV_PASSCODE, '1234', 'Default DEV_PASSCODE is 1234');
  assert(Dev.checkPasscode('1234', C), 'Passcode 1234 unlocks');
  assert(!Dev.checkPasscode('0000', C), 'Wrong passcode rejected');
  assert(!Dev.checkPasscode('', C), 'Empty passcode rejected');

  // Auto-population from live rosters
  const rosters = Dev.getLiveRosters(C);
  assertEqual(rosters.skills.length, Object.keys(C.SKILLS).length, 'All live Skills auto-populated');
  assertEqual(rosters.tricks.length, Object.keys(C.TRICKS).length, 'All live Tricks auto-populated');
  assertEqual(rosters.arenas.length, Object.keys(C.ARENAS).length, 'All live Arenas auto-populated');
  assertEqual(rosters.pets.length, Object.keys(C.PETS).length, 'All live Pets auto-populated');
  assertEqual(rosters.pieces.length, Object.keys(C.PIECES).length, 'All live Pieces auto-populated');
  assertEqual(rosters.partyEvents.length, Object.keys(C.PARTY_EVENTS).length, 'All live Party Events auto-populated');
  assert(rosters.bossMoves.length >= 2, 'Live Boss moves auto-populated');

  // Confirm future additions appear automatically
  const mockC = {
    SKILLS: Object.assign({}, C.SKILLS, { future_laser: { id: 'future_laser', name: 'Future Laser', icon: '⚡' } }),
    TRICKS: Object.assign({}, C.TRICKS, { future_confetti: { id: 'future_confetti', name: 'Future Confetti', icon: '🎊' } }),
    ARENAS: Object.assign({}, C.ARENAS, { future_sky: { id: 'future_sky', name: 'Sky Garden', icon: '☁️' } }),
    PETS: Object.assign({}, C.PETS, { future_fox: { id: 'future_fox', name: 'Pip Fox', badge: '🦊' } }),
    PIECES: C.PIECES,
    PARTY_EVENTS: Object.assign({}, C.PARTY_EVENTS, { future_boom: { id: 'future_boom', title: 'Star Boom!', icon: '🌟' } }),
    BOSS_CONFIG: {
      slime_king: {
        name: 'Slime King',
        moves: C.BOSS_CONFIG.slime_king.moves.concat([{ id: 'future_jump', name: 'Crown Jump!', icon: '👑' }]),
      },
    },
  };
  const futureRosters = Dev.getLiveRosters(mockC);
  assert(futureRosters.skills.some((s) => s.id === 'future_laser'), 'Future Skill auto-appears');
  assert(futureRosters.tricks.some((t) => t.id === 'future_confetti'), 'Future Trick auto-appears');
  assert(futureRosters.arenas.some((a) => a.id === 'future_sky'), 'Future Arena auto-appears');
  assert(futureRosters.pets.some((p) => p.id === 'future_fox'), 'Future Pet auto-appears');
  assert(futureRosters.partyEvents.some((e) => e.id === 'future_boom'), 'Future Party Event auto-appears');
  assert(futureRosters.bossMoves.some((m) => m.id === 'future_jump'), 'Future Boss Move auto-appears');

  // Engine dev hooks: Zero Cooldown, Fill 5 Test Rows, Clear Board, Queue Next Piece, Pause Falling, Mischief Self/Rival, Tricks Kid Variant
  const match = M.createMatch({
    seats: [
      { id: 'p1', name: 'Player', petId: 'sparky', difficulty: 'family', skills: ['star_sweep', 'dragon_blast'], isBot: false },
      { id: 'bot1', name: 'Pip', petId: 'bloop', difficulty: 'family', skills: ['bubble_shield', 'frost_lock'], isBot: true },
    ],
    pureClassic: false,
    seed: 2601,
    countdown: false,
  });
  const p1 = M.getPlayer(match, 'p1');

  match.devZeroCooldown = true;
  const skRes = M.useSkill(match, 'p1', 0);
  assert(skRes.ok && p1.skillCooldowns[0] === 0, 'Zero Cooldown keeps HUD Skill cooldown at 0');

  B.fillTestRows(p1.board, 5);
  assert(B.getStackHeight(p1.board) >= 5, 'Fill 5 Test Rows populates at least 5 rows');

  B.queueNextPiece(p1.board, 'H1');
  assertEqual(p1.board.nextQueue[0], 'H1', 'Queue Next Piece places H1 at front of NEXT queue');

  p1.board.devPauseFalling = true;
  const yBefore = p1.board.active.y;
  B.stepBoard(p1.board, 2.0, false);
  assertEqual(p1.board.active.y, yBefore, 'Pause Falling Piece stops automatic gravity');
  p1.board.devPauseFalling = false;

  const selfDragon = M.devTriggerSkill(match, 'p1', 'dragon_blast', 'self');
  assert(selfDragon.ok && selfDragon.targetId === 'p1', 'Dragon Blast works on My Board');
  const rivalThunder = M.devTriggerSkill(match, 'p1', 'thunder_zap', 'rival');
  assert(rivalThunder.ok && rivalThunder.targetId === 'bot1', 'Thunder Zap works on Rival');

  const kidMirror = M.devTriggerTrick(match, 'p1', 'mirror_flip', 'self', true);
  assert(kidMirror.ok && kidMirror.isKid && p1.board.rainbowWaveTimer > 0, 'Kid Variant Preview triggers rainbow colour-swap on Mirror Flip');

  const sunset = M.devTriggerSunsetFever(match);
  assert(sunset.ok && match.sunsetFever, 'Dev Sunset Fever activates cleanly');

  B.clearBoardGrid(p1.board);
  assertEqual(B.getStackHeight(p1.board), 0, 'Clear Board empties stack cleanly');

  // 100% British English check across devtools.js
  const devSrc = fs.readFileSync(path.join(ROOT, 'js', 'devtools.js'), 'utf8');
  assert(!/\bMinimize\b|\bMinimizes\b|\bColor\b|\bDefense\b|\bCenter\b|\bFavorite\b/.test(devSrc),
    'devtools.js uses 100% British English');
});

test('test_v27_skill_lab_mode_and_helpers', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const lab = M.createMatch({
    gameMode: 'skill_lab',
    arena: 'windmill_meadow',
    seats: [
      { id: 'p1', name: 'Tester', petId: 'sparky', difficulty: 'family' },
    ],
    seed: 2701,
  });

  assertEqual(lab.mode, 'skill_lab', 'Match mode is skill_lab');
  assertEqual(lab.isSkillLab, true, 'isSkillLab flag is true');
  assertEqual(lab.players.length, 1, 'Skill Lab has exactly 1 solo player and 0 bots');
  assertEqual(lab.countdownTimer, 0, 'Skill Lab starts immediately with 0 countdown');

  const p1 = M.getPlayer(lab, 'p1');
  assertEqual(p1.board.devPauseFalling, true, 'Auto-Fall defaults to paused in Skill Lab');
  assert(B.getStackHeight(p1.board) >= 5, 'Skill Lab starts pre-filled with 5 sample rows');

  // Stepping for 10 seconds does not end match or trigger Sunset Fever
  for (let i = 0; i < 100; i++) M.stepMatch(lab, 0.1);
  assertEqual(lab.status, 'playing', 'Skill Lab never ends from match timer');
  assertEqual(lab.sunsetFever, false, 'Skill Lab never triggers Sunset Fever');

  // Every live Skill fires cleanly on own board
  for (const skillId of Object.keys(C.SKILLS)) {
    M.devResetLabStack(lab, 'p1', 5);
    const res = M.devTriggerSkill(lab, 'p1', skillId, 'self');
    assert(res && res.ok && res.targetId === 'p1', `Skill ${skillId} fires cleanly on self in Skill Lab`);
  }

  // Bubble Shield + Test Hit blocks and pops the shield
  M.devResetLabStack(lab, 'p1', 5);
  M.devTriggerSkill(lab, 'p1', 'bubble_shield', 'self');
  assertEqual(p1.board.bubbleShield, true, 'Bubble Shield activates bubbleShield');
  const hitRes = M.devSendTestHit(lab, 'p1', 2);
  assertEqual(hitRes.ok, true, 'devSendTestHit succeeds');
  assertEqual(hitRes.blockedByShield, true, 'Test Hit is visibly blocked by active Bubble Shield');
  assertEqual(p1.board.bubbleShield, false, 'Bubble Shield consumed on block');

  // Test Hit without shield adds real warning/garbage rows
  const hit2 = M.devSendTestHit(lab, 'p1', 2);
  assertEqual(hit2.ok, true, 'Unshielded Test Hit succeeds');
  assertEqual(hit2.blockedByShield, false, 'Unshielded Test Hit is not blocked');
  assert(hit2.appliedRows >= 2 || B.getPendingGarbageTotal(p1.board) >= 2, 'Unshielded Test Hit delivers rows');

  // Magic Paintbrush + Clear Line runs real line clear + rainbow paint chain-pop
  M.devResetLabStack(lab, 'p1', 5);
  M.devTriggerSkill(lab, 'p1', 'magic_paintbrush', 'self');
  const clrRes = M.devClearBottomLine(lab, 'p1');
  assertEqual(clrRes.ok, true, 'devClearBottomLine succeeds');
  assert(clrRes.cleared >= 1, 'devClearBottomLine clears at least 1 real line');

  // Top-out in Skill Lab auto-resets sample stack instead of ending match
  const topRes = M.handlePlayerTopOut(lab, 'p1');
  assertEqual(topRes.ko, false, 'Skill Lab never KOs the tester');
  assertEqual(lab.status, 'playing', 'Skill Lab stays playing after top-out');
  assert(B.getStackHeight(p1.board) >= 5, 'Skill Lab auto-restores 5-row sample stack on top-out');
});

// ============================================================================
// Task 1 (v2.9): Core Engine, VFX & Zero-shadowBlur Regression Tests
// ============================================================================
test('Task 1: Golden H1 lock ripple, Row Scrambler paintGrid shift, armed bomb numeric blast', () => {
  const C = require('../js/constants.js');
  const B = require('../js/board.js');
  const b1 = B.createBoard({ difficulty: 'family', rng: () => 0.42 });
  b1.grid[C.TOTAL_ROWS - 1][3] = 2;
  b1.active = { type: 'H1', rot: 0, x: 4, y: C.TOTAL_ROWS - 1 };
  b1.blockImpulses = [];
  B.hardDrop(b1);
  assert(b1.blockImpulses.some((imp) => imp.mode === 'ripple'), 'Locking a Golden 1x1 H1 piece triggers golden ripple impulses');

  // Row Scrambler shifts paintGrid alongside grid & slimeGrid
  const b2 = B.createBoard({ difficulty: 'family', rng: () => 0.42 });
  const rowY = C.TOTAL_ROWS - 1;
  b2.grid[rowY][2] = 3;
  b2.paintGrid[rowY][2] = 1;
  b2.slimeGrid[rowY][2] = 1;
  B.applyRowScrambler(b2, true); // shift = +1 on index 0
  assertEqual(b2.grid[rowY][3], 3, 'Row Scrambler shifts grid block');
  assertEqual(b2.slimeGrid[rowY][3], 1, 'Row Scrambler shifts slimeGrid');
  assertEqual(b2.paintGrid[rowY][3], 1, 'Row Scrambler shifts paintGrid alongside grid');
  assertEqual(b2.paintGrid[rowY][2], 0, 'Row Scrambler clears old paintGrid cell');

  // Armed activeBombs detonation adds numeric blasted count (not NaN)
  const b3 = B.createBoard({ difficulty: 'family', rng: () => 0.42 });
  b3.grid[C.TOTAL_ROWS - 1][4] = 2;
  b3.grid[C.TOTAL_ROWS - 1][5] = 2;
  b3.activeBombs.push({ x: 4, y: C.TOTAL_ROWS - 1, timer: 0.05 });
  const stepRes = B.stepBoard(b3, 0.1, 1);
  assertEqual(typeof stepRes.bombBlastedCount, 'number', 'bombBlastedCount is a number');
  assert(!Number.isNaN(stepRes.bombBlastedCount), 'bombBlastedCount is never NaN');
  assert(stepRes.bombBlastedCount >= 2, 'Armed bomb detonation reports numeric blasted blocks');
});

test('Task 1: Dragon Blast rescue-immunity guard & Slime King slime_drop coats slimeGrid', () => {
  const C = require('../js/constants.js');
  const M = require('../js/match.js');
  const m = M.createMatch({
    gameMode: 'versus',
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family', skills: ['dragon_blast', 'golden_drop'] },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family', skills: ['star_sweep', 'golden_drop'] },
    ],
    seed: 2904,
  });
  m.countdownTimer = 0;
  m.status = 'playing';
  const p2 = M.getPlayer(m, 'p2');
  p2.board.rescueImmunityTimer = 2.0;
  p2.board.dragonBlastFx = null;
  M.useSkill(m, 'p1', 0);
  assertEqual(p2.board.dragonBlastFx, null, 'Dragon Blast does not trigger dragonBlastFx on rescue-immune target');

  // Co-op Boss Slime King slime_drop routes through applySlimeSplatImpact (coats slimeGrid)
  const cm = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2905,
  });
  cm.countdownTimer = 0;
  cm.status = 'playing';
  const cp1 = M.getPlayer(cm, 'p1');
  cp1.board.bubbleShield = false;
  for (let x = 0; x < 6; x++) cp1.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  cm.boss.nextMove = C.BOSS_CONFIG.slime_king.moves[0]; // slime_drop
  cm.boss.telegraphTimer = 0.05;
  M.stepMatch(cm, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(cm, 0.1);
  let coated = 0;
  for (let y = 0; y < C.TOTAL_ROWS; y++) {
    for (let x = 0; x < C.COLS; x++) if (cp1.board.slimeGrid[y][x]) coated++;
  }
  assert(coated >= 1, 'Slime King slime_drop coats blocks in slimeGrid via applySlimeSplatImpact');
});

test('Task 1: Zero positive shadowBlur in renderer.js, dynamic skill tooltip, accurate particle/slimeWashed hooks', () => {
  const rendererSrc = fs.readFileSync(path.join(ROOT, 'js', 'renderer.js'), 'utf8');
  const shadowMatches = (rendererSrc.match(/ctx\.shadowBlur\s*=\s*[^;\r\n]+/g) || [])
    .filter((s) => !/=\s*0\s*$/.test(s));
  assertEqual(shadowMatches.length, 0, `Expected 0 positive ctx.shadowBlur in renderer.js, found: ${shadowMatches.join(', ')}`);

  const uiSrc = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');
  assert(!uiSrc.includes('(15s cooldown)'), 'ui.js must not hardcode (15s cooldown) in skill button tooltip');

  const mainSrc = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  assert(!mainSrc.includes('b.clearPeelFx') && !mainSrc.includes('b.confettiFx'), 'main.js countActiveParticles uses real board field names');
  assert(mainSrc.includes('b.peelingRows') && mainSrc.includes('b.lineConfetti'), 'main.js countActiveParticles reads peelingRows and lineConfetti');
  assert(mainSrc.includes('slimeWashed'), 'main.js Skill Lab Clear Line shows slimeWashed feedback');
});

// ============================================================================
// Task 2 (v2.9): Smart All-10-Skills Bot Loadouts & Tactical Triggers
// ============================================================================
test('Task 2: Bot.pickBotSkills covers all 10 skills with valid distinct pairs', () => {
  const C = require('../js/constants.js');
  const Bot = require('../js/bot.js');
  assertEqual(typeof Bot.pickBotSkills, 'function', 'Bot.pickBotSkills is exported');

  const seen = new Set();
  const diffs = ['kid', 'family', 'pro'];
  let seed = 101;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let d = 0; d < diffs.length; d++) {
    for (let s = 0; s < 12; s++) {
      const pair = Bot.pickBotSkills(diffs[d], s, rng);
      assert(Array.isArray(pair) && pair.length === 2, 'pickBotSkills returns a 2-skill pair');
      assert(pair[0] !== pair[1], 'pickBotSkills returns 2 distinct skills');
      assert(C.SKILLS[pair[0]] && C.SKILLS[pair[1]], `pickBotSkills returns valid skill IDs: ${pair.join(',')}`);
      seen.add(pair[0]);
      seen.add(pair[1]);
    }
  }
  const allSkillIds = Object.keys(C.SKILLS);
  for (const sid of allSkillIds) {
    assert(seen.has(sid), `Bot skill pools cover skill ${sid}`);
  }
});

test('Task 2: Bot uses discounted trick cost, tactical paintbrush/beam waits, and aims BOMB at tallest column', () => {
  const C = require('../js/constants.js');
  const M = require('../js/match.js');
  const Bot = require('../js/bot.js');

  // 1. Lucky Mystery Tricks discount: bot with 2 coins buys a 3-coin trick discounted to 1 coin
  const m1 = M.createMatch({
    gameMode: 'versus',
    seats: [
      { id: 'p1', name: 'Human', petId: 'sparky', difficulty: 'family', skills: ['star_sweep', 'golden_drop'] },
      { id: 'b1', name: 'Pip', petId: 'bloop', difficulty: 'pro', skills: ['bubble_shield', 'magic_paintbrush'], isBot: true },
    ],
    seed: 2920,
  });
  m1.countdownTimer = 0;
  m1.status = 'playing';
  m1.activePartyEvent = { id: 'lucky_tricks', timer: 15, maxTimer: 15 };
  const b1 = M.getPlayer(m1, 'b1');
  b1.coins = 2; // less than base 3 cost, enough for discounted 1 cost
  b1.trickSlots[0] = { trickId: 'giggle_twist', cooldown: 0 };
  b1.trickSlots[1] = { trickId: 'mirror_flip', cooldown: 0 };
  const botCtrl1 = Bot.createBotController('b1', 'pro');
  botCtrl1.powerTimer = 0.01;
  botCtrl1.pauseTimer = 10; // only test powers
  Bot.stepBot(botCtrl1, m1, 0.05);
  assertEqual(b1.coins, 1, 'Bot buys discounted 3->1 coin trick during Lucky Mystery Tricks');
  assertEqual(b1.skillCooldowns[1], 0, 'Bot did not waste Magic Paintbrush on empty board with no trapped holes');

  // 2. Rainbow Beam waits for stack height >= 5
  const m2 = M.createMatch({
    gameMode: 'versus',
    seats: [
      { id: 'p1', name: 'Human', petId: 'sparky', difficulty: 'family' },
      { id: 'b1', name: 'Clover', petId: 'mocha', difficulty: 'pro', skills: ['rainbow_beam', 'bubble_shield'], isBot: true },
    ],
    seed: 2921,
  });
  m2.countdownTimer = 0;
  m2.status = 'playing';
  const b2 = M.getPlayer(m2, 'b1');
  b2.coins = 0;
  // Stack height 3 -> should NOT fire rainbow_beam
  for (let r = 0; r < 3; r++) b2.board.grid[C.TOTAL_ROWS - 1 - r][4] = 2;
  const botCtrl2 = Bot.createBotController('b1', 'pro');
  botCtrl2.powerTimer = 0.01;
  botCtrl2.pauseTimer = 10;
  Bot.stepBot(botCtrl2, m2, 0.05);
  assertEqual(b2.skillCooldowns[0], 0, 'Bot waits on Rainbow Beam when stack height < 5');
  // Raise to height 5 -> SHOULD fire rainbow_beam
  b2.board.grid[C.TOTAL_ROWS - 4][4] = 2;
  b2.board.grid[C.TOTAL_ROWS - 5][4] = 2;
  botCtrl2.powerTimer = 0.01;
  Bot.stepBot(botCtrl2, m2, 0.05);
  assert(b2.skillCooldowns[0] > 0, 'Bot fires Rainbow Beam once stack height >= 5');

  // 3. BOMB piece aiming: bot aims BOMB at the tallest/densest column (col 7), not empty cols
  const m3 = M.createMatch({
    gameMode: 'versus',
    seats: [
      { id: 'p1', name: 'Human', petId: 'sparky', difficulty: 'family' },
      { id: 'b1', name: 'Bramble', petId: 'rexy', difficulty: 'pro', skills: ['spark_bomb', 'golden_drop'], isBot: true },
    ],
    seed: 2922,
  });
  m3.countdownTimer = 0;
  m3.status = 'playing';
  const b3 = M.getPlayer(m3, 'b1');
  // Build a tall messy stack centred around column 7 (rows bottom-1 to bottom-6)
  for (let y = C.TOTAL_ROWS - 1; y >= C.TOTAL_ROWS - 6; y--) {
    b3.board.grid[y][7] = 3;
    if (y >= C.TOTAL_ROWS - 4) {
      b3.board.grid[y][6] = 2;
      b3.board.grid[y][8] = 2;
    }
  }
  b3.board.active = { type: 'BOMB', rot: 0, x: 4, y: C.BUFFER_ROWS };
  const botCtrl3 = Bot.createBotController('b1', 'pro');
  botCtrl3.pauseTimer = 0;
  botCtrl3.actionTimer = 0;
  Bot.stepBot(botCtrl3, m3, 0.05);
  assert(botCtrl3.plan && botCtrl3.plan.x >= 6 && botCtrl3.plan.x <= 8,
    `Bot aims BOMB at tall/dense cluster (col 6..8), got col ${botCtrl3.plan ? botCtrl3.plan.x : 'null'}`);
});

// ============================================================================
// Task 3 (v2.9): Keyboard DAS/ARR, Cosy BGM + 15 Custom SFX & UI Polish
// ============================================================================
test('Task 3: StarlightBlocksAudio exports BGM + all 10 Skill, 5 Trick, Pet, Coin & Countdown SFX safely', () => {
  const C = require('../js/constants.js');
  const A = require('../js/audio.js');
  const requiredFns = [
    'setMusicMuted', 'isMusicMuted', 'startBgm', 'setFeverMode', 'stopBgm',
    'playCountdown', 'playWarning', 'playCoin', 'playPetChirp', 'playSkillSfx', 'playTrickSfx',
  ];
  for (const fn of requiredFns) {
    assertEqual(typeof A[fn], 'function', `Audio.${fn} is exported`);
  }
  A.setMusicMuted(true);
  assertEqual(A.isMusicMuted(), true, 'setMusicMuted(true) sets musicMuted');
  A.setMusicMuted(false);
  assertEqual(A.isMusicMuted(), false, 'setMusicMuted(false) unmutes music');
  // Calling all SFX/BGM helpers in headless Node must never throw
  A.startBgm('versus', 'windmill_meadow');
  A.setFeverMode(true);
  A.startBgm('coop_boss', 'arctic_pairs');
  A.stopBgm();
  A.playCountdown(3);
  A.playCountdown(0);
  A.playWarning();
  A.playCoin();
  for (const petId of Object.keys(C.PETS)) A.playPetChirp(petId);
  for (const skillId of Object.keys(C.SKILLS)) A.playSkillSfx(skillId);
  for (const trickId of Object.keys(C.TRICKS)) A.playTrickSfx(trickId);
});

test('Task 3: Keyboard DAS/ARR blur cancellation, Music toggle UI, compact Bubble Shield label & Mirror Flip shimmer', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  assert(mainSrc.includes("'blur'") || mainSrc.includes('"blur"'), 'main.js clears held repeats on window blur');
  assert(mainSrc.includes('visibilitychange'), 'main.js clears held repeats on visibilitychange');
  assert(mainSrc.includes('startKeyRepeat') || mainSrc.includes('kb_left'), 'main.js implements keyboard DAS/ARR repeat helper');

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(htmlSrc.includes('toggleMusicDialogBtn'), 'index.html has Music On/Off toggle in Comfort Settings');

  const devSrc = fs.readFileSync(path.join(ROOT, 'js', 'devtools.js'), 'utf8');
  assert(!devSrc.includes('s Auto`'), 'devtools.js uses compact "Bubble Shield (28s)" label without overflow suffix');

  const rendSrc = fs.readFileSync(path.join(ROOT, 'js', 'renderer.js'), 'utf8');
  assert(rendSrc.includes('setLineDash'), 'renderer.js draws dotted empty HOLD hint');
  assert(rendSrc.includes('isSkillLab'), 'renderer.js docks mobile Skill Lab callout over upper board clear of tabs');
});

// ============================================================================
// Task 4 (v2.9): ALL CLEAR!, BACK-TO-BACK! & Match-End Family Awards
// ============================================================================
test('Task 4: isBoardEmpty ALL CLEAR! & BACK-TO-BACK! 4-line bonuses (gentle on Kids, Boss dmg)', () => {
  const C = require('../js/constants.js');
  const B = require('../js/board.js');
  const M = require('../js/match.js');

  assertEqual(typeof B.isBoardEmpty, 'function', 'B.isBoardEmpty is exported');
  const b = B.createBoard({ difficulty: 'family', rng: () => 0.42 });
  assertEqual(B.isBoardEmpty(b), true, 'Fresh board is empty');
  // Set up an All-Clear single line using a horizontal I piece across cols 6..9
  const bottom = C.TOTAL_ROWS - 1;
  for (let x = 0; x < 6; x++) b.grid[bottom][x] = 2;
  b.active = { type: 'I', rot: 0, x: 6, y: bottom - 1 };
  const acRes = B.hardDrop(b);
  assertEqual(acRes.linesCleared, 1, 'Cleared the final row');
  assertEqual(acRes.allClear, true, 'All-Clear detected when board becomes empty');
  assert(b.callouts.some((c) => c.text === 'ALL CLEAR!'), 'ALL CLEAR! callout pushed');
  assert(acRes.lineCoins >= (C.LINE_COIN_TABLE[1] || 0) + 6, 'All-Clear awards +6 bonus coins');

  // Back-to-Back 4-line STARLIGHT! detection
  const b2 = B.createBoard({ difficulty: 'pro', rng: () => 0.42 });
  for (let dy = 0; dy < 4; dy++) {
    for (let x = 0; x < 9; x++) b2.grid[C.TOTAL_ROWS - 1 - dy][x] = 1;
  }
  b2.active = { type: 'I', rot: 1, x: 7, y: C.BUFFER_ROWS }; // vertical I in col 9 (rot 1 uses x+2)
  const firstQuad = B.hardDrop(b2);
  assertEqual(firstQuad.linesCleared, 4, 'First quad clears 4 lines');
  assertEqual(firstQuad.backToBack, false, 'First quad is not yet Back-to-Back');
  for (let dy = 0; dy < 4; dy++) {
    for (let x = 0; x < 9; x++) b2.grid[C.TOTAL_ROWS - 1 - dy][x] = 1;
  }
  b2.active = { type: 'I', rot: 1, x: 7, y: C.BUFFER_ROWS };
  const secondQuad = B.hardDrop(b2);
  assertEqual(secondQuad.linesCleared, 4, 'Second quad clears 4 lines');
  assertEqual(secondQuad.backToBack, true, 'Second consecutive 4-line clear triggers Back-to-Back!');
  assert(b2.callouts.some((c) => c.text === 'BACK-TO-BACK!'), 'BACK-TO-BACK! callout pushed');

  // Co-op Boss All-Clear +18 dmg and Back-to-Back +8 dmg
  const cm = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2940,
  });
  cm.countdownTimer = 0;
  cm.status = 'playing';
  const cp1 = M.getPlayer(cm, 'p1');
  const hpBefore = cm.boss.hp;
  for (let x = 0; x < 6; x++) cp1.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  cp1.board.active = { type: 'I', rot: 0, x: 6, y: C.TOTAL_ROWS - 2 };
  M.applyPlayerAction(cm, 'p1', 'hard');
  assert(hpBefore - cm.boss.hp >= 22, `All-Clear deals base + 18 bonus Boss damage (dealt ${hpBefore - cm.boss.hp})`);

  // Versus All-Clear sends +2 bonus rows to Family/Pro, 0 extra harsh rows to Kid
  const vmKid = M.createMatch({
    gameMode: 'versus',
    seats: [
      { id: 'p1', name: 'Pro', petId: 'sparky', difficulty: 'pro' },
      { id: 'p2', name: 'Kid', petId: 'bloop', difficulty: 'kid' },
    ],
    seed: 2941,
  });
  vmKid.countdownTimer = 0;
  vmKid.status = 'playing';
  const vp1 = M.getPlayer(vmKid, 'p1');
  const vp2 = M.getPlayer(vmKid, 'p2');
  for (let x = 0; x < 6; x++) vp1.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  vp1.board.active = { type: 'I', rot: 0, x: 6, y: C.TOTAL_ROWS - 2 };
  M.applyPlayerAction(vmKid, 'p1', 'hard');
  assertEqual(B.getPendingGarbageTotal(vp2.board), 0, 'All-Clear single sends 0 harsh extra rows to a Kid target');
});

test('Task 4: M.computeMatchAwards returns cheerful British English badges for every player', () => {
  const M = require('../js/match.js');
  assertEqual(typeof M.computeMatchAwards, 'function', 'M.computeMatchAwards is exported');

  const m = M.createMatch({
    gameMode: 'versus',
    seats: [
      { id: 'p1', name: 'Alex', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Sam', petId: 'bloop', difficulty: 'family', isBot: true },
      { id: 'p3', name: 'Jo', petId: 'mocha', difficulty: 'kid', isBot: true },
    ],
    seed: 2942,
  });
  const p1 = M.getPlayer(m, 'p1');
  const p2 = M.getPlayer(m, 'p2');
  const p3 = M.getPlayer(m, 'p3');
  p1.stats.starlightClears = 2;
  p2.stats.tricksBought = 4;
  p3.stats.shieldsBlocked = 2;

  const awards = M.computeMatchAwards(m);
  assert(awards.p1 && awards.p1.icon && awards.p1.title, 'p1 receives a Family Award');
  assert(awards.p2 && awards.p2.icon && awards.p2.title, 'p2 receives a Family Award');
  assert(awards.p3 && awards.p3.icon && awards.p3.title, 'p3 receives a Family Award');
  assertEqual(awards.p1.title, 'Starlight Sweeper', 'Player with 4-line clears gets Starlight Sweeper');
  assertEqual(awards.p2.title, 'Cheeky Trickster', 'Player buying most tricks gets Cheeky Trickster');
  assertEqual(awards.p3.title, 'Bubble Hero', 'Player blocking with Bubble Shield gets Bubble Hero');
});

// ============================================================================
// Task 5 (v2.10): Kid-vs-Pro Adaptive Boss Scaling, Phase 2 Moves & 3 New Party Events
// ============================================================================
test('Task 5: Adaptive Co-op Boss scaling (Kid vs Family vs Pro) & +1 Kid bonus Golden Heart', () => {
  const M = require('../js/match.js');

  const kidTeam = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'Kid1', petId: 'sparky', difficulty: 'kid' },
      { id: 'p2', name: 'Kid2', petId: 'bloop', difficulty: 'kid', isBot: true },
    ],
    seed: 2101,
  });
  const famTeam = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'Fam1', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Fam2', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2102,
  });
  const proTeam = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'Pro1', petId: 'sparky', difficulty: 'pro' },
      { id: 'p2', name: 'Pro2', petId: 'bloop', difficulty: 'pro', isBot: true },
    ],
    seed: 2103,
  });

  assert(kidTeam.boss.maxHp < famTeam.boss.maxHp, 'All-Kid team faces lower Boss HP than Family team');
  assert(famTeam.boss.maxHp < proTeam.boss.maxHp, 'All-Pro team faces higher Boss HP than Family team');
  assertEqual(kidTeam.boss.attackIntervalSec, 14.5, 'All-Kid Boss attack interval is 14.5s');
  assertEqual(famTeam.boss.attackIntervalSec, 12, 'Family Boss attack interval is 12s');
  assertEqual(proTeam.boss.attackIntervalSec, 10.2, 'All-Pro Boss attack interval is 10.2s');
  assertEqual(kidTeam.teamHeartsMax, 5, '2-player team with a Kid gets +1 bonus Golden Heart (4 -> 5)');
  assertEqual(famTeam.teamHeartsMax, 4, '2-player all-Family team gets standard 4 Golden Hearts');
});

test('Task 5: Boss Phase 2 (<50% HP) unlocks Crown Bounce! move and 15% brisker cadence', () => {
  const C = require('../js/constants.js');
  const B = require('../js/board.js');
  const M = require('../js/match.js');

  const cm = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2104,
  });
  cm.countdownTimer = 0;
  cm.status = 'playing';
  const p1 = M.getPlayer(cm, 'p1');
  p1.board.bubbleShield = false;
  for (let x = 0; x < 6; x++) p1.board.grid[C.TOTAL_ROWS - 1][x] = 2;

  const baseInterval = cm.boss.attackIntervalSec;
  M.dealBossDamage(cm, p1, Math.ceil(cm.boss.maxHp * 0.55));
  assertEqual(cm.boss.phase, 2, 'Boss enters Phase 2 at <= 50% HP');
  assert(cm.boss.bubbleText.includes('Phase 2'), 'Boss announces Phase 2 callout');
  assert(cm.boss.attackIntervalSec < baseInterval * 0.9, 'Phase 2 speeds up Boss attack cadence by ~15%');
  assertEqual(cm.boss.nextMove.id, 'crown_bounce', 'Slime King Phase 2 queues Crown Bounce! move');

  // Execute Crown Bounce! -> Boss Cast Pop-Out then coats sticky slime + queues 1 gentle warning row
  cm.boss.telegraphTimer = 0.05;
  M.stepMatch(cm, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(cm, 0.1);
  let slimed = 0;
  for (let y = 0; y < C.TOTAL_ROWS; y++) {
    for (let x = 0; x < C.COLS; x++) if (p1.board.slimeGrid[y][x]) slimed++;
  }
  assert(slimed >= 1, 'Crown Bounce! coats blocks in sticky slime');
  assert(B.getPendingGarbageTotal(p1.board) >= 1, 'Crown Bounce! queues 1 gentle warning row');
});

test('Task 5: 3 New Party Events (Bubble Blessing, Spark Bonanza, Rainbow Rush) work in Versus & Co-op Boss', () => {
  const C = require('../js/constants.js');
  const M = require('../js/match.js');

  assert(C.PARTY_EVENTS.bubble_blessing, 'bubble_blessing exists in PARTY_EVENTS');
  assert(C.PARTY_EVENTS.spark_bonanza, 'spark_bonanza exists in PARTY_EVENTS');
  assert(C.PARTY_EVENTS.rainbow_rush, 'rainbow_rush exists in PARTY_EVENTS');

  const cm = M.createMatch({
    gameMode: 'coop_boss',
    partyEventsEnabled: true,
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family', skills: ['star_sweep', 'golden_drop'] },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family', skills: ['star_sweep', 'golden_drop'], isBot: true },
    ],
    seed: 2105,
  });
  cm.countdownTimer = 0;
  cm.status = 'playing';
  assertEqual(cm.partyEventsEnabled, true, 'Co-op Boss supports partyEventsEnabled');

  const p1 = M.getPlayer(cm, 'p1');
  p1.board.bubbleShield = false;
  const ev1 = M.triggerPartyEvent(cm, 'bubble_blessing');
  assert(ev1 && ev1.id === 'bubble_blessing', 'Bubble Blessing triggers in Co-op Boss');
  assertEqual(p1.board.bubbleShield, true, 'Bubble Blessing grants temporary Bubble Shield');

  const ev2 = M.triggerPartyEvent(cm, 'spark_bonanza');
  assert(ev2 && ev2.id === 'spark_bonanza', 'Spark Bonanza triggers');
  assertEqual(p1.board.nextQueue[0], 'BOMB', 'Spark Bonanza queues aimable Spark Bomb next');

  const ev3 = M.triggerPartyEvent(cm, 'rainbow_rush');
  assert(ev3 && ev3.id === 'rainbow_rush', 'Rainbow Rush triggers');
  assertEqual(ev3.timer, 15, 'Rainbow Rush lasts 15 seconds');
  p1.coins = 0;
  p1.board.piecesPlaced = 0;
  p1.board.grid[C.TOTAL_ROWS - 2][5] = 1;
  for (let x = 1; x < C.COLS; x++) p1.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  p1.board.active = { type: 'H1', rot: 0, x: -1, y: C.BUFFER_ROWS };
  M.applyPlayerAction(cm, 'p1', 'hard');
  assertEqual(p1.coins, ((C.LINE_COIN_TABLE[1] || 2) + 2) * 2, 'Rainbow Rush awards 2x Match Coins on Golden 1×1 line clear');
});

// ============================================================================
// Task 6 (v2.10): Co-op "Toss a Helper! (4 coins)" & 5-Tap Side-Line Cheer Spark
// ============================================================================
test('Task 6: M.tossTeammateHelper coin/cooldown/pureClassic guards, 1x1 + hole patch & Co-op bot rescue', () => {
  const C = require('../js/constants.js');
  const M = require('../js/match.js');
  const Bot = require('../js/bot.js');

  assertEqual(typeof M.tossTeammateHelper, 'function', 'M.tossTeammateHelper is exported');

  const cm = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'Mum', petId: 'sparky', difficulty: 'family' },
      { id: 'b1', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    seed: 2106,
  });
  cm.countdownTimer = 0;
  cm.status = 'playing';
  const p1 = M.getPlayer(cm, 'p1');
  const b1 = M.getPlayer(cm, 'b1');

  // Insufficient coins rejected
  p1.coins = 3;
  const rLow = M.tossTeammateHelper(cm, 'p1', 'b1');
  assertEqual(rLow.ok, false, 'Cannot toss helper with < 4 coins');

  // Put 1 trapped hole in b1's bottom row (cover col 4 at row TOTAL_ROWS-2)
  b1.board.grid[C.TOTAL_ROWS - 2][4] = 2;
  b1.board.grid[C.TOTAL_ROWS - 1][4] = 0;
  p1.coins = 5;
  const rOk = M.tossTeammateHelper(cm, 'p1', 'b1');
  assertEqual(rOk.ok, true, 'Toss a Helper succeeds with >= 4 coins in Co-op Boss');
  assertEqual(p1.coins, 1, 'Toss a Helper deducts 4 Match Coins');
  assertEqual(b1.board.nextQueue[0], 'H1', 'Toss a Helper queues Golden 1x1 on teammate NEXT');
  assert(b1.board.grid[C.TOTAL_ROWS - 1][4] !== 0, 'Toss a Helper paints shut 1 trapped hole on teammate board');

  // Cooldown guard prevents rapid double-toss
  p1.coins = 10;
  const rCd = M.tossTeammateHelper(cm, 'p1', 'b1');
  assertEqual(rCd.ok, false, 'Toss a Helper enforces 10s per-sender cooldown');
  assertEqual(rCd.reason, 'cooldown', 'Cooldown failure reports reason: cooldown');

  // Friendly Co-op bot automatically rescues struggling human teammate (free cooldown skill!)
  b1.coins = 7;
  b1.rescueSkillCooldown = 0;
  for (let y = C.TOTAL_ROWS - 1; y >= C.TOTAL_ROWS - 14; y--) p1.board.grid[y][0] = 2;
  const botCtrl = Bot.createBotController('b1', 'family');
  botCtrl.powerTimer = 0.01;
  botCtrl.pauseTimer = 10;
  Bot.stepBot(botCtrl, cm, 0.05);
  assert(b1.rescueSkillCooldown > 0, 'Co-op bot uses free Team Rescue skill (with cooldown) on struggling human teammate');
  assertEqual(p1.board.nextQueue[0], 'H1', 'Struggling human teammate receives bot-rescued Golden 1x1');
  assertEqual(p1.board.bubbleShield, true, 'Struggling human teammate receives Rescue Bubble Shield');
});

test('Task 6: M.tapSidelineCheer 5-tap Cheer Spark (cosmetic-only in Versus vs +2 coins + H1 in Co-op Boss)', () => {
  const M = require('../js/match.js');
  assertEqual(typeof M.tapSidelineCheer, 'function', 'M.tapSidelineCheer is exported');

  // 1. Versus: 5 taps fires purely cosmetic sparkles (0 coins, no H1 helper)
  const vm = M.createMatch({
    gameMode: 'versus',
    seats: [
      { id: 'p1', name: 'Kid', petId: 'sparky', difficulty: 'kid' },
      { id: 'p2', name: 'Dad', petId: 'bloop', difficulty: 'family' },
      { id: 'p3', name: 'Pip', petId: 'mocha', difficulty: 'family', isBot: true },
    ],
    seed: 2107,
  });
  vm.countdownTimer = 0;
  vm.status = 'playing';
  const vp1 = M.getPlayer(vm, 'p1');
  const vp2 = M.getPlayer(vm, 'p2');
  vp1.ko = true;
  vp1.isSupporter = true;
  vp2.coins = 0;
  vp2.board.nextQueue[0] = 'T';

  for (let t = 1; t <= 4; t++) {
    const r = M.tapSidelineCheer(vm, 'p1', 'p2');
    assertEqual(r.ok, true, `Versus Cheer tap ${t} succeeds`);
    assertEqual(r.sparked, false, `Versus Cheer tap ${t} charges without bursting yet`);
    assertEqual(r.count, t, `Cheer Spark meter shows ${t}/5`);
  }
  const vBurst = M.tapSidelineCheer(vm, 'p1', 'p2');
  assertEqual(vBurst.ok, true, 'Versus 5th tap succeeds');
  assertEqual(vBurst.sparked, true, 'Versus 5th tap fires Cheer Spark burst');
  assertEqual(vp2.coins, 0, 'Versus Cheer Spark stays purely cosmetic (0 coins)');
  assertEqual(vp2.board.nextQueue[0], 'T', 'Versus Cheer Spark does not inject helper cube');
  assert(vp2.petDanceTimer > 0, 'Versus Cheer Spark makes cheered Pet dance joyfully');

  // 2. Co-op Boss: 5th tap gifts +2 Match Coins & 1x1 Golden Helper!
  const cm = M.createMatch({
    gameMode: 'coop_boss',
    seats: [
      { id: 'p1', name: 'Kid', petId: 'sparky', difficulty: 'kid' },
      { id: 'p2', name: 'Dad', petId: 'bloop', difficulty: 'family' },
    ],
    seed: 2108,
  });
  cm.countdownTimer = 0;
  cm.status = 'playing';
  const cp1 = M.getPlayer(cm, 'p1');
  const cp2 = M.getPlayer(cm, 'p2');
  cp1.ko = true;
  cp1.isSupporter = true;
  cp2.coins = 1;
  cp2.board.nextQueue[0] = 'J';
  for (let t = 1; t <= 4; t++) M.tapSidelineCheer(cm, 'p1', 'p2');
  const cBurst = M.tapSidelineCheer(cm, 'p1', 'p2');
  assertEqual(cBurst.sparked, true, 'Co-op Boss 5th tap fires Cheer Spark burst');
  assertEqual(cp2.coins, 3, 'Co-op Boss Cheer Spark gifts +2 Match Coins');
  assertEqual(cp2.board.nextQueue[0], 'H1', 'Co-op Boss Cheer Spark gifts 1x1 Golden Helper');
});

// ============================================================================
// Task 7 (v3.0): 3 Arena Bosses (Slime King, Frost Yeti, Truffle Toad) & Arena Frame Trims
// ============================================================================
test('Task 7: All 3 Arenas spawn matching C.BOSSES Boss and execute Phase 1 & Phase 2 moves', () => {
  const C = require('../js/constants.js');
  const B = require('../js/board.js');
  const M = require('../js/match.js');

  assert(C.BOSSES && C.BOSSES.slime_king && C.BOSSES.frost_yeti && C.BOSSES.truffle_toad, 'C.BOSSES defines all 3 Arena Bosses');
  assertEqual(typeof C.getBossForArena, 'function', 'C.getBossForArena is exported');

  // 1. Arctic Pairs -> Frost Yeti (Snowball Freeze, Icicle Tumble, Phase 2 Blizzard Roar)
  const arctic = M.createMatch({
    gameMode: 'coop_boss',
    arena: 'arctic_pairs',
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'kid', isBot: true },
    ],
    seed: 3001,
  });
  arctic.countdownTimer = 0;
  arctic.status = 'playing';
  assertEqual(arctic.boss.bossId, 'frost_yeti', 'Arctic Pairs spawns Frost Yeti');
  assertEqual(arctic.boss.name, 'Frost Yeti', 'Frost Yeti display name');

  const ap1 = M.getPlayer(arctic, 'p1');
  const ap2 = M.getPlayer(arctic, 'p2');
  ap1.board.bubbleShield = false;
  ap2.board.bubbleShield = false;
  // Move 1: Snowball Freeze! -> frostLockDrops (Family: 2, Kid: 1)
  arctic.boss.nextMove = C.BOSSES.frost_yeti.moves[0];
  arctic.boss.telegraphTimer = 0.05;
  M.stepMatch(arctic, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(arctic, 0.1);
  assertEqual(ap1.board.frostLockDrops, 2, 'Frost Yeti Snowball Freeze freezes Family bottom rows for 2 drops');
  assertEqual(ap2.board.frostLockDrops, 1, 'Frost Yeti Snowball Freeze freezes Kid bottom rows for 1 drop');

  // Move 2: Icicle Tumble! -> Mystery Ribbon surprise swap (or NEXT wrap fallback)
  arctic.boss.nextMove = C.BOSSES.frost_yeti.moves[1];
  arctic.boss.telegraphTimer = 0.05;
  M.stepMatch(arctic, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(arctic, 0.1);
  assert((ap1.board.mysteryRibbonSwapFx && ap1.board.mysteryRibbonSwapFx.timer > 0) || ap1.board.mysteryRibbonRemaining >= 1, 'Frost Yeti Icicle Tumble triggers Mystery Ribbon surprise swap');

  // Phase 2: Blizzard Roar! -> frost lock + 1 snowy warning row
  ap1.board.frostLockDrops = 0;
  M.dealBossDamage(arctic, ap1, Math.ceil(arctic.boss.maxHp * 0.55));
  assertEqual(arctic.boss.phase, 2, 'Frost Yeti enters Phase 2');
  assertEqual(arctic.boss.nextMove.id, 'blizzard_roar', 'Frost Yeti Phase 2 queues Blizzard Roar!');
  arctic.boss.telegraphTimer = 0.05;
  M.stepMatch(arctic, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(arctic, 0.1);
  assert(ap1.board.frostLockDrops >= 1, 'Blizzard Roar applies frost lock');
  assert(B.getPendingGarbageTotal(ap1.board) >= 1, 'Blizzard Roar queues snowy warning row');

  // 2. Mushroom Forest -> Truffle Toad (Giggle Spores, Bouncy Caps, Phase 2 Mega Toad Hop)
  const mush = M.createMatch({
    gameMode: 'coop_boss',
    arena: 'mushroom_forest',
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'mocha', difficulty: 'family', isBot: true },
    ],
    seed: 3002,
  });
  mush.countdownTimer = 0;
  mush.status = 'playing';
  assertEqual(mush.boss.bossId, 'truffle_toad', 'Mushroom Forest spawns Truffle Toad');
  assertEqual(mush.boss.name, 'Truffle Toad', 'Truffle Toad display name');
  const mp1 = M.getPlayer(mush, 'p1');
  mp1.board.bubbleShield = false;
  for (let x = 0; x < 5; x++) mp1.board.grid[C.TOTAL_ROWS - 1][x] = 3;

  // Move 1: Giggle Spores! -> giggleTwistFx
  mush.boss.nextMove = C.BOSSES.truffle_toad.moves[0];
  mush.boss.telegraphTimer = 0.05;
  M.stepMatch(mush, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(mush, 0.1);
  assert(mp1.board.giggleTwistFx && mp1.board.giggleTwistFx.timer > 0, 'Truffle Toad Giggle Spores triggers Giggle Twist');

  // Move 2: Bouncy Caps! -> rowScrambleFx
  mush.boss.nextMove = C.BOSSES.truffle_toad.moves[1];
  mush.boss.telegraphTimer = 0.05;
  M.stepMatch(mush, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(mush, 0.1);
  assert(mp1.board.rowScrambleFx && mp1.board.rowScrambleFx.timer > 0, 'Truffle Toad Bouncy Caps triggers Row Scrambler');

  // Phase 2: Mega Toad Hop! -> side-bump + slimed blocks
  M.dealBossDamage(mush, mp1, Math.ceil(mush.boss.maxHp * 0.55));
  assertEqual(mush.boss.nextMove.id, 'mega_toad_hop', 'Truffle Toad Phase 2 queues Mega Toad Hop!');
  mush.boss.telegraphTimer = 0.05;
  M.stepMatch(mush, 0.1);
  for (let s = 0; s < 14; s++) M.stepMatch(mush, 0.1);
  let mushSlime = 0;
  for (let y = 0; y < C.TOTAL_ROWS; y++) {
    for (let x = 0; x < C.COLS; x++) if (mp1.board.slimeGrid[y][x]) mushSlime++;
  }
  assert(mushSlime >= 1, 'Mega Toad Hop coats mushroom slime blocks');
});

test('Task 7: Offscreen Arena wooden frame trim caching keyed by arenaId & Boss WebP assets < 80 KB with zero stray png/jpg', () => {
  const rendSrc = fs.readFileSync(path.join(ROOT, 'js', 'renderer.js'), 'utf8');
  assert(rendSrc.includes('getCachedBoardFrame') && rendSrc.includes('arenaId'), 'getCachedBoardFrame caches custom trims per arenaId');
  const assetFiles = fs.readdirSync(path.join(ROOT, 'assets'));
  const strayRaw = assetFiles.filter((f) => /\.(png|jpe?g)$/i.test(f));
  assertEqual(strayRaw.length, 0, `Zero raw .png/.jpg leftovers in assets/, found: ${strayRaw.join(', ')}`);
  const newBosses = [
    'boss_frost_yeti_idle.webp',
    'boss_frost_yeti_attack.webp',
    'boss_truffle_toad_idle.webp',
    'boss_truffle_toad_attack.webp',
  ];
  for (const f of newBosses) {
    const p = path.join(ROOT, 'assets', f);
    assert(fs.existsSync(p), `New Boss sprite exists: ${f}`);
    const sz = fs.statSync(p).size;
    assert(sz > 2000 && sz < 80 * 1024, `${f} is compressed < 80 KB (${Math.round(sz / 1024)} KB)`);
  }
});

// ============================================================================
// Task 8 (v3.0): 2v2 Family Team Versus ("Sun Team vs Moon Team")
// ============================================================================
test('Task 8: 2v2 Team Versus zero friendly fire, partner Helper toss, 3.5s Team Combo & Team Victory ranking', () => {
  const C = require('../js/constants.js');
  const B = require('../js/board.js');
  const M = require('../js/match.js');
  const Bot = require('../js/bot.js');

  assert(C.TEAMS && C.TEAMS.sun && C.TEAMS.moon, 'C.TEAMS defines Sun Team and Moon Team');

  const tm = M.createMatch({
    gameMode: 'versus_teams',
    seats: [
      { id: 'p1', name: 'Mum', petId: 'sparky', difficulty: 'family', teamId: 'sun', skills: ['dragon_blast', 'golden_drop'] },
      { id: 'p2', name: 'Kid', petId: 'bloop', difficulty: 'kid', teamId: 'sun', isBot: true, skills: ['star_sweep', 'golden_drop'] },
      { id: 'p3', name: 'Dad', petId: 'mocha', difficulty: 'family', teamId: 'moon', isBot: true, skills: ['dragon_blast', 'frost_lock'] },
      { id: 'p4', name: 'Pip', petId: 'rexy', difficulty: 'family', teamId: 'moon', isBot: true, skills: ['slime_splat', 'golden_drop'] },
    ],
    seed: 3008,
  });
  tm.countdownTimer = 0;
  tm.status = 'playing';
  assertEqual(tm.isTeams, true, '2v2 Team Versus sets match.isTeams = true');

  const p1 = M.getPlayer(tm, 'p1');
  const p2 = M.getPlayer(tm, 'p2');
  const p3 = M.getPlayer(tm, 'p3');
  const p4 = M.getPlayer(tm, 'p4');
  assertEqual(p1.teamId, 'sun', 'Seat 1 on Sun Team');
  assertEqual(p2.teamId, 'sun', 'Seat 2 on Sun Team');
  assertEqual(p3.teamId, 'moon', 'Seat 3 on Moon Team');
  assertEqual(p4.teamId, 'moon', 'Seat 4 on Moon Team');

  // 1. Strict zero friendly fire: auto-leader, manual tap, and bot targeting never pick a teammate
  M.setManualTarget(tm, 'p1', 'p2');
  assertEqual(p1.manualTargetId, null, 'Manual target refuses to lock onto own teammate');
  for (const mode of C.TARGET_MODES) {
    M.setTargetMode(tm, 'p1', mode);
    const tid = M.resolveTargetId(tm, 'p1');
    assert(tid === 'p3' || tid === 'p4', `Target mode ${mode} strictly picks Moon rival, never Sun teammate (got ${tid})`);
  }
  const botP3 = Bot.createBotController('p3', 'family');
  botP3.powerTimer = 0.01;
  botP3.pauseTimer = 10;
  p4.board.bubbleShield = false;
  Bot.stepBot(botP3, tm, 0.05);
  assertEqual(B.getPendingGarbageTotal(p4.board), 0, 'Moon bot never fires Dragon Blast at Moon partner');

  // 2. Partner Toss-a-Helper works in 2v2 Teams (and fails against rival)
  p1.coins = 5;
  assertEqual(M.tossTeammateHelper(tm, 'p1', 'p3').ok, false, 'Cannot toss Helper to rival team');
  const hRes = M.tossTeammateHelper(tm, 'p1', 'p2');
  assertEqual(hRes.ok, true, 'Partner Toss-a-Helper succeeds in 2v2 Teams');
  assertEqual(p2.board.nextQueue[0], 'H1', 'Sun partner receives Golden 1x1 Helper');

  // 3. Team Combo Burst when both Sun partners clear lines within 3.5s
  tm.cutIns = [];
  p1.board.hitPauseTimer = 0;
  p2.board.hitPauseTimer = 0;
  p1.coins = 0;
  p2.coins = 0;
  p3.board.pendingGarbage = [];
  p4.board.pendingGarbage = [];
  tm.elapsedSec = 10.0;
  p1.board.grid[C.TOTAL_ROWS - 2][5] = 1;
  for (let x = 1; x < C.COLS; x++) p1.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  p1.board.active = { type: 'H1', rot: 0, x: -1, y: C.BUFFER_ROWS };
  M.applyPlayerAction(tm, 'p1', 'hard');

  tm.elapsedSec = 12.0; // within 3.5s!
  const p1CoinsAfterFirst = p1.coins;
  p2.board.grid[C.TOTAL_ROWS - 2][5] = 1;
  for (let x = 1; x < C.COLS; x++) p2.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  p2.board.active = { type: 'H1', rot: 0, x: -1, y: C.BUFFER_ROWS };
  M.applyPlayerAction(tm, 'p2', 'hard');
  assert(tm.eventLog.some((e) => e.type === 'team_combo' && e.teamId === 'sun'), 'Team Combo event fires when Sun partners clear within 3.5s');
  assertEqual(p1.coins, p1CoinsAfterFirst + 2, 'Sun Team Combo awards +2 bonus coins to partner');
  assert(B.getPendingGarbageTotal(p3.board) + B.getPendingGarbageTotal(p4.board) >= 1, 'Team Combo sends +1 bonus warning row to rival team leader');

  // 4. Team Victory Resolution: KO'ing one Moon player does NOT end match; KO'ing both crowns Sun Team!
  p3.hearts = 0;
  M.handlePlayerTopOut(tm, 'p3');
  assertEqual(tm.status, 'playing', 'Match continues while Moon Team still has 1 player standing');
  p4.hearts = 0;
  M.handlePlayerTopOut(tm, 'p4');
  assertEqual(tm.status, 'finished', 'Match ends when Moon Team has 0 players standing');
  assertEqual(tm.winningTeamId, 'sun', 'Sun Team is crowned winner');
});

// ============================================================================
// 60. v3.1 Live Desktop QA Fixes (2v2 Cheer, Frost Shield, Idle Economy, Helper Placement & Motion)
// ============================================================================
test('60. v3.1 2v2 knocked-out Cheer defaults to partner, Frost Shield never freezes, idle coins & helper placement fair', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  // 1. 2v2 Knocked-out Sun player defaults Cheer to Sun partner (even when Moon rival is earlier in players array!)
  const tm = M.createMatch({
    seats: [
      { id: 'p1', name: 'SunLead', petId: 'sparky', difficulty: 'family', teamId: 'sun' },
      { id: 'p2', name: 'MoonA', petId: 'bloop', difficulty: 'family', isBot: true, teamId: 'moon' },
      { id: 'p3', name: 'SunMate', petId: 'mocha', difficulty: 'family', isBot: true, teamId: 'sun' },
      { id: 'p4', name: 'MoonB', petId: 'rexy', difficulty: 'family', isBot: true, teamId: 'moon' },
    ],
    gameMode: 'versus_teams',
    seed: 3101,
  });
  const p1 = M.getPlayer(tm, 'p1');
  const p2 = M.getPlayer(tm, 'p2');
  const p3 = M.getPlayer(tm, 'p3');
  p1.hearts = 0;
  M.handlePlayerTopOut(tm, 'p1');
  assertEqual(p1.isSupporter, true, 'Knocked-out Sun player becomes supporter');
  const defTarget = M.getDefaultCheerTarget(tm, p1);
  assertEqual(defTarget.id, 'p3', 'Default 2v2 cheer target is Sun partner, NOT Moon rival p2');
  const tapRes = M.tapSidelineCheer(tm, 'p1', null);
  assertEqual(tapRes.ok, true, 'Sideline cheer tap succeeds');
  assertEqual(tapRes.targetId, 'p3', 'Sideline cheer defaults to Sun partner');
  // Even if player explicitly chooses Moon rival p2, no help benefit (coins/helper) is ever given to rival
  p1.cheerTargetId = 'p2';
  p1.cheerSparkCount = 4;
  p2.coins = 0;
  const rivalSpark = M.tapSidelineCheer(tm, 'p1', 'p2');
  assertEqual(rivalSpark.sparked, true, 'Explicit rival cheer spark triggers celebratory animation');
  assertEqual(rivalSpark.coinsAwarded, 0, 'Rival never receives coin benefit from cheer');
  assertEqual(rivalSpark.helperQueued, false, 'Rival never receives helper benefit from cheer');

  // 2. Frost Yeti Snowball Freeze & Blizzard Roar blocked by Bubble Shield NEVER applies FROZEN
  const cm = M.createMatch({
    seats: [
      { id: 'p1', name: 'Hero', petId: 'sparky', difficulty: 'family', skills: ['bubble_shield', 'star_sweep'] },
      { id: 'p2', name: 'Mate', petId: 'bloop', difficulty: 'family', isBot: true },
    ],
    gameMode: 'coop_boss',
    arena: 'arctic_pairs',
    seed: 3102,
  });
  const hero = M.getPlayer(cm, 'p1');
  hero.board.bubbleShield = true;
  hero.board.frostLockDrops = 0;
  cm.boss.nextMove = C.BOSS_CONFIG.frost_yeti.moves[0]; // snowball_freeze
  cm.boss.telegraphTimer = 0.05;
  M.stepMatch(cm, 0.08);
  for (let s = 0; s < 14; s++) M.stepMatch(cm, 0.1);
  assertEqual(hero.board.bubbleShield, false, 'Bubble Shield consumed blocking Snowball Freeze');
  assertEqual(hero.board.frostLockDrops, 0, 'FROZEN never applied when Bubble Shield blocked Snowball Freeze');

  hero.board.bubbleShield = true;
  hero.board.frostLockDrops = 0;
  cm.boss.nextMove = C.BOSS_CONFIG.frost_yeti.phase2Move; // blizzard_roar
  cm.boss.telegraphTimer = 0.05;
  M.stepMatch(cm, 0.08);
  for (let s = 0; s < 14; s++) M.stepMatch(cm, 0.1);
  assertEqual(hero.board.bubbleShield, false, 'Bubble Shield consumed blocking Blizzard Roar');
  assertEqual(hero.board.frostLockDrops, 0, 'FROZEN never applied when Bubble Shield blocked Blizzard Roar');

  // 3. Idle player does NOT farm free pieceCoins, while active player DOES
  const idleB = B.createBoard({ difficulty: 'kid', seed: 3103 });
  let idleCoins = 0;
  for (let i = 0; i < 6; i++) {
    // Let gravity auto-drop & lock without any player input (actedThisPiece === false)
    let lockedRes = null;
    for (let step = 0; step < 300; step++) {
      const r = B.stepBoard(idleB, 0.1, false);
      if (r && r.locked) { lockedRes = r; break; }
    }
    assert(lockedRes && lockedRes.locked, 'Idle piece auto-dropped and locked');
    idleCoins += lockedRes.pieceCoins || 0;
  }
  assertEqual(idleCoins, 0, 'Untouched idle player earns 0 free pieceCoins');

  const activeB = B.createBoard({ difficulty: 'kid', seed: 3104 });
  let activeCoins = 0;
  for (let i = 0; i < 4; i++) {
    B.movePiece(activeB, i % 2 === 0 ? -1 : 1, 0);
    const r = B.hardDrop(activeB);
    activeCoins += r.pieceCoins || 0;
  }
  assert(activeCoins >= 2, `Active player earns normal pieceCoins (got ${activeCoins})`);

  // 4. H1 Golden Helper spawns over shallow/low column instead of towering in centre column 4
  const hBoard = B.createBoard({ difficulty: 'kid', seed: 3105 });
  // Build a tall centre spire in columns 3, 4, 5
  for (let y = C.TOTAL_ROWS - 10; y < C.TOTAL_ROWS; y++) {
    hBoard.grid[y][3] = 1;
    hBoard.grid[y][4] = 2;
    hBoard.grid[y][5] = 3;
  }
  hBoard.nextQueue[0] = 'H1';
  B.spawnNextPiece(hBoard);
  assertEqual(hBoard.active.type, 'H1', 'H1 helper spawned');
  const hCells = B.getActiveCells(hBoard.active);
  assert(hCells[0].x < 3 || hCells[0].x > 5, `H1 helper spawns in a low column (col ${hCells[0].x}) instead of towering centre`);

  // 5. Piece animation state triggers & decays cleanly
  const animB = B.createBoard({ difficulty: 'family', seed: 3106 });
  animB.active = { type: 'T', rot: 0, x: 4, y: C.BUFFER_ROWS + 2 };
  B.movePiece(animB, 1, 0);
  assert(Math.abs(animB.moveOffsetX) > 0.5 && animB.moveLean > 0.5, 'Move sets horizontal tween offset & lean');
  B.rotatePiece(animB, 1);
  assert(animB.rotSpring > 0.5 && animB.rotPop > 0.5, 'Rotate sets spring overshoot & pop scale');
  B.stepBoard(animB, 0.05, false);
  assert(Math.abs(animB.moveOffsetX) < 1.0 && animB.rotPop < 1.0, 'Animation state decays smoothly over time');

  // 6. Zero hardcoded Slime King copy leak in Co-op Boss Trick descriptions
  Object.values(C.TRICKS).forEach((tr) => {
    assert(!/Slime King/i.test(tr.bossDesc || ''), `Trick ${tr.id} bossDesc has zero Slime King leak`);
    assert(!/Slime Spin/i.test(tr.bossName || ''), `Trick ${tr.id} bossName has zero Slime King leak`);
  });
});

test('test_v32_skill_balance_golden_twins_rainbow_shave_slime_puddles', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    seats: [
      { id: 'p1', name: 'Star', petId: 'sparky', difficulty: 'family', skills: ['golden_drop', 'rainbow_beam'] },
      { id: 'p2', name: 'Mia', petId: 'bloop', difficulty: 'kid', skills: ['slime_splat', 'thunder_zap'], isBot: true },
    ],
    seed: 3201,
  });
  const p1 = m.players[0];
  const p2 = m.players[1];

  // 1. Golden 1x1 queues 2 H1 cubes at 16s cooldown & awards +2 bonus coins on clear
  const gd = M.useSkill(m, 'p1', 0);
  assertEqual(gd.ok, true, 'Golden 1×1 casts cleanly');
  assertEqual(p1.skillCooldowns[0], 16, 'Golden 1×1 enters 16s cooldown');
  assertEqual(p1.board.nextQueue[0], 'H1', '1st queued piece is Golden 1×1');
  assertEqual(p1.board.nextQueue[1], 'H1', '2nd queued piece is Golden 1×1');
  p1.coins = 0;
  p1.board.piecesPlaced = 0;
  M.stepMatch(m, 0.1);
  p1.board.grid[C.TOTAL_ROWS - 2][5] = 1;
  for (let x = 1; x < C.COLS; x++) p1.board.grid[C.TOTAL_ROWS - 1][x] = 2;
  p1.board.active = { type: 'H1', rot: 0, x: -1, y: C.BUFFER_ROWS };
  const clearRes = M.applyPlayerAction(m, 'p1', 'hard');
  assertEqual(clearRes.lockResult.linesCleared, 1, 'Golden 1×1 completes line');
  assertEqual(p1.coins, (C.LINE_COIN_TABLE[1] || 2) + 2, 'Golden 1×1 awards +2 bonus Match Coins on line clear');

  // 2. Rainbow Beam (24s) sweeps top 2 occupied rows horizontally AND pops slime puddles in those rows
  B.clearBoardGrid(p1.board);
  p1.board.grid[C.TOTAL_ROWS - 5][2] = 1;
  p1.board.grid[C.TOTAL_ROWS - 4][6] = 2;
  p1.board.grid[C.TOTAL_ROWS - 1][0] = 3;
  p1.board.slimeGrid[C.TOTAL_ROWS - 5][3] = 2;
  const rb = M.useSkill(m, 'p1', 1);
  assertEqual(rb.ok, true, 'Rainbow Beam casts');
  assertEqual(p1.skillCooldowns[1], 24, 'Rainbow Beam enters 24s cooldown');
  assertEqual(rb.effect.zapped, 2, 'Rainbow Beam vaporises both peak blocks in top 2 rows');
  assertEqual(rb.effect.slimePopped, 1, 'Rainbow Beam pops slime puddle in top 2 rows');
  assertEqual(p1.board.grid[C.TOTAL_ROWS - 1][0], 3, 'Lower rows below top 2 remain untouched');

  // 3. Kid Slime Splat target gets 2 puddles for 1 drop, never in top 4 visible rows
  B.clearBoardGrid(p2.board);
  for (let x = 0; x < C.COLS; x++) p2.board.grid[C.TOTAL_ROWS - 1][x] = x === 4 ? 0 : 1;
  const kidSlime = B.applySlimeSplatImpact(p2.board, true, 'left');
  assertEqual(kidSlime.puddlesPlaced, 2, 'Kid target receives 2 slime puddles');
  assertEqual(kidSlime.drops, 1, 'Kid slime puddles last 1 drop');
  assert(kidSlime.puddles.every((pt) => pt.row >= 4), 'Slime puddles never spawn in top 4 visible spawn rows');
});

test('test_v33_boss_cast_showcase_thrown_blocks_hit_sprites_and_team_rescue', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  // 1. All 3 Bosses have dedicated < 80 KB hit sprites
  const hitFiles = ['boss_slime_king_hit.webp', 'boss_frost_yeti_hit.webp', 'boss_truffle_toad_hit.webp'];
  for (const f of hitFiles) {
    const p = path.join(ROOT, 'assets', f);
    assert(fs.existsSync(p), `Boss hit sprite exists: ${f}`);
    const sz = fs.statSync(p).size;
    assert(sz > 2000 && sz < 80 * 1024, `${f} is compressed < 80 KB (${Math.round(sz / 1024)} KB)`);
  }
  assertEqual(C.BOSS_CONFIG.frost_yeti.hitSrc, 'assets/boss_frost_yeti_hit.webp', 'Frost Yeti uses dedicated hit sprite');
  assertEqual(C.BOSS_CONFIG.truffle_toad.hitSrc, 'assets/boss_truffle_toad_hit.webp', 'Truffle Toad uses dedicated hit sprite');

  // 2. Boss hit increments hitSeq, triggers impactFlashTimer & fires player_boss_strike arc
  const m = M.createMatch({
    gameMode: 'coop_boss',
    arena: 'arctic_pairs',
    seats: [
      { id: 'p1', name: 'Mum', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'Dad', petId: 'bloop', difficulty: 'family' },
    ],
    seed: 3301,
  });
  m.countdownTimer = 0;
  m.status = 'playing';
  const p1 = M.getPlayer(m, 'p1');
  const p2 = M.getPlayer(m, 'p2');
  p1.board.bubbleShield = false;
  p2.board.bubbleShield = false;

  M.dealBossDamage(m, p1, 14);
  assertEqual(m.boss.hitSeq, 1, 'Boss hit increments hitSeq');
  assert(m.boss.impactFlashTimer > 0.2, 'Boss hit triggers impactFlashTimer');
  assert(m.spellArcs.some((a) => a.kind === 'player_boss_strike' && a.toId === 'boss'), 'Player hit fires strike bolt into Boss');

  // 3. Boss Skill Pop-Out plays BEFORE effect lands, then Boss hurls 3 tumbling random blocks per player!
  m.boss.nextMove = C.BOSS_CONFIG.frost_yeti.moves[0]; // snowball_freeze
  m.boss.telegraphTimer = 0.05;
  M.stepMatch(m, 0.1);
  assert(m.boss.castShowcaseTimer > 0.5, 'Boss enters cast showcase before landing effect');
  assert(m.cutIns.some((c) => c.kind === 'boss_skill' && c.bossId === 'frost_yeti'), 'Boss Skill Pop-Out cut-in active');
  assertEqual(p1.board.frostLockDrops, 0, 'Effect does NOT land until Boss Cast Pop-Out finishes');
  for (let s = 0; s < 14; s++) M.stepMatch(m, 0.1);
  const thrown = m.spellArcs.filter((a) => a.kind === 'boss_thrown_block' && a.toId === 'p1');
  assertEqual(thrown.length, 3, 'Boss hurls 3 tumbling random blocks at each player');
  assertEqual(p1.board.frostLockDrops, 2, 'Snowball Freeze lands immediately after Cast Pop-Out');

  // 4. Call for Help (SOS) + Free Cooldown Team Rescue skill
  const sos1 = M.callForHelp(m, 'p1');
  assertEqual(sos1.ok, true, 'Player can Call for Help in Co-op Boss');
  assert(p1.sosTimer > 5, 'Call for Help activates SOS beacon timer');
  assertEqual(p1.sosCooldown, C.SOS_COOLDOWN_SEC, 'Call for Help sets 15s cooldown');
  const sosSpam = M.callForHelp(m, 'p1');
  assertEqual(sosSpam.ok, false, 'Call for Help respects cooldown');

  // Stack p1 high & frost-locked, then p2 saves p1 for free!
  for (let y = C.TOTAL_ROWS - 1; y >= C.TOTAL_ROWS - 8; y--) p1.board.grid[y][2] = 3;
  p2.coins = 0;
  const saveRes = M.rescueTeammate(m, 'p2', 'p1');
  assertEqual(saveRes.ok, true, 'Teammate Rescue works for free (0 coins)');
  assertEqual(saveRes.wasSos, true, 'Rescue detects active SOS call');
  assertEqual(p2.rescueSkillCooldown, C.RESCUE_SKILL_SOS_COOLDOWN_SEC, 'Answering SOS uses brisker 12s rescue cooldown');
  assertEqual(p1.sosTimer, 0, 'Rescue clears target SOS beacon');
  assertEqual(p1.board.frostLockDrops, 0, 'Rescue cleanses frost lock');
  assertEqual(saveRes.rowsCleared, 2, 'Rescue shaves top 2 messy rows on high stack');
  assertEqual(p1.board.nextQueue[0], 'H1', 'Rescue queues a Golden 1x1 Helper cube');
  assertEqual(p1.board.bubbleShield, true, 'Rescue grants a temporary Rescue Bubble Shield');
  const saveCd = M.rescueTeammate(m, 'p2', 'p1');
  assertEqual(saveCd.ok, false, 'Team Rescue enforces cooldown');
});

test('test_v34_four_unique_pet_ultimates_charge_cast_and_zero_carryover', () => {
  const C = require(path.join(ROOT, 'js', 'constants.js'));
  const B = require(path.join(ROOT, 'js', 'board.js'));
  const M = require(path.join(ROOT, 'js', 'match.js'));

  const m = M.createMatch({
    gameMode: 'coop_boss',
    arena: 'windmill_meadow',
    seats: [
      { id: 'p1', name: 'A', petId: 'sparky', difficulty: 'family' },
      { id: 'p2', name: 'B', petId: 'bloop', difficulty: 'family' },
      { id: 'p3', name: 'C', petId: 'mocha', difficulty: 'family' },
      { id: 'p4', name: 'D', petId: 'rexy', difficulty: 'family' },
    ],
    seed: 3401,
  });
  m.countdownTimer = 0;
  m.status = 'playing';
  const [p1, p2, p3, p4] = m.players;
  assertEqual(p1.petUltMeter, 0, 'Pet Ultimate starts at 0% (zero carryover)');
  assertEqual(M.usePetUltimate(m, 'p1').ok, false, 'Cannot cast Pet Ultimate before 100%');

  // 1. Sparky — Dragon Nova (top 2 shave + heavy Boss damage)
  p1.petUltMeter = 100;
  p1.board.grid[C.TOTAL_ROWS - 3][2] = 2;
  const hp1 = m.boss.hp;
  const u1 = M.usePetUltimate(m, 'p1');
  assertEqual(u1.ok, true, 'Sparky Dragon Nova casts at 100%');
  assertEqual(p1.petUltMeter, 0, 'Pet Ultimate resets to 0% after cast');
  assert(hp1 - m.boss.hp >= 26, 'Sparky Dragon Nova deals heavy Boss damage');

  // 2. Bloop — Royal Surge (washes 2 messiest rows + whole-team Bubble Shield + Boss splash)
  p2.petUltMeter = 100;
  p1.board.bubbleShield = false;
  p2.board.bubbleShield = false;
  p2.board.grid[C.TOTAL_ROWS - 2][3] = 2;
  p2.board.grid[C.TOTAL_ROWS - 1][4] = 2;
  const hp2 = m.boss.hp;
  const u2 = M.usePetUltimate(m, 'p2');
  assertEqual(u2.ok, true, 'Bloop Royal Surge casts');
  assertEqual(u2.detail.rowsCleared, 2, 'Bloop Royal Surge washes 2 messy rows');
  assertEqual(p1.board.bubbleShield, true, 'Bloop Royal Surge shields teammates');
  assertEqual(p2.board.bubbleShield, true, 'Bloop Royal Surge shields caster');
  assert(hp2 - m.boss.hp >= 16, 'Bloop Royal Surge splashes Boss for damage');

  // 3. Mocha — Starlight Fix (patches trapped holes + 2 Golden 1x1 + Boss hit)
  p3.petUltMeter = 100;
  p3.board.grid[C.TOTAL_ROWS - 2][2] = 3;
  p3.board.grid[C.TOTAL_ROWS - 1][2] = 0;
  const u3 = M.usePetUltimate(m, 'p3');
  assertEqual(u3.ok, true, 'Mocha Starlight Fix casts');
  assert(u3.detail.holesPatched >= 1, 'Mocha patches trapped holes');
  assertEqual(p3.board.nextQueue[0], 'H1', 'Mocha queues 1st Golden 1x1');
  assertEqual(p3.board.nextQueue[1], 'H1', 'Mocha queues 2nd Golden 1x1');

  // 4. Rexy — Dino Stomp (stomps bottom 2 rows + heavy Boss damage)
  p4.petUltMeter = 100;
  for (let x = 0; x < 5; x++) p4.board.grid[C.TOTAL_ROWS - 1][x] = 4;
  const hp4 = m.boss.hp;
  const u4 = M.usePetUltimate(m, 'p4');
  assertEqual(u4.ok, true, 'Rexy Dino Stomp casts');
  assert(hp4 - m.boss.hp >= 26, 'Rexy Dino Stomp deals heavy Boss damage');
});

test('64. v3.4 Giggle Twist rotation lock, Mystery Ribbon surprise swap, and Skill Lab Golden 1x1 fix', () => {
  const B = require('../js/board.js');
  const M = require('../js/match.js');
  // 1. Giggle Twist locks rotation on Family/Pro until dropped or held
  const bFam = B.createBoard({ difficulty: 'family', seed: 9101 });
  bFam.active = { type: 'T', rot: 0, x: 4, y: 8 };
  const tw = B.applyGiggleTwist(bFam, false);
  assertEqual(tw.locked, true, 'Giggle Twist locks rotation on Family/Pro');
  assertEqual(bFam.active.rot, 1, 'Giggle Twist rotates active piece once');
  assertEqual(bFam.active.rotationLocked, true, 'Active piece carries rotationLocked flag');
  assertEqual(B.rotatePiece(bFam, -1), false, 'Locked piece cannot rotate back');
  assertEqual(bFam.active.rot, 1, 'Rotation stays unchanged when locked');
  assert(bFam.rotateLockShakeTimer > 0, 'Attempting to rotate triggers locked shake');
  assertEqual(B.movePiece(bFam, -1, 0), true, 'Locked piece can still slide sideways');
  assertEqual(bFam.active.rotationLocked, true, 'Sliding preserves rotationLocked flag');
  assertEqual(B.holdPiece(bFam), true, 'HOLD swaps out the locked piece');
  assertEqual(!!bFam.active.rotationLocked, false, 'Swapped piece from HOLD is unlocked');

  // Kid variant spins NEXT without locking active piece
  const bKid = B.createBoard({ difficulty: 'kid', seed: 9102 });
  bKid.active = { type: 'L', rot: 0, x: 4, y: 8 };
  const twKid = B.applyGiggleTwist(bKid, true);
  assertEqual(twKid.locked, false, 'Kid Giggle Twist does not lock rotation');
  assertEqual(!!bKid.active.rotationLocked, false, 'Kid active piece remains unlocked');

  // 2. Mystery Ribbon swaps active falling piece mid-air into a different tricky shape
  const bSwap = B.createBoard({ difficulty: 'pro', seed: 9103 });
  bSwap.active = { type: 'I', rot: 0, x: 3, y: 8 };
  const sw = B.applyMysteryRibbon(bSwap, false);
  assertEqual(sw.swapped, true, 'Mystery Ribbon swaps active piece mid-air');
  assertEqual(sw.mode, 'active', 'Mystery Ribbon targets active falling piece on Family/Pro');
  assert(bSwap.active.type !== 'I', 'Swapped piece is guaranteed different from previous shape');
  assert(bSwap.mysteryRibbonSwapFx && bSwap.mysteryRibbonSwapFx.timer > 0, 'Swap triggers ribbon confetti FX');

  // Never overwrites Golden 1x1 Helper or Spark Bomb
  const bGold = B.createBoard({ difficulty: 'pro', seed: 9104 });
  bGold.active = { type: 'H1', rot: 0, x: 4, y: 8 };
  const swGold = B.applyMysteryRibbon(bGold, false);
  assertEqual(bGold.active.type, 'H1', 'Mystery Ribbon never overwrites active Golden 1x1 Helper');
  assertEqual(swGold.mode, 'next', 'Falls back cleanly to NEXT when active piece is special');

  // Kid variant wraps & swaps NEXT instead of active piece
  const bKidSw = B.createBoard({ difficulty: 'kid', seed: 9105 });
  bKidSw.active = { type: 'I', rot: 0, x: 3, y: 8 };
  const swKid = B.applyMysteryRibbon(bKidSw, true);
  assertEqual(bKidSw.active.type, 'I', 'Kid Mystery Ribbon leaves active falling piece intact');
  assertEqual(bKidSw.mysteryRibbonRemaining, 1, 'Kid Mystery Ribbon wraps 1 NEXT piece');
  assertEqual(swKid.mode, 'next', 'Kid Mystery Ribbon targets NEXT');

  // 3. Skill Lab Golden 1x1 queues 2 cubes (matching real matches)
  const lab = M.createMatch({
    seats: [
      { id: 'p1', name: 'Tester', petId: 'sparky', difficulty: 'family', skills: ['golden_drop', 'star_sweep'] },
      { id: 'p2', name: 'Pip', petId: 'bloop', difficulty: 'family', isBot: true, skills: ['star_sweep', 'dragon_blast'] },
    ],
    seed: 9106,
  });
  lab.status = 'playing';
  const labRes = M.devTriggerSkill(lab, 'p1', 'golden_drop', 'self');
  assertEqual(labRes.ok, true, 'Skill Lab Golden 1x1 triggers cleanly');
  assertEqual(labRes.effect.count, 2, 'Skill Lab Golden 1x1 reports 2 cubes');
  const me = M.getPlayer(lab, 'p1');
  assertEqual(me.board.nextQueue[0], 'H1', 'Skill Lab queues 1st Golden 1x1 cube');
  assertEqual(me.board.nextQueue[1], 'H1', 'Skill Lab queues 2nd Golden 1x1 cube');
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
