/* js/constants.js — Starlight Blocks v1 Constants, Pieces, Pets, Difficulties, Skills, Tricks & British English Copy */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksConstants = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const APP_VERSION = 'v3.4';
  const DEV_PASSCODE = '1234';
  const COLS = 10;
  const VISIBLE_ROWS = 20;
  const BUFFER_ROWS = 4;
  const TOTAL_ROWS = VISIBLE_ROWS + BUFFER_ROWS;

  const MIXED_MATCH_SECONDS = 180;
  const SUNSET_FEVER_SEC = 45;
  const KO_WINS_NEEDED = 2;
  const WARNING_DELAY_SEC = 2.0;
  const MAX_PENDING_GARBAGE = 4;
  const PIECES_PER_COIN = 2;
  const COUNTDOWN_TOTAL_SEC = 2.4;
  const VICTORY_INPUT_GUARD_MS = 1500;
  const LOCK_DELAY_SEC = 0.5;
  const MAX_LOCK_RESETS = 8;
  const LAND_SQUISH_SEC = 0.16;
  const CLEAR_FLASH_SEC = 0.22;
  const RESCUE_IMMUNITY_SEC = 2.0;
  const SUPPORTER_COOLDOWN_SEC = 1.5;
  const SKILL_COOLDOWN_SEC = 28.0;
  const TRICK_REFRESH_SEC = 0.65;
  const TRICK_ROTATE_SEC = 15.0;
  const BOARD_THUMP_SEC = 0.16;
  const DROP_STREAK_SEC = 0.22;
  const CALLOUT_SEC = 1.15;
  const EDGE_FLASH_SEC = 0.55;
  const RIVAL_HIT_SHAKE_SEC = 0.42;
  const SKILL_CUTIN_SEC = 0.78;
  const SKILL_CUTIN_FAST_SEC = 0.36;
  const CAST_FIRST_SEC = 0.24;
  const TETRIS_HITPAUSE_SEC = 0.12;
  const BOMB_FUSE_SEC = 0.78;
  const PARTY_EVENT_INTERVAL_SEC = 30.0;
  const PARTY_EVENT_DURATION_SEC = 12.0;

  // Classic 7-bag tetrominoes + Kid/Skill 1x1 Golden Helper Cube
  // Each shape stores 4 rotation states as [x, y] offsets in a small local bounding box.
  const PIECES = {
    I: {
      id: 'I',
      code: 1,
      fill: '#4fd2ff',
      highlight: '#b8f0ff',
      shade: '#1a8bc2',
      glow: 'rgba(79, 210, 255, 0.55)',
      rotations: [
        [[0, 1], [1, 1], [2, 1], [3, 1]],
        [[2, 0], [2, 1], [2, 2], [2, 3]],
        [[0, 2], [1, 2], [2, 2], [3, 2]],
        [[1, 0], [1, 1], [1, 2], [1, 3]],
      ],
    },
    O: {
      id: 'O',
      code: 2,
      fill: '#ffd94a',
      highlight: '#fff3a8',
      shade: '#d49412',
      glow: 'rgba(255, 217, 74, 0.55)',
      rotations: [
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]],
      ],
    },
    T: {
      id: 'T',
      code: 3,
      fill: '#c27dff',
      highlight: '#ead1ff',
      shade: '#7e3bc4',
      glow: 'rgba(194, 125, 255, 0.55)',
      rotations: [
        [[1, 0], [0, 1], [1, 1], [2, 1]],
        [[1, 0], [1, 1], [2, 1], [1, 2]],
        [[0, 1], [1, 1], [2, 1], [1, 2]],
        [[1, 0], [0, 1], [1, 1], [1, 2]],
      ],
    },
    S: {
      id: 'S',
      code: 4,
      fill: '#6ce077',
      highlight: '#c7f9ca',
      shade: '#2b9c3a',
      glow: 'rgba(108, 224, 119, 0.55)',
      rotations: [
        [[1, 0], [2, 0], [0, 1], [1, 1]],
        [[1, 0], [1, 1], [2, 1], [2, 2]],
        [[1, 1], [2, 1], [0, 2], [1, 2]],
        [[0, 0], [0, 1], [1, 1], [1, 2]],
      ],
    },
    Z: {
      id: 'Z',
      code: 5,
      fill: '#ff6f87',
      highlight: '#ffc4cf',
      shade: '#c92e4b',
      glow: 'rgba(255, 111, 135, 0.55)',
      rotations: [
        [[0, 0], [1, 0], [1, 1], [2, 1]],
        [[2, 0], [1, 1], [2, 1], [1, 2]],
        [[0, 1], [1, 1], [1, 2], [2, 2]],
        [[1, 0], [0, 1], [1, 1], [0, 2]],
      ],
    },
    J: {
      id: 'J',
      code: 6,
      fill: '#5c95ff',
      highlight: '#bfd7ff',
      shade: '#2454b8',
      glow: 'rgba(92, 149, 255, 0.55)',
      rotations: [
        [[0, 0], [0, 1], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [1, 2]],
        [[0, 1], [1, 1], [2, 1], [2, 2]],
        [[1, 0], [1, 1], [0, 2], [1, 2]],
      ],
    },
    L: {
      id: 'L',
      code: 7,
      fill: '#ff9d47',
      highlight: '#ffd5ad',
      shade: '#cc5e10',
      glow: 'rgba(255, 157, 71, 0.55)',
      rotations: [
        [[2, 0], [0, 1], [1, 1], [2, 1]],
        [[1, 0], [1, 1], [1, 2], [2, 2]],
        [[0, 1], [1, 1], [2, 1], [0, 2]],
        [[0, 0], [1, 0], [1, 1], [1, 2]],
      ],
    },
    H1: {
      id: 'H1',
      code: 8,
      fill: '#ffe45c',
      highlight: '#fffbe0',
      shade: '#e09a00',
      glow: 'rgba(255, 228, 92, 0.78)',
      isHelper: true,
      rotations: [
        [[1, 1]],
        [[1, 1]],
        [[1, 1]],
        [[1, 1]],
      ],
    },
    BOMB: {
      id: 'BOMB',
      code: 10,
      fill: '#ffd24a',
      highlight: '#fffbe0',
      shade: '#9c5618',
      glow: 'rgba(255, 210, 74, 0.85)',
      isBomb: true,
      rotations: [
        [[1, 1]],
        [[1, 1]],
        [[1, 1]],
        [[1, 1]],
      ],
    },
  };

  const GARBAGE_STYLE = {
    code: 9,
    fill: '#b8a392',
    highlight: '#dfd2c6',
    shade: '#7c6758',
  };

  const CODE_TO_STYLE = {
    1: PIECES.I,
    2: PIECES.O,
    3: PIECES.T,
    4: PIECES.S,
    5: PIECES.Z,
    6: PIECES.J,
    7: PIECES.L,
    8: PIECES.H1,
    9: GARBAGE_STYLE,
    10: PIECES.BOMB,
  };

  const BAG_TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  // SRS-inspired wall kicks + forgiving extra nudges
  const SRS_KICKS = {
    '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2], [1, 0]],
    '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2], [-1, 0]],
    '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2], [-1, 0]],
    '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2], [1, 0]],
    '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2], [-1, 0]],
    '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2], [1, 0]],
    '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2], [1, 0]],
    '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2], [-1, 0]],
  };

  const I_KICKS = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2], [-1, 0]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2], [1, 0]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1], [1, 0]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1], [-1, 0]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2], [1, 0]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2], [-1, 0]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1], [-1, 0]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1], [1, 0]],
  };

  const PETS = {
    sparky: {
      id: 'sparky',
      name: 'Sparky',
      title: 'Sky-Dragon',
      badge: '🐉',
      accent: '#ff9642',
      idleSrc: 'assets/pet_dragon.webp',
      atkSrc: 'assets/pet_dragon_atk.webp',
      cheers: ['Yay!', 'Super star!', 'Brilliant!', 'You got this!'],
      ultimate: {
        id: 'dragon_nova',
        name: 'Dragon Nova',
        icon: '🔥',
        bannerText: 'DRAGON NOVA!',
        colour: '#ff7b3b',
        desc: 'Melts your top 2 messy rows & blasts heavy Boss damage!',
      },
    },
    bloop: {
      id: 'bloop',
      name: 'Bloop',
      title: 'Crown Slime',
      badge: '🫧',
      accent: '#5ad4ff',
      idleSrc: 'assets/pet_slime_pup.webp',
      atkSrc: 'assets/pet_slime_pup_atk.webp',
      cheers: ['Bloop yay!', 'Splendid!', 'Wobbly win!', 'You got this!'],
      ultimate: {
        id: 'royal_surge',
        name: 'Royal Surge',
        icon: '👑',
        bannerText: 'ROYAL SURGE!',
        colour: '#4fd2ff',
        desc: 'Washes away 2 messy rows, shields your whole team & splashes the Boss!',
      },
    },
    mocha: {
      id: 'mocha',
      name: 'Mocha',
      title: 'Owlet',
      badge: '🦉',
      accent: '#c9884f',
      idleSrc: 'assets/pet_owl_chick.webp',
      atkSrc: 'assets/pet_owl_chick_atk.webp',
      cheers: ['Hoot hooray!', 'Super star!', 'Clever move!', 'Top notch!'],
      ultimate: {
        id: 'starlight_fix',
        name: 'Starlight Fix',
        icon: '✨',
        bannerText: 'STARLIGHT FIX!',
        colour: '#ffd94a',
        desc: 'Patches up to 3 trapped holes & queues 2 Golden 1×1 Helper cubes!',
      },
    },
    rexy: {
      id: 'rexy',
      name: 'Rexy',
      title: 'Baby Dino',
      badge: '🦖',
      accent: '#63d46d',
      idleSrc: 'assets/pet_dino.webp',
      atkSrc: 'assets/pet_dino_atk.webp',
      cheers: ['Rawr yay!', 'Stomp clear!', 'Super star!', 'You got this!'],
      ultimate: {
        id: 'dino_stomp',
        name: 'Dino Stomp',
        icon: '🦖',
        bannerText: 'DINO STOMP!',
        colour: '#63d46d',
        desc: 'Stomps the bottom 2 rows cleanly off & deals heavy Boss stomp damage!',
      },
    },
  };

  const PET_ULT_MAX = 100;
  const PET_ULT_PER_LINE = [0, 18, 34, 52, 75];

  const DIFFICULTIES = {
    kid: {
      id: 'kid',
      label: 'Kid',
      badge: '🌟',
      fallSec: 1.05,
      minFallSec: 0.78,
      rampPerMin: 0.06,
      hearts: 3,
      helperCadence: 5,
      halveIncoming: true,
      easyGapWidth: 2,
      counterCancel: true,
      summary: 'Gentle speed, 1×1 helper cubes, 3 Golden Hearts, relaxed bots.',
    },
    family: {
      id: 'family',
      label: 'Family',
      badge: '🏡',
      fallSec: 0.74,
      minFallSec: 0.46,
      rampPerMin: 0.055,
      hearts: 2,
      helperCadence: 0,
      halveIncoming: false,
      easyGapWidth: 1,
      counterCancel: true,
      summary: 'Cosy adult pace, classic shapes, 2 Golden Hearts, Counter bounce-back.',
    },
    pro: {
      id: 'pro',
      label: 'Pro',
      badge: '👑',
      fallSec: 0.46,
      minFallSec: 0.22,
      rampPerMin: 0.06,
      hearts: 1,
      helperCadence: 0,
      halveIncoming: false,
      easyGapWidth: 1,
      counterCancel: true,
      summary: 'Brisk pace, classic shapes, Counter & Cancel Rival Tennis.',
    },
  };

  const SKILLS = {
    star_sweep: {
      id: 'star_sweep',
      name: 'Star Sweep',
      shortName: 'Sweep',
      icon: '⭐',
      category: 'defence',
      cooldownSec: 35,
      chargeLines: 6,
      target: 'self',
      colour: '#ffca3a',
      fxAsset: 'vfx_star_comet',
      bannerText: 'STAR SWEEP!',
      desc: 'Sweeps a chunky shooting star across your bottom 2 rows, clearing them cleanly.',
    },
    bubble_shield: {
      id: 'bubble_shield',
      name: 'Bubble Shield',
      shortName: 'Shield',
      icon: '🫧',
      category: 'passive',
      passive: true,
      cooldownSec: 28,
      chargeLines: 4,
      target: 'self',
      colour: '#5cd6ff',
      fxAsset: 'fx_bubble_shield',
      bannerText: 'BLOCKED!',
      desc: 'Passive Auto-Block: Stays armed automatically and blocks the next incoming attack or trick, then re-arms once ready.',
    },
    golden_drop: {
      id: 'golden_drop',
      name: 'Golden 1×1',
      shortName: '1×1',
      icon: '🟨',
      category: 'defence',
      cooldownSec: 16,
      chargeLines: 4,
      target: 'self',
      colour: '#ffe04f',
      fxAsset: 'fx_golden_drop',
      bannerText: 'GOLDEN 1×1!',
      desc: 'Queues 2 golden 1×1 helper cubes next; clearing a line with a golden cube earns +2 bonus coins!',
    },
    rainbow_beam: {
      id: 'rainbow_beam',
      name: 'Rainbow Beam',
      shortName: 'Rainbow',
      icon: '🌈',
      category: 'defence',
      cooldownSec: 24,
      chargeLines: 5,
      target: 'self',
      colour: '#ff78c8',
      fxAsset: 'fx_rainbow_wand',
      bannerText: 'RAINBOW BEAM!',
      desc: 'Sweeps a horizontal rainbow laser across the top 2 rows of your stack, slicing off messy peaks and slime puddles.',
    },
    spark_bomb: {
      id: 'spark_bomb',
      name: 'Starlight Spark Bomb',
      shortName: 'Bomb',
      icon: '💣',
      category: 'defence',
      cooldownSec: 28,
      chargeLines: 5,
      target: 'self',
      colour: '#ffd24a',
      fxAsset: 'fx_spark_bomb',
      bannerText: 'SPARK BOMB!',
      desc: 'Drops as a glowing aimable bomb piece; on landing, blasts a full cross (entire row + 3 blocks down) with a starburst boom.',
    },
    magic_paintbrush: {
      id: 'magic_paintbrush',
      name: 'Magic Paintbrush',
      shortName: 'Brush',
      icon: '🖌️',
      category: 'defence',
      cooldownSec: 28,
      chargeLines: 5,
      target: 'self',
      colour: '#ff7ad9',
      fxAsset: 'fx_magic_paintbrush',
      bannerText: 'MAGIC BRUSH!',
      desc: 'Sweeps your bottom 4 rows, paints shut up to 3 trapped holes with rainbow blocks, and instantly bursts any completed rows in confetti.',
    },
    frost_lock: {
      id: 'frost_lock',
      name: 'Frost Lock',
      shortName: 'Frost',
      icon: '❄️',
      category: 'mischief',
      cooldownSec: 28,
      chargeLines: 5,
      target: 'rival',
      colour: '#74d7ff',
      fxAsset: 'vfx_frost_icicles',
      bannerText: 'FROST LOCK!',
      desc: 'Slams glossy icicles across a rival’s bottom 2 rows, freezing them solid until they drop 3 pieces (Kid: 1 piece).',
    },
    dragon_blast: {
      id: 'dragon_blast',
      name: 'Dragon Blast',
      shortName: 'Dragon',
      icon: '🔥',
      category: 'mischief',
      cooldownSec: 35,
      chargeLines: 6,
      target: 'rival',
      colour: '#ff8a47',
      fxAsset: 'fx_fire_dragon',
      bannerText: 'DRAGON BLAST!',
      desc: 'Fire Dragon breathes golden flame across a rival to push up +2 sizzling rows (Kid: +1 row).',
    },
    slime_splat: {
      id: 'slime_splat',
      name: 'Slime Splat',
      shortName: 'Slime',
      icon: '🫧',
      category: 'mischief',
      cooldownSec: 28,
      chargeLines: 5,
      target: 'rival',
      colour: '#4de6c8',
      fxAsset: 'fx_slime_splat',
      bannerText: 'SLIME SPLAT!',
      desc: 'Giant grinning turquoise slime splatters 4 bouncy jelly puddles (Kid: 2) onto a rival’s open surface, blocking placement for 2 piece drops (Kid: 1).',
    },
    thunder_zap: {
      id: 'thunder_zap',
      name: 'Thunder Zap',
      shortName: 'Thunder',
      icon: '⚡',
      category: 'mischief',
      cooldownSec: 32,
      chargeLines: 6,
      target: 'rival',
      colour: '#ffd94a',
      fxAsset: 'vfx_thunder_zap',
      bannerText: 'THUNDER ZAP!',
      desc: 'Storm cloud slams 2 chunky golden bolts into a rival’s lower stack, punching 2 jagged holes inside their rows (Kid: 1 hole).',
    },
  };

  function getSkillCooldownSec(skillId) {
    const sk = SKILLS[skillId];
    return (sk && sk.cooldownSec) ? sk.cooldownSec : SKILL_COOLDOWN_SEC;
  }

  const ARENAS = {
    windmill_meadow: {
      id: 'windmill_meadow',
      name: 'Windmill Meadow',
      icon: '🌻',
      src: 'assets/map_windmill_meadow.webp',
      particle: 'sparkles',
    },
    arctic_pairs: {
      id: 'arctic_pairs',
      name: 'Arctic Pairs',
      icon: '❄️',
      src: 'assets/arena_arctic_pairs_portrait.webp',
      particle: 'snow',
    },
    mushroom_forest: {
      id: 'mushroom_forest',
      name: 'Mushroom Forest',
      icon: '🍄',
      src: 'assets/arena_mushroom_forest_portrait.webp',
      particle: 'fireflies',
    },
  };

  const FX_ASSETS = {
    fx_fire_dragon: 'assets/fx_fire_dragon.webp',
    fx_spark_bomb: 'assets/fx_spark_bomb.webp',
    fx_magic_paintbrush: 'assets/fx_magic_paintbrush.webp',
    fx_frost_lock: 'assets/fx_frost_lock.webp',
    fx_thunder_zap: 'assets/fx_thunder_zap.webp',
    fx_rainbow_wand: 'assets/fx_rainbow_wand.webp',
    fx_bubble_shield: 'assets/fx_bubble_shield.webp',
    fx_golden_drop: 'assets/fx_golden_drop.webp',
    fx_slime_splat: 'assets/fx_slime_splat.webp',
    vfx_dragon_flame: 'assets/vfx_dragon_flame.webp',
    vfx_thunder_zap: 'assets/vfx_thunder_zap.webp',
    vfx_star_comet: 'assets/vfx_star_comet.webp',
    vfx_comic_burst: 'assets/vfx_comic_burst.webp',
    vfx_frost_icicles: 'assets/vfx_frost_icicles.webp',
    boss_slime_king_idle: 'assets/boss_slime_king_idle.webp',
    boss_slime_king_hit: 'assets/boss_slime_king_hit.webp',
    boss_slime_king_attack: 'assets/boss_slime_king_attack.webp',
    boss_frost_yeti_idle: 'assets/boss_frost_yeti_idle.webp',
    boss_frost_yeti_attack: 'assets/boss_frost_yeti_attack.webp',
    boss_truffle_toad_idle: 'assets/boss_truffle_toad_idle.webp',
    boss_truffle_toad_attack: 'assets/boss_truffle_toad_attack.webp',
  };

  const PARTY_EVENTS = {
    coin_rain: {
      id: 'coin_rain',
      icon: '🪙',
      title: 'Coin Rain!',
      desc: 'Double Match Coins for 12s!',
    },
    helper_shower: {
      id: 'helper_shower',
      icon: '🟨',
      title: 'Helper Cube Shower!',
      desc: 'Golden 1×1 cube for everyone!',
    },
    lucky_tricks: {
      id: 'lucky_tricks',
      icon: '🎁',
      title: 'Lucky Mystery Tricks!',
      desc: 'Tricks cost 2 coins less!',
    },
    bubble_blessing: {
      id: 'bubble_blessing',
      icon: '🫧',
      title: 'Bubble Blessing!',
      desc: 'Free 1-hit Bubble Shield for 12s!',
      durationSec: 12,
    },
    spark_bonanza: {
      id: 'spark_bonanza',
      icon: '💣',
      title: 'Spark Bonanza!',
      desc: 'Free aimable Spark Bomb next!',
      durationSec: 12,
    },
    rainbow_rush: {
      id: 'rainbow_rush',
      icon: '🌈',
      title: 'Rainbow Rush!',
      desc: '2× Match Coins & rainbow bursts for 15s!',
      durationSec: 15,
    },
  };

  const BOSS_CONFIG = {
    slime_king: {
      id: 'slime_king',
      arenaId: 'windmill_meadow',
      name: 'Slime King',
      badge: '👑',
      accent: '#4de6c8',
      idleSrc: 'assets/boss_slime_king_idle.webp',
      hitSrc: 'assets/boss_slime_king_hit.webp',
      attackSrc: 'assets/boss_slime_king_attack.webp',
      baseHp: 60,
      hpPerPlayer: 25,
      attackIntervalSec: 12.0,
      telegraphSec: 3.5,
      starlightMax: 100,
      starlightBurstSec: 6.0,
      phase2Bubble: '👑 Phase 2! My Crown!',
      moves: [
        { id: 'slime_drop', name: 'Slime Drop!', icon: '🟢', subtitle: 'Hurling bouncy slime & blocks!', throwColour: '#4de6c8' },
        { id: 'messy_wave', name: "King's Quake!", icon: '🌊', subtitle: 'Tossing a rumbling block wave!', throwColour: '#ff9d47' },
      ],
      phase2Move: { id: 'crown_bounce', name: 'Crown Bounce!', icon: '👑', subtitle: 'Royal slam & sticky blocks!', throwColour: '#ffd94a' },
    },
    frost_yeti: {
      id: 'frost_yeti',
      arenaId: 'arctic_pairs',
      name: 'Frost Yeti',
      badge: '❄️',
      accent: '#74d7ff',
      idleSrc: 'assets/boss_frost_yeti_idle.webp',
      hitSrc: 'assets/boss_frost_yeti_hit.webp',
      attackSrc: 'assets/boss_frost_yeti_attack.webp',
      baseHp: 64,
      hpPerPlayer: 25,
      attackIntervalSec: 12.0,
      telegraphSec: 3.5,
      starlightMax: 100,
      starlightBurstSec: 6.0,
      phase2Bubble: '❄️ Phase 2! Brrr-illiant!',
      moves: [
        { id: 'snowball_freeze', name: 'Snowball Freeze!', icon: '❄️', subtitle: 'Hurling icy freeze blocks!', throwColour: '#74d7ff' },
        { id: 'icicle_tumble', name: 'Icicle Tumble!', icon: '🎁', subtitle: 'Tossing frosty mystery blocks!', throwColour: '#a8e6ff' },
      ],
      phase2Move: { id: 'blizzard_roar', name: 'Blizzard Roar!', icon: '🌨️', subtitle: 'Blizzard blast & snowy blocks!', throwColour: '#5cc9ff' },
    },
    truffle_toad: {
      id: 'truffle_toad',
      arenaId: 'mushroom_forest',
      name: 'Truffle Toad',
      badge: '🍄',
      accent: '#ff7d6b',
      idleSrc: 'assets/boss_truffle_toad_idle.webp',
      hitSrc: 'assets/boss_truffle_toad_hit.webp',
      attackSrc: 'assets/boss_truffle_toad_attack.webp',
      baseHp: 62,
      hpPerPlayer: 25,
      attackIntervalSec: 12.0,
      telegraphSec: 3.5,
      starlightMax: 100,
      starlightBurstSec: 6.0,
      phase2Bubble: '🍄 Phase 2! Hop-hop!',
      moves: [
        { id: 'giggle_spores', name: 'Giggle Spores!', icon: '🌀', subtitle: 'Tossing dizzy giggle spores!', throwColour: '#ff7d6b' },
        { id: 'bouncy_caps', name: 'Bouncy Caps!', icon: '🍄', subtitle: 'Bouncing messy mushroom blocks!', throwColour: '#ff926b' },
      ],
      phase2Move: { id: 'mega_toad_hop', name: 'Mega Toad Hop!', icon: '💥', subtitle: 'Giant hop & slimy blocks!', throwColour: '#ff6b8b' },
    },
  };

  const BOSS_CAST_SHOWCASE_SEC = 1.15;
  const SOS_COOLDOWN_SEC = 15;
  const SOS_ACTIVE_SEC = 8.5;
  const RESCUE_SKILL_COOLDOWN_SEC = 18;
  const RESCUE_SKILL_SOS_COOLDOWN_SEC = 12;

  const BOSSES = BOSS_CONFIG;

  function getBossForArena(arenaId) {
    if (arenaId === 'arctic_pairs') return BOSS_CONFIG.frost_yeti;
    if (arenaId === 'mushroom_forest') return BOSS_CONFIG.truffle_toad;
    return BOSS_CONFIG.slime_king;
  }

  const TEAMS = {
    sun: { id: 'sun', name: 'Sun Team', badge: '☀️', colour: '#ffd94a' },
    moon: { id: 'moon', name: 'Moon Team', badge: '🌙', colour: '#8aa8ff' },
  };

  const DEFAULT_SKILLS = ['star_sweep', 'dragon_blast'];

  const TRICKS = {
    giggle_twist: {
      id: 'giggle_twist',
      name: 'Giggle Twist',
      shortName: 'Twist',
      bossName: 'Boss Spin',
      bossShortName: 'Spin Zap',
      icon: '🌀',
      cost: 3,
      target: 'rival',
      colour: '#ff8ad4',
      desc: 'Spins rival’s falling piece and locks its rotation (🔒) until dropped (Kid: spins Next piece).',
      bossDesc: 'Spins the Boss dizzy for bonus Boss damage!',
    },
    mystery_ribbon: {
      id: 'mystery_ribbon',
      name: 'Mystery Ribbon',
      shortName: 'Ribbon',
      bossName: 'Gift Pop',
      bossShortName: 'Gift Zap',
      icon: '🎀',
      cost: 4,
      target: 'rival',
      colour: '#ff7096',
      desc: 'Pops a gift bow on rival’s falling piece, swapping it mid-air into a surprise shape (Kid: wraps & swaps Next).',
      bossDesc: 'Tosses a cheeky gift box at the Boss for bonus Boss damage!',
    },
    magnet_fix: {
      id: 'magnet_fix',
      name: 'Magnet Fix',
      shortName: 'Magnet',
      bossName: 'Magnet Fix',
      bossShortName: 'Magnet',
      icon: '🧲',
      cost: 5,
      target: 'self',
      colour: '#56c2ff',
      desc: 'Smooths jagged gaps on your own board.',
      bossDesc: 'Smooths jagged gaps on your own board to help the team!',
    },
    row_scrambler: {
      id: 'row_scrambler',
      name: 'Row Scrambler',
      shortName: 'Wave',
      bossName: 'Wave Bash',
      bossShortName: 'Wave Zap',
      icon: '🌊',
      cost: 6,
      target: 'rival',
      colour: '#4dd6b8',
      desc: 'Slides rival’s bottom 2–3 rows in a wave (Kid: 1 row).',
      bossDesc: 'Splashes the Boss with a mighty wave for extra Boss damage!',
    },
    mirror_flip: {
      id: 'mirror_flip',
      name: 'Mirror Flip',
      shortName: 'Mirror',
      bossName: 'Mirror Blast',
      bossShortName: 'Mirror',
      icon: '🪞',
      cost: 10,
      target: 'rival',
      colour: '#b882ff',
      desc: 'Flips rival’s board for 5s (Kid: rainbow colour-swap).',
      bossDesc: 'Dazzles the Boss with a huge rainbow mirror blast!',
    },
  };

  // Balanced pools for the 2 Quick-Buy Trick Shop slots (never duplicates across slots)
  // Slot 0: quick low-cost trick (3-5 coins); Slot 1: higher-impact cheeky trick (5-10 coins)
  const TRICK_SLOT_POOLS = [
    ['giggle_twist', 'mystery_ribbon', 'magnet_fix'],
    ['row_scrambler', 'mirror_flip', 'magnet_fix'],
  ];

  const SUPPORTER_STICKERS = [
    { id: 'brilliant', icon: '🎉', text: 'Brilliant!' },
    { id: 'go_on', icon: '⭐', text: 'Go on!' },
    { id: 'watch_out', icon: '💨', text: 'Watch out!' },
    { id: 'got_this', icon: '💛', text: 'You got this!' },
  ];

  const PET_STICKERS = [
    { id: 'nice_try', icon: '👏', text: 'Nice try!' },
    { id: 'uh_oh', icon: '😮', text: 'Uh oh!' },
    { id: 'revenge', icon: '😤', text: 'Revenge!' },
    { id: 'woohoo', icon: '🎉', text: 'Woohoo!' },
  ];

  const TARGET_MODES = ['leader', 'revenge', 'almost_ko'];
  const TARGET_MODE_LABELS = {
    leader: 'Leader',
    revenge: 'Revenge',
    almost_ko: 'Almost KO',
  };

  const CHEER_BUBBLES = {
    clear1: ['Yay!', 'Nice!', 'Tidy!'],
    clear2: ['Super star!', 'Lovely!', 'Splendid!'],
    clear3: ['Brilliant!', 'Marvellous!', 'Star combo!'],
    clear4: ['STARLIGHT!', 'Super star!', 'Incredible!'],
    rescue: ['Fresh start!', 'Up you pop!', 'You got this!'],
    blocked: ['Bubble block!', 'Not today!', 'Safe & sound!'],
    counter: ['Bounced back!', 'Countered!', 'Right back!'],
    ko: ['KO!', 'Good game!'],
    cast: ['Catch this!', 'Incoming!', 'Sparkle spell!'],
    selfSkill: ['Magic tidy!', 'All sorted!', 'Handy!'],
  };

  // Lines cleared -> base attack rows sent (before combo bonus & Kid halving)
  const LINE_ATTACK_TABLE = [0, 0, 1, 2, 4];
  // Lines cleared -> Match Coins earned (before combo bonus)
  const LINE_COIN_TABLE = [0, 2, 3, 5, 8];

  const BOT_NAMES = ['Pip', 'Bramble', 'Clover', 'Toby', 'Willow', 'Biscuit'];

  const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  return {
    APP_VERSION,
    DEV_PASSCODE,
    COLS,
    VISIBLE_ROWS,
    BUFFER_ROWS,
    TOTAL_ROWS,
    MIXED_MATCH_SECONDS,
    SUNSET_FEVER_SEC,
    KO_WINS_NEEDED,
    WARNING_DELAY_SEC,
    MAX_PENDING_GARBAGE,
    PIECES_PER_COIN,
    COUNTDOWN_TOTAL_SEC,
    VICTORY_INPUT_GUARD_MS,
    LOCK_DELAY_SEC,
    MAX_LOCK_RESETS,
    LAND_SQUISH_SEC,
    CLEAR_FLASH_SEC,
    RESCUE_IMMUNITY_SEC,
    SUPPORTER_COOLDOWN_SEC,
    SKILL_COOLDOWN_SEC,
    TRICK_REFRESH_SEC,
    TRICK_ROTATE_SEC,
    BOARD_THUMP_SEC,
    DROP_STREAK_SEC,
    CALLOUT_SEC,
    EDGE_FLASH_SEC,
    RIVAL_HIT_SHAKE_SEC,
    SKILL_CUTIN_SEC,
    SKILL_CUTIN_FAST_SEC,
    CAST_FIRST_SEC,
    TETRIS_HITPAUSE_SEC,
    BOMB_FUSE_SEC,
    PARTY_EVENT_INTERVAL_SEC,
    PARTY_EVENT_DURATION_SEC,
    PIECES,
    GARBAGE_STYLE,
    CODE_TO_STYLE,
    BAG_TYPES,
    SRS_KICKS,
    I_KICKS,
    PETS,
    PET_ULT_MAX,
    PET_ULT_PER_LINE,
    DIFFICULTIES,
    SKILLS,
    getSkillCooldownSec,
    DEFAULT_SKILLS,
    ARENAS,
    FX_ASSETS,
    PARTY_EVENTS,
    BOSS_CONFIG,
    BOSSES,
    getBossForArena,
    BOSS_CAST_SHOWCASE_SEC,
    SOS_COOLDOWN_SEC,
    SOS_ACTIVE_SEC,
    RESCUE_SKILL_COOLDOWN_SEC,
    RESCUE_SKILL_SOS_COOLDOWN_SEC,
    TEAMS,
    TRICKS,
    TRICK_SLOT_POOLS,
    SUPPORTER_STICKERS,
    PET_STICKERS,
    TARGET_MODES,
    TARGET_MODE_LABELS,
    CHEER_BUBBLES,
    LINE_ATTACK_TABLE,
    LINE_COIN_TABLE,
    BOT_NAMES,
    ROOM_CODE_ALPHABET,
  };
});
