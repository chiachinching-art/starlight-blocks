# Starlight Blocks v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Starlight Blocks v1 — a cheerful, 100% British English, zero-backend 2–4 player PvP Tetris web game with 2.5D Windmill Meadow diorama visuals, 4 cheering Starlight Meadows starter Pets, Option A two-thumb portrait controls (`390×844`) + horizontal desktop view (`1280×720`), fair Kid/Family/Pro rules, 2 pre-match Skills, and a 1-tap Match Coin Trick Shop.

**Architecture:** Standalone vanilla HTML/CSS/JS web app inside `Starlight Blocks/` (zero build step, zero npm dependencies). Pure simulation modules (`constants.js`, `board.js`, `match.js`, `bot.js`, `net.js`) run identically in browser and Node tests; `renderer.js` draws the 2.5D wooden diorama, glossy bevelled blocks, exact-shape landing shadow, perched Pets, and curved flying spell arcs on HTML5 Canvas; `ui.js` and `main.js` drive the responsive Option A portrait / desktop layouts, comfort settings, keyboard/touch input, and PeerJS Room Code flow.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Pure Simulation (Browser + Node)"
        C[js/constants.js] --> B[js/board.js]
        C --> M[js/match.js]
        B --> M
        B --> BOT[js/bot.js]
        M --> BOT
        C --> NET[js/net.js]
    end
    subgraph "Presentation & IO (Browser)"
        A[js/audio.js] --> MAIN[js/main.js]
        M --> R[js/renderer.js]
        M --> UI[js/ui.js]
        NET --> MAIN
        BOT --> MAIN
        R --> MAIN
        UI --> MAIN
    end
    subgraph "Verification"
        B --> T1[tests/verify_logic.js]
        M --> T1
        BOT --> T1
        NET --> T1
        MAIN --> T2[tests/visual_e2e.js]
    end
```

**Tech Stack:** Vanilla HTML5, CSS3, ES2020 JavaScript (`window.StarlightBlocks*` + CommonJS exports for Node), HTML5 Canvas 2D, Web Audio API, lazy-loaded PeerJS (`1.5.4`) for zero-backend Room Code WebRTC, Node + headless Chrome CDP for automated verification and screenshot capture.

**Spec:** [2027-01-01-starlight-blocks-v1-design.md](file:///h:/My%20Drive/ragnamath/Starlight%20Blocks/docs/superpowers/specs/2027-01-01-starlight-blocks-v1-design.md)

## Global Constraints

- Zero ads, zero accounts, zero real money, zero backend server, zero carryover combat power between matches (Match Coins and Skill gauges always reset to `0` each match/round).
- 100% British English copy across all screens, buttons, alerts, and Pet cheer bubbles (`colour`, `defence`, `centre`, `side-lines`, `favourite`, `practise` — never US spellings).
- Standard 10-column × 20-visible-row (+ 4 buffer rows) Tetris board inside a warm wooden frame over `assets/map_windmill_meadow.webp`, with chunky glossy bevelled blocks outlined in `#4c2b1a`.
- Portrait phone-first Option A layout (`390×844`) with zero overlap/clipping, minimum `12px` clear breathing gap between the Lower Action Strip and Bottom Curved Thumb Arc, plus persisted **Flip Left/Right** and **Compact / Wide** spacing settings.
- Responsive horizontal desktop layout (`1280×720`) with full keyboard controls.
- Auto-adapting survival rules: All-Pro rooms run Best-of-3 Classic Knockout with Pro Counter & Cancel (using attack rows generated); Mixed rooms run Heart Rescue (`Kid = 3`, `Family = 2`, `Pro = 1` Hearts; rescue & KO both award standing rivals `+1 ⭐`; ends on last standing OR `3:00` timer with tie-break `Star Points → fewest Hearts lost → lines cleared`).
- `"Pure Classic (No Tricks)"` cleanly hides Trick Shop, Match Coins, and Skill buttons and blocks all power activations.
- All verification screenshots export to `Starlight Blocks/testing result/`, and `HANDOFF.md` + `docs/live-game-brief.md` + the **Starlight Blocks — Live Game Brief** Google Doc (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`) stay synced on milestones.

## Review Focus

1. **Rapid double-tap on an affordable Trick Shop button or Skill button** — must never double-spend coins, go negative, or fire twice in one beat; second tap while refreshing or broke must be a safe no-op (tested in Task 3).
2. **HOLD spam & wall-kick near board edges/floor (including `1×1` helper cube and `I` piece)** — HOLD must lock until the next piece settles, and rotating `I`/other pieces flush against walls or stack must never place cells out of bounds or overwrite locked blocks (tested in Task 2).
3. **Simultaneous top-out or knockouts on the same tick / `3:00` timer tie with unequal starting Hearts** — Mixed mode must never stall with 0 standing players or mis-rank a quiet `3:00` tie in Kid's favour over equal Hearts lost with more lines cleared (tested in Task 3).
4. **Mirror Flip active when moving left/right or rendering landing shadow** — horizontal movement must stay intuitive to the visually flipped board and exact-shape landing shadow must stay locked 1:1 to the active piece footprint (tested in Task 2 & Task 6/7).
5. **Flip Left/Right + Compact/Wide toggled on `390×844` in both 1v1 and 4-player modes, and Pure Classic toggle hiding action strip** — zero element clipping outside `0..390 × 0..844`, zero button overlap, and breathing gap preserved in all combinations (tested in Task 7).

---

### Task 1: Project Scaffold, Starter Assets, Constants & Audio

**Files:**
- Create: `Starlight Blocks/.gitignore`
- Create: `Starlight Blocks/assets/` (9 WebP sprites copied from `Starlight Meadows/assets/`)
- Create: `Starlight Blocks/js/constants.js`
- Create: `Starlight Blocks/js/audio.js`
- Test: `Starlight Blocks/tests/verify_logic.js`

**Interfaces:**
- Consumes: `Starlight Meadows/assets/{map_windmill_meadow,pet_dragon,pet_dragon_atk,pet_slime_pup,pet_slime_pup_atk,pet_owl_chick,pet_owl_chick_atk,pet_dino,pet_dino_atk}.webp`
- Produces:
  - `StarlightBlocksConstants`: `{ COLS, VISIBLE_ROWS, BUFFER_ROWS, TOTAL_ROWS, PIECES, SRS_KICKS, I_KICKS, PETS, DIFFICULTIES, SKILLS, TRICKS, TRICK_SLOT_POOLS, SUPPORTER_STICKERS, CHEER_BUBBLES, LINE_ATTACK_TABLE, LINE_COIN_TABLE, MIXED_MATCH_SECONDS, KO_WINS_NEEDED, WARNING_DELAY_SEC, LOCK_DELAY_SEC, MAX_LOCK_RESETS }`
  - `StarlightBlocksAudio`: `{ setMuted(bool), isMuted(), playMove(), playRotate(), playLock(), playClear(lines), playAttack(), playTrick(), playSkill(), playRescue(), playKO(), playVictory(), playButton() }`

- [ ] **Step 1: Initialize git repo, `.gitignore`, and copy the 9 starter WebP assets**

Initialize git in `Starlight Blocks/` (`git init`), add `.gitignore` ignoring `testing result/` and `.tmp/`, and copy the 9 verified WebP files from `Starlight Meadows/assets/` into `Starlight Blocks/assets/`.

- [ ] **Step 2: Write failing Task 1 tests in `tests/verify_logic.js`**

Write a lightweight zero-dependency assertion runner in `Starlight Blocks/tests/verify_logic.js` with tests:
- `test_assets_present`: all 9 WebP files exist in `assets/` and are non-empty.
- `test_constants_spec_values`: `COLS === 10`, `VISIBLE_ROWS === 20`, `BUFFER_ROWS === 4`, 4 pets (`sparky`, `bloop`, `mocha`, `rexy`), 3 difficulties (`kid`/`family`/`pro` with Hearts `3/2/1` and exact fall speeds `1.05/0.68/0.40`), 6 skills (3 `defence`, 3 `mischief`), 5 tricks (`giggle_twist:3`, `mystery_ribbon:4`, `magnet_fix:5`, `row_scrambler:6`, `mirror_flip:10`), `MIXED_MATCH_SECONDS === 180`, `KO_WINS_NEEDED === 2`.
- `test_british_english_copy`: scans every string in `StarlightBlocksConstants` and asserts zero American spellings (`/\b(color|defense|center|favorite|practice|sidelines)\b/i`).
- `test_audio_safe_noop`: calling every `StarlightBlocksAudio` method in Node (no `AudioContext`) does not throw and `setMuted(true)` / `isMuted()` toggles cleanly.

- [ ] **Step 3: Run test to verify it fails**

Run: `node "Starlight Blocks/tests/verify_logic.js"`
Expected: FAIL (`Cannot find module '../js/constants.js'`).

- [ ] **Step 4: Implement `js/constants.js` and `js/audio.js`**

Implement UMD-style (`window.StarlightBlocksConstants` + `module.exports`) `js/constants.js` with exact spec piece matrices, SRS kicks, rich storybook block palette with `#4c2b1a` border accents, 4 Pets, 3 Difficulties, 6 Skills, 5 Tricks (normal + Kid copy), Supporter stickers, and British cheer bubbles.
Implement `js/audio.js` with lazy Web Audio `AudioContext` creation on first user interaction, gentle wooden/chime/swoosh tones, mute state persistence, and safe Node no-op fallback.

- [ ] **Step 5: Run tests & syntax check to verify pass**

Run: `node --check "Starlight Blocks/js/constants.js"; node --check "Starlight Blocks/js/audio.js"; node "Starlight Blocks/tests/verify_logic.js"`
Expected: PASS (all Task 1 tests green, 0 failures).

- [ ] **Step 6: Commit Task 1**

Commit `.gitignore`, `assets/`, `js/constants.js`, `js/audio.js`, `tests/verify_logic.js` in `Starlight Blocks/`.

---

### Task 2: Pure 10×20 Board Engine (`js/board.js`)

**Files:**
- Create: `Starlight Blocks/js/board.js`
- Modify: `Starlight Blocks/tests/verify_logic.js`

**Interfaces:**
- Consumes: `StarlightBlocksConstants`
- Produces: `StarlightBlocksBoard`:
  - `createBoard({ difficulty, rng, pureClassic }) -> BoardState`
  - `spawnNextPiece(board) -> { spawned, toppedOut }`
  - `getActiveCells(piece) -> Array<{ x, y }>`
  - `computeGhostPiece(board) -> { cells, dropDistance }`
  - `movePiece(board, dx, dy) -> boolean`
  - `rotatePiece(board, dir) -> boolean` (`dir: 1 | -1`)
  - `holdPiece(board) -> boolean`
  - `hardDrop(board) -> LockResult`
  - `stepBoard(board, dt, softDropHeld) -> StepEvents`
  - `queueGarbage(board, rows, opts) -> { queued, blockedByShield }`
  - `applyStarSweep(board) -> { clearedRows }`
  - `applyGoldenDrop(board) -> boolean`
  - `applyMagnetFix(board) -> { movedCells }`
  - `applyRowScrambler(board, isKid) -> { rowsScrambled }`
  - `applyGiggleTwist(board, isKid) -> { twisted }`
  - `applyRescueClear(board) -> { clearedRows }`
  - `getStackHeight(board) -> number`
  - `getDangerLevel(board) -> 'green' | 'amber' | 'red'`
  - `getSilhouette(board) -> Uint8Array` (compact 10×20 occupancy/colour code array for mini-boards & network sync)

- [ ] **Step 1: Write failing Task 2 tests in `tests/verify_logic.js`**

Add tests pinning spec rules and Review Focus #2 & #4:
- `test_ghost_exact_grid_alignment`: for each piece type (`I, O, T, S, Z, J, L, H1`) and rotations `0..3` over uneven terrain, `computeGhostPiece(board)` cells have identical relative shape, sit strictly inside `0..9`, never overlap occupied cells, and shifting 1 row further down collides.
- `test_hold_once_per_drop_and_wall_kicks`: `holdPiece` swaps once, returns `false` on immediate second call before lock, and unlocks after `hardDrop`; rotating `I` piece flush against left (`x=0`) and right (`x=9`) walls kicks safely inside bounds without overwriting locked blocks.
- `test_kid_helper_cube_and_halved_garbage`: Kid board spawns `H1` (`1×1`) on every 5th piece (or height `>= 10`), and `queueGarbage(kidBoard, 4)` halves to `2` rows with a 2-cell easy gap while `queueGarbage(kidBoard, 1)` queues `0`.
- `test_pro_counter_and_cancel`: Pro board with `2` pending warning rows clearing 1 non-combo line cancels `0`; clearing 2 lines (1 attack row) cancels `1` pending row leaving `1`; clearing 4 lines (4 attack rows) cancels remaining `1` and outputs `3` surplus counter attack rows with `countered: true`.
- `test_board_power_effects`: verifies `applyStarSweep` removes bottom 2 rows, `applyGoldenDrop` places `H1` at `nextQueue[0]`, `applyMagnetFix` reduces enclosed holes in bottom 6 rows, `applyRowScrambler` slides 2–3 rows (normal) vs 1 row (Kid), `applyGiggleTwist` rotates falling piece (normal) vs `nextQueue[0]` rotation hint (Kid), and `applyRescueClear` clears up to 10 bottom rows and sets `rescueImmunityTimer = 2.0`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node "Starlight Blocks/tests/verify_logic.js"`
Expected: FAIL (`Cannot find module '../js/board.js'`).

- [ ] **Step 3: Implement `js/board.js`**

Implement all pure board mechanics cleanly using `TOTAL_ROWS = BUFFER_ROWS + VISIBLE_ROWS` (`24` rows, visible indices `4..23`), deterministic seedable PRNG support, SRS wall kicks, lock delay (`0.50s`, max 8 resets), land-squish (`0.16s`), clear-flash (`0.22s`), pending garbage queue with `1.2s` countdown before rising on next lock, Bubble Shield flag support, Mirror Flip visual flag support (keeping left/right control mapping consistent), and compact 200-byte silhouette extraction.

- [ ] **Step 4: Run tests & syntax check to verify pass**

Run: `node --check "Starlight Blocks/js/board.js"; node "Starlight Blocks/tests/verify_logic.js"`
Expected: PASS (all Task 1 + Task 2 tests green).

- [ ] **Step 5: Commit Task 2**

Commit `js/board.js` and `tests/verify_logic.js` in `Starlight Blocks/`.

---

### Task 3: Multi-Player Match Orchestrator, Powers & Friendly Bot AI (`js/match.js`, `js/bot.js`)

**Files:**
- Create: `Starlight Blocks/js/match.js`
- Create: `Starlight Blocks/js/bot.js`
- Modify: `Starlight Blocks/tests/verify_logic.js`

**Interfaces:**
- Consumes: `StarlightBlocksConstants`, `StarlightBlocksBoard`
- Produces:
  - `StarlightBlocksMatch`:
    - `createMatch({ seats, pureClassic, seed }) -> MatchState`
    - `startMatchOrRound(match) -> void` (resets Match Coins = `0`, Skill charge = `0`, boards fresh)
    - `stepMatch(match, dt) -> MatchEvents`
    - `applyPlayerAction(match, playerId, action) -> ActionResult` (`left`, `right`, `soft`, `rotCW`, `rotCCW`, `hard`, `hold`)
    - `useSkill(match, playerId, slotIdx) -> { ok, reason, effect }`
    - `buyTrick(match, playerId, slotIdx) -> { ok, reason, trickId, targetId }`
    - `sendSupporterSticker(match, playerId, stickerId) -> { ok, sticker }`
    - `resolveTargetId(match, attackerId) -> string | null`
    - `getStandings(match) -> Array<StandingRow>`
    - `resetForRematch(match) -> void`
  - `StarlightBlocksBot`:
    - `createBotController(playerId, difficulty) -> BotState`
    - `stepBot(bot, match, dt) -> void`

- [ ] **Step 1: Write failing Task 3 tests in `tests/verify_logic.js`**

Add tests pinning spec rules and Review Focus #1 & #3:
- `test_all_pro_knockout_bo3`: 2 Pro seats auto-select `mode === 'knockout_bo3'`, `hearts === 0`, topping out immediately marks `ko === true`, winner earns `crowns === 1`, round 2 resets Match Coins & Skill charges to `0`, and 2 crowns finishes the match.
- `test_mixed_heart_rescue_and_fair_tiebreak`: Kid (`3` Hearts) + Family (`2` Hearts) + Pro (`1` Heart) auto-select `mode === 'heart_rescue'`, `timerRemaining === 180`; rescue clears bottom half and gives standing rivals `+1` Star Point; final KO to Side-line Supporter also gives standing rivals `+1` Star Point and allows Supporter sticker with `1.5s` cooldown; when timer hits `0` with all players at `0` Star Points and `0` Hearts lost, Pro with `25` lines beats Kid with `8` lines (fewest Hearts lost → most lines cleared); simultaneous last-player top-out finishes cleanly with a valid winner.
- `test_auto_leader_targeting`: in 4-player match, `resolveTargetId` targets the non-self standing player with highest Star Points (or Crowns), tie-broken by lowest stack height, and never targets knocked-out players.
- `test_trick_shop_coin_reset_and_kid_variants`: Match Coins start at `0` and reset to `0` on `resetForRematch`; rapid double-tap on `buyTrick` while refreshing or with insufficient coins never double-spends or goes negative; Bubble Shield blocks next attack/trick and pops; `Giggle Twist`, `Mystery Ribbon`, `Row Scrambler`, and `Mirror Flip` apply exact Kid variants when target is Kid (rainbow wave instead of mirror flip, 1-row scramble, 1-piece gift box with width clue, NEXT-piece twist); `buyTrick` spawns a `spellArc` event without pausing gameplay.
- `test_pure_classic_hides_and_blocks_powers`: with `pureClassic: true`, `buyTrick` and `useSkill` return `{ ok: false, reason: 'pure_classic' }` and coins stay `0`.
- `test_bots_play_cleanly_3_difficulties`: simulates a 4-player match (`1` Kid + `1` Family + `2` Pro bots) for `60s` of game ticks with zero exceptions and verified piece placements & line clears.

- [ ] **Step 2: Run test to verify it fails**

Run: `node "Starlight Blocks/tests/verify_logic.js"`
Expected: FAIL (`Cannot find module '../js/match.js'`).

- [ ] **Step 3: Implement `js/match.js` and `js/bot.js`**

Implement `js/match.js` with full mode auto-detection, Auto-Leader targeting, Coins, 3-slot balanced Trick Shop rotation (`0.8s` refresh lock preventing double-spend), all 6 Skills, all 5 Tricks + Kid variants, Bubble Shield interception, Pet cheer bubble triggers, flying spell arc queue (`spellArcs` with caster/target/style/progress), Side-line Supporter stickers, and clean `resetForRematch`.
Implement `js/bot.js` with placement lookahead evaluator (scoring cleared lines, aggregate height, holes, bumpiness), difficulty-scaled move/drop cadence + intentional occasional imperfect placement for Kid bots, and automated Skill/Trick Shop usage when ready/affordable.

- [ ] **Step 4: Run tests & syntax check to verify pass**

Run: `node --check "Starlight Blocks/js/match.js"; node --check "Starlight Blocks/js/bot.js"; node "Starlight Blocks/tests/verify_logic.js"`
Expected: PASS (all Task 1–3 tests green).

- [ ] **Step 5: Commit Task 3**

Commit `js/match.js`, `js/bot.js`, and `tests/verify_logic.js` in `Starlight Blocks/`.

---

### Task 4: Zero-Backend 4-Character Room Code Multiplayer (`js/net.js`)

**Files:**
- Create: `Starlight Blocks/js/net.js`
- Modify: `Starlight Blocks/tests/verify_logic.js`

**Interfaces:**
- Consumes: `StarlightBlocksConstants`
- Produces: `StarlightBlocksNet`:
  - `generateRoomCode(rng) -> string` (4 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`)
  - `normalizeRoomCode(input) -> { ok, code, error }`
  - `buildJoinLink(code, baseHref) -> string`
  - `parseRoomCodeFromSearch(searchStr) -> string | null`
  - `createMockHub() -> MockHub` (in-memory test transport mirroring PeerJS API)
  - `createRoomHost({ profile, pureClassic, transport, onState, onEvent, onError }) -> RoomController`
  - `joinRoomGuest({ code, profile, transport, onState, onEvent, onError }) -> RoomController`
  - `RoomController`: `{ code, role, isHost, setProfile(p), setPureClassic(bool), addBot(diff, pet), removeBot(id), startMatch(), sendSnapshot(snap), sendActionEvent(ev), sendSticker(id), returnToLobby(), triggerRematch(), leave() }`

- [ ] **Step 1: Write failing Task 4 tests in `tests/verify_logic.js`**

Add tests using `createMockHub()`:
- `test_room_code_validation`: accepts `K7M9` and `?room=k7m9`, rejects `I0O1` (excluded chars) and 3-char codes.
- `test_room_4p_lifecycle_and_rematch`: Host creates room, 3 Guests join (4/4), 5th Guest receives `room_full`; Host starts match, Guests relay snapshot & attack/trick events cleanly; match finishes → room stays open (`phase === 'summary'`) → Host calls `triggerRematch()` and all 4 peers transition cleanly back to active fresh match without re-entering code.
- `test_guest_disconnect_bot_takeover_and_late_join`: While `phase === 'match'`, a 5th player attempting to join receives `"Match in progress — join once this round finishes!"`; if Guest 2 disconnects mid-match, Host marks seat 2 as `isBotTakeover: true` (`isBot: true`) and broadcasts updated room state so match continues without stalling; if Host leaves, Guests receive calm `host_ended` event.

- [ ] **Step 2: Run test to verify it fails**

Run: `node "Starlight Blocks/tests/verify_logic.js"`
Expected: FAIL (`Cannot find module '../js/net.js'`).

- [ ] **Step 3: Implement `js/net.js`**

Implement `js/net.js` following `Starlight Meadows/js/coop.js`'s proven PeerJS lazy-loader (`PEER_PREFIX = 'starlight-blocks-'`, dual CDN URLs, public STUN ICE servers), strict packet allowlist & sanitization, cyclical `lobby ↔ match ↔ summary` state machine, Host Bot seat management, mid-match late-join guard, and Guest disconnect → Friendly Bot takeover.

- [ ] **Step 4: Run tests & syntax check to verify pass**

Run: `node --check "Starlight Blocks/js/net.js"; node "Starlight Blocks/tests/verify_logic.js"`
Expected: PASS (all Task 1–4 tests green).

- [ ] **Step 5: Commit Task 4**

Commit `js/net.js` and `tests/verify_logic.js` in `Starlight Blocks/`.

---

### Task 5: 2.5D Storybook Diorama Canvas Renderer (`js/renderer.js`)

**Files:**
- Create: `Starlight Blocks/js/renderer.js`

**Interfaces:**
- Consumes: `StarlightBlocksConstants`, `StarlightBlocksBoard`, `assets/*.webp`
- Produces: `StarlightBlocksRenderer`:
  - `loadAssets() -> Promise<AssetMap>`
  - `renderMainBoard(canvas, playerState, assets, timeSec) -> void` (wooden frame, grid, incoming garbage warning pips, glossy `#4c2b1a`-outlined blocks, exact-shape glowing landing shadow, land-squish, clear-flash & star sparkles, Bubble Shield rim, Slime Splat corner patch, Mirror Flip transform + sparkling frame / Kid rainbow colour-swap wave, Rescue sweep)
  - `renderNextQueue(canvas, playerState, timeSec) -> void` (3 vertical NEXT pieces + Frost Lock ice overlay + Mystery Ribbon gift boxes with Kid width-dot clues)
  - `renderHoldPiece(canvas, pieceType) -> void` (crisp mini piece inside HOLD button/box)
  - `renderPetStage(canvas, playerState, assets, timeSec) -> void` (perched Sparky/Bloop/Mocha/Rexy idle + `_atk` poses, hop bounce, white-flag `"KO!"`, cheer bubble)
  - `renderRivalBoard(canvas, playerState, timeSec) -> void` (live stack silhouette with piece colours, green/amber/red danger glow, rescue/KO overlays)
  - `renderSpellArcs(canvas, spellArcs, anchorsMap, timeSec) -> void` (curved glowing spell projectiles with star trails & impact bursts flying between Pet & rival mini-boards)

- [ ] **Step 1: Implement `js/renderer.js`**

Build high-DPI (`devicePixelRatio`-aware) Canvas 2D rendering functions matching every visual requirement:
- Warm bevelled honey-oak wooden frame (`#b87338` / `#8a4f22` / `#4c2b1a` outline + corner wooden pegs) with high-contrast dark-cream grid interior so blocks and the exact-shape glowing landing shadow read effortlessly.
- Chunky glossy bevelled blocks (`#4c2b1a` crisp stroke, bright upper-left highlight arc, bottom bevel shadow, golden sparkle star for `1×1` helper cube).
- Exact-shape landing shadow rendered at the exact column/row coordinates returned by `computeGhostPiece(board)` (respecting Mirror Flip horizontally when active).
- Animated Pet bob/hop/attack pose, speech bubble clamped safely inside bounds, and full-screen transparent overlay canvas for visible curved flying spell arcs.

- [ ] **Step 2: Run syntax check**

Run: `node --check "Starlight Blocks/js/renderer.js"`
Expected: Exit code `0`.

- [ ] **Step 3: Commit Task 5**

Commit `js/renderer.js` in `Starlight Blocks/`.

---

### Task 6: Option A Portrait & Desktop UI, Comfort Controls & Bootstrap (`index.html`, `css/style.css`, `js/ui.js`, `js/main.js`)

**Files:**
- Create: `Starlight Blocks/index.html`
- Create: `Starlight Blocks/css/style.css`
- Create: `Starlight Blocks/js/ui.js`
- Create: `Starlight Blocks/js/main.js`

**Interfaces:**
- Consumes: `StarlightBlocksConstants`, `StarlightBlocksAudio`, `StarlightBlocksBoard`, `StarlightBlocksMatch`, `StarlightBlocksBot`, `StarlightBlocksNet`, `StarlightBlocksRenderer`
- Produces:
  - Complete interactive browser app at `Starlight Blocks/index.html`
  - Persisted comfort settings (`localStorage['starlight_blocks_prefs_v1']`): `{ name, petId, difficulty, skills, flipControls, thumbSpacing: 'compact' | 'wide', muted }`
  - `window.__SB_TEST__` test/inspection API: `{ getState(), startDemoMatch(opts), setComfort(opts), triggerSpellArc(opts), triggerRescue(), togglePureClassic(bool), simulateRoomFlow() }` (clean hooks for deterministic visual & E2E checks without altering real gameplay).

- [ ] **Step 1: Create `index.html` and `css/style.css`**

Implement:
- Sunlit Windmill Meadow storybook shell (`assets/map_windmill_meadow.webp` backdrop with soft warm sky/cream framing).
- **Lobby View (`#lobbyView`):** Compact mobile-friendly scrollable card (`390×844` clean fit) with Player Name, 4 Starter Pet cards (with real Pet sprites), Difficulty pills (`Kid` / `Family` / `Pro`), 2-Skill Picker (6 skills grouped `Defence` & `Mischief`, highlighting selected 2), Mode Tabs (`Solo vs Bots` with 1–3 Bot seat pickers vs `Room Code` Create/Join with 4-char code & shareable link + optional Bot fill), `"Pure Classic (No Tricks)"` toggle, Comfort Settings `⚙️` button, and prominent `"Start Match!"` button.
- **Match Arena (`#matchView`):**
  - **Portrait Phone-First Option A (`max-width: 899px`, tuned specifically for `390×844`, `100dvh`, `overflow: hidden`):**
    - Top slim utility bar + Rival Band (`~20%` total height): 1 larger rival card in 1v1, 2–3 compact rival mini-board cards in 3–4p (each showing live mini-board canvas, Pet badge, Golden Hearts/Crowns, Star Points, green/amber/red danger border, `🎯` Auto-Leader badge).
    - Middle Diorama Stage: Centred 10×20 wooden board canvas + right column with vertical NEXT (3 pieces) canvas and cheering Pet canvas.
    - Lower Action Strip (`#actionStrip`): 3-slot glowing Quick-Buy Trick Shop buttons + Match Coin pouch pill (`🪙 0`) + 2 rechargeable Skill buttons (hidden cleanly when `pureClassic` is ON).
    - Explicit **14px clear breathing gap** (`margin-top: 14px`) separating `#actionStrip` from `#thumbArc`.
    - Bottom Curved Two-Thumb Arc (`#thumbArc`):
      - `.thumb-move-cluster` (left by default): wide `◀` and `▶` buttons side-by-side with `▼` Soft Drop tucked slightly below.
      - `.thumb-action-cluster` (right by default): extra-big `↻` Rotate at bottom-right primary rest, `⚡` Hard Drop along upper-left thumb curve, and `HOLD` (with live mini-piece canvas) neatly above Rotate.
      - `.controls-flipped`: mirrors left & right thumb clusters cleanly (left-handed mode, mirroring Hard Drop's inner curve too).
      - `.spacing-compact` vs `.spacing-wide`: adjusts gap and horizontal padding cleanly within `390px` with zero overflow or button overlap.
  - **Horizontal Desktop / Tablet (`min-width: 900px`, tuned for `1280×720`, zero vertical scroll):**
    - 3-column storybook arena: Left column (HOLD box, Match Coin pouch + 3-slot Trick Shop with `[1][2][3]` hints, 2 Skill buttons with `[Q][E]` hints, keyboard legend), Centre column (large 10×20 wooden board + NEXT (3) + cheering Pet), Right column (1–3 spacious rival boards). Touch thumb arc hidden on desktop.
- **Overlays:** Side-line Supporter cheer bar (4 British stickers), Comfort Settings popover (`⚙️` — pauses Solo, non-pausing floating panel in live Room Code multiplayer), Round Banner (All-Pro Bo3), and Victory Summary modal (Rematch / Back to Lobby).

- [ ] **Step 2: Create `js/ui.js` and `js/main.js`**

Wire Lobby interactions, Pet/Difficulty/2-Skill/Bot/Room Code controls, Comfort Settings persistence (`Flip Left/Right`, `Compact / Wide`, `Sound`), touch pointer events with DAS auto-repeat (`165ms` delay / `52ms` repeat, `preventDefault` against double-tap zoom), full desktop keyboard bindings, `requestAnimationFrame` loop (`dt` clamped to `<= 0.05s`), canvas anchor measurement for curved flying spell arcs, PeerJS Room Code host/guest integration, and `window.__SB_TEST__`.

- [ ] **Step 3: Run JS syntax checks on all browser modules**

Run: `node --check "Starlight Blocks/js/ui.js"; node --check "Starlight Blocks/js/main.js"`
Expected: Exit code `0`.

- [ ] **Step 4: Commit Task 6**

Commit `index.html`, `css/style.css`, `js/ui.js`, `js/main.js` in `Starlight Blocks/`.

---

### Task 7: Headless Chrome E2E Verification, 4 Screenshots & Progress Sync

**Files:**
- Create: `Starlight Blocks/tests/visual_e2e.js`
- Create: `Starlight Blocks/testing result/{01_lobby_390x844,02_4p_portrait_midmatch_390x844,03_1v1_portrait_midmatch_390x844,04_4p_desktop_1280x720}.png`
- Modify: `Starlight Blocks/HANDOFF.md`
- Modify: `Starlight Blocks/docs/live-game-brief.md`

**Interfaces:**
- Consumes: `index.html`, `window.__SB_TEST__`, local Chrome/Edge binary via CDP
- Produces: Pass/fail E2E layout + behaviour report, 4 verified review PNGs in `Starlight Blocks/testing result/`, updated `HANDOFF.md` + synced **Starlight Blocks — Live Game Brief** Google Doc (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`).

- [ ] **Step 1: Write `tests/visual_e2e.js`**

Zero-dependency Node HTTP static server + headless Chrome/Edge CDP script verifying:
1. **Mobile Portrait (`390×844`) Lobby:** 0 console errors, 0 broken images, all 4 Pet sprites loaded, Difficulty & 2-Skill picker visible cleanly → capture `01_lobby_390x844.png`.
2. **4-Player Mobile Portrait (`390×844`) Mid-Match:** Start 4-player Mixed match (Kid + Family + Pro bots), verify bounding rects of Rival Band, Main Board, NEXT, Pet, Action Strip (3-slot Trick Shop + Coins + 2 Skills), and Thumb Arc (`◀`, `▶`, `▼`, `↻`, `⚡`, `HOLD`) have **0 clipping outside `390×844`**, **0 bounding-box overlaps**, and **`>= 12px` breathing gap** between `#actionStrip` and `#thumbArc`; verify **Flip Left/Right** reverses move/action cluster X positions cleanly with 0 overlap; verify **Compact / Wide** toggles spacing cleanly with 0 clipping; fire a 1-tap Trick Shop item mid-match and confirm coins deduct, spell arc flies visibly without pausing/pop-up, and capture `02_4p_portrait_midmatch_390x844.png`.
3. **1v1 Mobile Portrait (`390×844`) Mid-Match:** Start 1v1 match, verify 1 larger rival card + clean Option A controls + exact-shape landing shadow alignment, capture `03_1v1_portrait_midmatch_390x844.png`.
4. **Pure Classic Toggle & Rematch Reset:** Verify `"Pure Classic (No Tricks)"` hides `#actionStrip` cleanly (`display: none` / 0 height) and Rematch resets Match Coins to `0`.
5. **Room Code UI Flow:** Verify creating a 4-char Room Code renders a valid 4-char code (no `I/O/0/1`) and shareable `?room=` link with 0 console errors.
6. **Desktop 4-Player (`1280×720`) Mid-Match:** Verify 3-column layout fits with 0 vertical overflow, 0 overlap, keyboard controls work, and capture `04_4p_desktop_1280x720.png`.

- [ ] **Step 2: Run full logic + headless Chrome E2E verification**

Run: `node "Starlight Blocks/tests/verify_logic.js"; node "Starlight Blocks/tests/visual_e2e.js"`
Expected: 100% PASS, 0 console errors, 0 layout/clipping issues, all 4 PNGs written to `Starlight Blocks/testing result/`.

- [ ] **Step 3: Visually inspect all 4 exported screenshots**

Inspect `01_lobby_390x844.png`, `02_4p_portrait_midmatch_390x844.png`, `03_1v1_portrait_midmatch_390x844.png`, and `04_4p_desktop_1280x720.png` via `read_file`. Fix any visual polish, spacing, contrast, or alignment issues and re-run Step 2 until every screenshot looks crisp and storybook-ready.

- [ ] **Step 4: Sync `HANDOFF.md`, `docs/live-game-brief.md`, and Google Doc**

Update `Starlight Blocks/HANDOFF.md` and `Starlight Blocks/docs/live-game-brief.md` with v1 pass counts and milestone log, run:
`gdocs mutate import-md "Starlight Blocks/docs/live-game-brief.md" --update 1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4 --auto-fit-tables`
Commit final verification tests and handoff updates in `Starlight Blocks/`.
