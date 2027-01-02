# Starlight Blocks (`v2.9 → v3.0`) — One-Shot Master Implementation Plan (All 3 Phases Uninterrupted)

> **For agentic workers (ONE-SHOT CONTINUOUS EXECUTION RULE):**
> The project owner explicitly requested **uninterrupted one-shot execution from Phase 1 (`v2.9`) straight through Phase 3 (`v3.0`) in a single session — DO NOT STOP or ask for confirmation between tasks or phases**.
> Verify and commit cleanly at the end of every task/phase (`node --check`, `node tests/verify_logic.js`, and `node tests/visual_e2e.js` at phase milestones), and proceed immediately to the next task until all 10 tasks (`v2.9 → v3.0`) pass, visual proof sheets are saved in `testing result/v3.0/`, and `HANDOFF.md` + `docs/live-game-brief.md` + Live Game Brief Google Doc (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`) are synced.
> **Art Quota Continuity Rule (Task 8):** Use the built-in `image-generator` subagent first to generate the 4 Boss `.webp` sprites (`boss_frost_yeti_idle.webp`, `boss_frost_yeti_attack.webp`, `boss_truffle_toad_idle.webp`, `boss_truffle_toad_attack.webp`, `512×512`, `< 80 KB`, crisp `#4c2b1a` storybook outlines, zero raw `.png`/`.jpg` leftovers). If built-in image quota runs out mid-run, render clean `#4c2b1a`-outlined procedural storybook canvas Boss art as an automatic fallback so `v3.0` still completes 100% playable and verified, and note any remaining art prompt for the user at the very end!

**Goal:** Execute the complete 3-phase Starlight Blocks upgrade (`v2.9 → v3.0`) in one continuous run:
- **Phase 1 (`v2.9`):** Fix all 7 engine/VFX/tooltip quirks + remove all 6 remaining `ctx.shadowBlur` calls; give Friendly Bots varied 10-Skill loadouts & smart tactical triggers; add crisp desktop keyboard auto-glide (DAS/ARR) & fix toast/Skill-Lab overlaps; add zero-download procedural Web Audio storybook BGM + Sunset Fever/Boss grooves + custom SFX for all 10 Skills & 5 Tricks; celebrate **ALL CLEAR!** & **BACK-TO-BACK!** and award playful **Match-End Family Awards** + sitting win tallies.
- **Phase 2 (`v2.10`):** Add Kid-vs-Pro adaptive Co-op Boss scaling + Slime King `<50% HP` Phase 2 **Crown Bounce** move; add **"Toss a Helper! (4🪙)"** Co-op teammate rescue; upgrade knocked-out Side-line Supporters with an interactive **5-tap Cheer Spark** meter; and add 3 new Party Events (**🫧 Bubble Blessing**, **💣 Spark Bonanza**, **🌈 Rainbow Rush**) playable in both Versus and Co-op Boss.
- **Phase 3 (`v3.0`):** Add 2 brand-new Arena Co-op Bosses (**❄️ Frost Yeti** in *Arctic Pairs* & **🍄 Truffle Toad** in *Mushroom Forest* — 1 signature Boss per Arena!), custom themed wooden board frame trims per Arena + unique Pet chirps, and **2v2 Family Team Versus ("Sun Team vs Moon Team")**!

**Architecture:** Stays 100% within the zero-build vanilla HTML5/CSS3/ES6 module setup (`window.StarlightBlocks*`), strictly preserving **zero carryover power between matches**, **Option A portrait phone layout (`390×844`)**, **desktop horizontal layout (`1280×720`)**, **60–120 FPS rendering rules** (offscreen frame caching, zero `shadowBlur`, zero per-frame layout reads), **zero ads/accounts/real money/free-text chat**, and **100% British English**.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Phase 1 (v2.9): Smart Bots, Keyboard Glide, Music/SFX & Family Awards"
        T1["board / match / renderer<br/>7 VFX & Logic Fixes + Zero shadowBlur"] --> T2["bot / main / net<br/>All-10-Skill Bot Loadouts + Tactical AI"]
        T2 --> T3["main / ui / audio<br/>135ms/46ms Keyboard Glide + Cosy BGM + 15 Custom SFX"]
        T3 --> T4["board / match / ui<br/>ALL CLEAR! + BACK-TO-BACK! + Match-End Family Awards"]
    end

    subgraph "Phase 2 (v2.10): Adaptive Boss Phase 2, Co-op Assist, Cheer Spark & New Events"
        T4 --> T5["match / constants<br/>Kid-vs-Pro Boss Scaling + Phase 2 Move + 3 New Party Events"]
        T5 --> T6["match / ui / net / bot<br/>Toss a Helper (4 coins) Co-op Rescue + 5-Tap Side-line Cheer Spark"]
    end

    subgraph "Phase 3 (v3.0): 3 Arena Bosses, Themed Board Trims & 2v2 Family Teams"
        T6 --> T7["constants / match / renderer + assets/*.webp<br/>Frost Yeti (Arctic) & Truffle Toad (Mushroom) Bosses + Arena Frame Trims + Pet Chirps"]
        T7 --> T8["match / bot / net / ui<br/>2v2 Sun Team vs Moon Team Versus + Team Combo Callouts + v3.0 Proof Sheet"]
    end
```

**Tech Stack:** Vanilla HTML5 Canvas, CSS3, ES6 JavaScript (`window.StarlightBlocks*`), Web Audio API, Node.js logic & headless Chrome E2E suites (`tests/verify_logic.js`, `tests/verify_v28.js`, `tests/visual_e2e.js`).

**Spec:** [Starlight Blocks — Game Review & Future Ideas (Google Doc)](https://docs.google.com/document/d/1ijQVQneJP3EjP7fUWzSCtpY1SN9At5uG-4d-f8HIg0Q/edit) · [Starlight Blocks — Action Plan (Google Doc)](https://docs.google.com/document/d/1pbHg1R_gJ4DzGhyxFni4WXecYEpG6iYfrqrK1diokX0/edit)

## Global Constraints
- Vanilla HTML/CSS/JS only (`window.StarlightBlocks*`), zero build step.
- **100% British English** across all copy (`colour`, `defence`, `centre`, `favourite`, `side-lines`, `practise`).
- **Zero carryover power between matches:** Match Coins, Skill gauges, Cheer meters, and Boss states reset every match; sitting win tallies and Family Awards are purely celebratory.
- **Phone 60–120 FPS rules (`AGENTS.md` §5):** Zero `ctx.shadowBlur` in per-frame loops (cache static Arena board frame trims offscreen!), zero per-frame `getBoundingClientRect`/`offsetWidth`, respect Quality Scaler (`Auto / High / Medium / Low`), keep `pointerdown` touch instant & buffered.
- **Developer Skill Lab future-proofing:** All new Party Events and Arena Bosses in `js/constants.js` must work seamlessly in Skill Lab / Lobby without regressing normal matches or Room Code multiplayer safety.
- Save final visual proof sheets in `testing result/v3.0/` and sync `HANDOFF.md` + `docs/live-game-brief.md` + Live Game Brief Google Doc (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`).

## Review Focus
1. **Zero `shadowBlur` & Offscreen Arena Trim Caching:** Static scan of `js/renderer.js` must find `0` positive `ctx.shadowBlur` assignments in per-frame paths, and custom Arena wooden frame ornaments must be stamped onto the cached offscreen board-frame canvas rather than redrawn cell-by-cell every frame. *(Pinned in Tasks 1 & 9)*
2. **Bot 10-Skill Safety & 2v2 Friendly-Fire Prevention:** Bots must equip varied pairs across all 10 `C.SKILLS` without stalling on `'BOMB'` or `'H1'` pieces, and in **2v2 Team Versus**, neither human Auto-Target nor Bot AI may ever target their own teammate! *(Pinned in Tasks 2 & 9)*
3. **Keyboard DAS Cancellation Safety:** Losing window focus (`blur`), opening Pause/Settings, or finishing a match while holding `ArrowLeft`/`ArrowRight`/`ArrowDown` must immediately clear held key timers so pieces never auto-drift on the next piece or rematch. *(Pinned in Task 3)*
4. **Co-op "Toss a Helper" & Side-line Cheer Spark Balance:** Tossing a Helper in Co-op Boss (`4` coins, `12s` per-sender cooldown) must never fire in `pureClassic` or target knocked-out seats, and Side-line Cheer Spark (`5` taps) must stay purely celebratory sparkles in Versus while granting a gentle `+2` coins or `1×1` Golden Helper in Co-op Boss. *(Pinned in Task 7)*
5. **Mobile Portrait (`390×844`) & Desktop (`1280×720`) Zero-Overlap Layout:** Adding Toss-a-Helper badges on Co-op mini-boards, 2v2 Sun/Moon team badges, Victory Family Award pills, and Arena Boss pickers must pass `visual_e2e.js` with `0` console errors and `0` overlapping/clipped controls. *(Pinned in Tasks 3, 7 & 10)*

---

## PHASE 1 (`v2.9`) — Smart 10-Skill Bots, Crisp Keyboard Glide, Cosy Music/SFX & Family Awards

### Task 1: Core Engine, VFX & Zero-`shadowBlur` Maintenance Pass

**Files:**
- Modify: [js/board.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/board.js), [js/match.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/match.js), [js/renderer.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/renderer.js), [js/main.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/main.js), [js/ui.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/ui.js)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- Save `wasGoldenHelper = board.active.type === 'H1'` before `board.active = null` in `js/board.js` so `goldenRippleFx` fires on lock; shift `board.paintGrid` alongside `grid` and `slimeGrid` in Row Scrambler; use `.blasted` numeric field from `detonateSparkBomb`.
- Guard `B.applyDragonBlastImpact` in `js/match.js` when `target.board.rescueImmunityTimer > 0`; route Slime King `slime_drop` through `B.applySlimeSplatImpact(p.board, p.difficulty === 'kid', corner)`; delete unreachable post-v2.8 active `bubble_shield` branches.
- Fix `countActiveParticles()` property names and Skill Lab `res.slimeWashed` toast in `js/main.js`; fix dynamic `${skill.cooldownSec}s cooldown` tooltip in `js/ui.js`; replace all 6 remaining `ctx.shadowBlur` usages in `js/renderer.js` with crisp layered translucent strokes.

- [ ] **Step 1: Add failing regression tests in `tests/verify_logic.js` and run to confirm FAIL**
- [ ] **Step 2: Implement all 7 fixes and remove all 6 `shadowBlur` calls**
- [ ] **Step 3: Run `node --check js/board.js js/match.js js/renderer.js js/main.js js/ui.js && node tests/verify_logic.js` and commit**

---

### Task 2: Smart All-10-Skills Bot Loadouts & Tactical Triggers

**Files:**
- Modify: [js/bot.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/bot.js), [js/main.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/main.js), [js/net.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/net.js)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- `Bot.pickBotSkills(difficulty, seatIndex, rng) -> [string, string]`: assigns varied, personality-matched 2-skill pairs across all 10 `C.SKILLS`, wired into Solo & Room fill bots (`js/main.js`, `js/net.js`).
- `Bot.stepBot`: uses `M.getTrickCost(match, trick.id)` for Lucky Mystery Tricks `-2` discounts, skips active casts on `passive: true` (`bubble_shield`), aims `'BOMB'` (`spark_bomb`) at densest/tallest columns, waits for trapped holes on `magic_paintbrush`, and checks column height `>= 5` on `rainbow_beam`.

- [ ] **Step 1: Add failing Bot 10-skill coverage, discount-buy, and `'BOMB'` aiming tests in `tests/verify_logic.js`**
- [ ] **Step 2: Implement `pickBotSkills` and smart bot triggers in `js/bot.js`, `js/main.js`, and `js/net.js`**
- [ ] **Step 3: Run `node --check js/bot.js js/main.js js/net.js && node tests/verify_logic.js` and commit**

---

### Task 3: Responsive Keyboard Auto-Glide (DAS/ARR), Toast/Lab Clearance & Procedural Cosy Music + 15 Custom SFX

**Files:**
- Modify: [js/main.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/main.js), [js/ui.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/ui.js), [js/devtools.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/devtools.js), [js/renderer.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/renderer.js), [js/audio.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/audio.js), [index.html](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/index.html), [css/style.css](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/css/style.css)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- Keyboard DAS/ARR (`135ms` delay, `46ms` repeat for Left/Right/Soft Drop, cleared on `keyup`/`blur`/`visibilitychange`/Pause) in `js/main.js`.
- Toast clearance clear of desktop `"NEXT"` heading, mobile Skill Lab banner docked over upper board clear of tabs, `"Bubble Shield (28s)"` compact label, dotted empty `HOLD` hint, and bright *Mirror Flip* midpoint shimmer in `js/renderer.js`.
- Expanded `StarlightBlocksAudio` (`js/audio.js`): `setMusicMuted`, `isMusicMuted`, `startBgm(mode, arenaId)`, `setFeverMode(flag)`, `stopBgm()` (zero-asset Web Audio storybook melody with Comfort Settings `"Music: On / Off"` toggle, Sunset Fever tempo lift & Boss bassline), `playCountdown(step)`, `playWarning()`, `playCoin()`, `playPetChirp(petId)`, `playSkillSfx(skillId)` (all 10 Skills), and `playTrickSfx(trickId)` (all 5 Tricks).

- [ ] **Step 1: Add failing audio API & keyboard/UI helper tests in `tests/verify_logic.js`**
- [ ] **Step 2: Implement keyboard DAS/ARR, UI/Mirror-Flip polish, Comfort Settings Music toggle, and procedural BGM + custom Skill/Trick/Pet SFX**
- [ ] **Step 3: Run `node --check js/audio.js js/main.js js/ui.js js/devtools.js js/renderer.js && node tests/verify_logic.js` and commit**

---

### Task 4: `ALL CLEAR!` & `BACK-TO-BACK!` Celebrations, Match-End Family Awards & Sitting Tally

**Files:**
- Modify: [js/board.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/board.js), [js/match.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/match.js), [js/ui.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/ui.js), [css/style.css](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/css/style.css)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- `isBoardEmpty(board)` All-Clear detection (`"ALL CLEAR!"` callout + rainbow confetti + `+6` coins / `+18` Boss dmg / `+2` Family-Pro bonus rows, `0` harsh extra rows on Kids) and Back-to-Back 4-line detection (`"BACK-TO-BACK!"` + `+2` coins / `+8` Boss dmg).
- `M.computeMatchAwards(match) -> Record<playerId, { icon: string, title: string }>` tracking per-match stats (reset every match) and displaying cheerful British English award ribbons (*✨ Starlight Sweeper, 🔥 Combo Wiz, 🛡️ Bubble Hero, 🎭 Cheeky Trickster, 👑 Boss Buster, 💖 Comeback Star, 🧱 Tidy Builder*) + ephemeral in-session `"Wins This Sitting"` pill in `showVictoryDialog`.

- [ ] **Step 1: Add failing All-Clear, Back-to-Back, and `computeMatchAwards` tests in `tests/verify_logic.js`**
- [ ] **Step 2: Implement All-Clear, Back-to-Back, match award badges, and sitting tally**
- [ ] **Step 3: Run `node tests/verify_logic.js` and commit Phase 1 (`v2.9`) checkpoint**

---

## PHASE 2 (`v2.10`) — Adaptive Boss Phase 2, Co-op "Toss a Helper!", Side-Line Cheer Spark & 3 New Party Events

### Task 5: Kid-vs-Pro Adaptive Boss Scaling, Boss Phase 2 Moves & 3 New Party Events (+ Co-op Boss Toggle)

**Files:**
- Modify: [js/constants.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/constants.js)
- Modify: [js/match.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/match.js)
- Modify: [js/ui.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/ui.js)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- **Adaptive Co-op Boss Scaling (`js/match.js`):** Computes team difficulty weight (`kid = 0.72`, `family = 1.0`, `pro = 1.28`) to scale `boss.maxHp`, `boss.attackIntervalSec` (`14.5s` all-Kid vs `12s` Family vs `10.2s` all-Pro), and `teamHeartsMax` (`+1` bonus Golden Heart if any Kid is on the team, up to `6`).
- **Boss Phase 2 (`boss.hp <= boss.maxHp * 0.5`):** Unlocks a lively Phase 2 signature move (`Crown Bounce!` for Slime King: coats 2–3 blocks in sticky slime + queues 1 gentle warning row unless countered, with `"👑 Phase 2! My Crown!"` callout and `15%` brisker attack cadence).
- **3 New `C.PARTY_EVENTS` (`js/constants.js` & `js/match.js`) + Co-op Boss Party Events Support:**
  1. `bubble_blessing` (**🫧 Bubble Blessing** — grants every active player a temporary 1-hit Bubble Shield for `12s`).
  2. `spark_bonanza` (**💣 Spark Bonanza** — queues 1 free aimable `Spark Bomb` as every active player's very next piece).
  3. `rainbow_rush` (**🌈 Rainbow Rush** — for `15s`, every line clear awards `2×` Match Coins + rainbow confetti burst).
  - Allow `partyEventsEnabled` in `coop_boss` mode as well as `versus` (still strictly disabled in `pureClassic` and `skill_lab`).

- [ ] **Step 1: Add failing tests for Kid-vs-Pro Boss scaling, `<50% HP` Phase 2 move unlock, and all 3 new Party Events in Versus & Co-op Boss in `tests/verify_logic.js`**
- [ ] **Step 2: Implement adaptive Boss scaling, Phase 2 moves, and the 3 new Party Events**
- [ ] **Step 3: Run `node --check js/constants.js js/match.js js/ui.js && node tests/verify_logic.js` and commit**

---

### Task 6: Co-op "Toss a Helper! (4🪙)" Teammate Rescue & Interactive 5-Tap Side-Line Cheer Spark

**Files:**
- Modify: [js/match.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/match.js)
- Modify: [js/bot.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/bot.js), [js/net.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/net.js), [js/ui.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/ui.js), [js/main.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/main.js), [css/style.css](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/css/style.css)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- **`M.tossTeammateHelper(match, senderId, targetId) -> { ok: boolean, reason?: string }`:**
  - Available in `coop_boss` (and `2v2` teammate mode in Task 8!): costs `4` Match Coins (`10s` cooldown per sender), queues a **Golden `1×1` Helper** onto `target`'s NEXT top + paints shut `1` trapped hole on `target.board` with a warm `"🎁 Helper from ${sender.name}!"` callout and flying golden heart arc! Friendly Co-op bots also toss a helper if a human teammate's stack climbs `>= 13` and the bot has `>= 6` coins.
  - Compact 1-tap `🎁 4🪙` rescue pill appears on a teammate's mini-board card when affordable (or tappable directly on teammate mini-board in Co-op Boss).
- **Interactive 5-Tap Side-Line Cheer Spark (`M.tapSidelineCheer(match, senderId, targetId)`):**
  - Upgrades knocked-out Side-line Supporters: lets them pick/cycle who they are cheering for and fills a `0 → 5` **Cheer Spark (`⚡ 3/5`)** meter. Reaching `5/5` triggers a joyful golden-heart Pet dance shower on the cheered player (purely cosmetic/fair in Versus; in **Co-op Boss**, also gifts `+2` Match Coins & a `1×1` Golden Helper to help the team beat the Boss!).

- [ ] **Step 1: Add failing `tossTeammateHelper` (coin check, cooldown, helper delivery, bot rescue) and 5-tap `tapSidelineCheer` (Versus cosmetic-only vs Co-op Boss `+2` coins + helper) tests in `tests/verify_logic.js`**
- [ ] **Step 2: Implement `tossTeammateHelper` and `tapSidelineCheer` across `match.js`, `bot.js`, `net.js`, `ui.js`, `main.js`, and `css/style.css`**
- [ ] **Step 3: Run `node tests/verify_logic.js` and commit Phase 2 (`v2.10`) checkpoint**

---

## PHASE 3 (`v3.0`) — Storybook Boss Trio (1 Boss per Arena!), Themed Board Trims & 2v2 Family Team Versus

### Task 7: Two New Arena Co-op Bosses (**Frost Yeti** & **Truffle Toad**) + Custom Arena Wooden Frame Trims

**Files:**
- Create (via `image-generator` → compressed `512×512` transparent `.webp` `< 80 KB`, delete raw `.png`/`.jpg`):
  - `assets/boss_frost_yeti_idle.webp`, `assets/boss_frost_yeti_attack.webp`
  - `assets/boss_truffle_toad_idle.webp`, `assets/boss_truffle_toad_attack.webp`
- Modify: [js/constants.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/constants.js)
- Modify: [js/match.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/match.js)
- Modify: [js/renderer.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/renderer.js)
- Modify: [js/ui.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/ui.js)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- **`C.BOSSES` roster in `js/constants.js` (auto-matched to selected Storybook Arena in Co-op Boss!):**
  1. `windmill_meadow` → **`slime_king` (👑 Slime King):** `Slime Drop!` (sticky slime) & `King's Quake!` (messy row) + Phase 2 `Crown Bounce!`.
  2. `arctic_pairs` → **`frost_yeti` (❄️ Frost Yeti):** `Snowball Freeze!` (freezes bottom row for 2 drops; Kid: 1 drop via `applyFrostLockImpact`) & `Icicle Tumble!` (wraps next piece in frosty Mystery Ribbon) + Phase 2 `Blizzard Roar!` (frost row + 1 snowy warning row).
  3. `mushroom_forest` → **`truffle_toad` (🍄 Truffle Toad):** `Giggle Spores!` (twirls falling piece with musical notes via `Giggle Twist`) & `Bouncy Caps!` (spring-bumps bottom 1–2 rows sideways via `Row Scrambler`) + Phase 2 `Mega Toad Hop!` (side-bump + 2 slimed mushroom blocks).
- **Sprite Generation & Graceful Fallback:** Generate crisp `512×512` transparent `.webp` (`< 80 KB`) Boss sprites matching `boss_slime_king_idle.webp`'s warm `#4c2b1a`-outlined storybook art style (using hit-tint/squash for hit frames); include a clean procedural storybook canvas renderer fallback in `js/renderer.js`/`js/ui.js` if an image hasn't loaded or if image quota ran out so Bosses always look charming and never break layout.
- **Offscreen-Cached Arena Wooden Frame Trims (`js/renderer.js`):** Stamp subtle storybook corner & rail accents onto the **cached static offscreen board frame** (`buildBoardFrameCache` keyed by `arenaId` — zero per-frame draw cost!): golden sunflowers & mini windmill gears (`windmill_meadow`), frosted ice corners & pine sprigs (`arctic_pairs`), and cosy spotted mushroom caps & glowing moss dots (`mushroom_forest`).

- [ ] **Step 1: Generate & compress the 4 Boss `.webp` sprites (`< 80 KB` each, clean transparent background, zero leftover `.png`/`.jpg`; or note fallback if quota exhausted)**
- [ ] **Step 2: Add failing tests in `tests/verify_logic.js` asserting all 3 Arenas spawn their matching `C.BOSSES` Boss in `coop_boss`, execute Phase 1 & Phase 2 signature moves cleanly, and verify any new `.webp` assets are `< 80 KB` with zero stray `.png`/`.jpg` in `assets/`**
- [ ] **Step 3: Implement `C.BOSSES` moves in `js/constants.js` & `js/match.js`, Boss portrait/attack display in `js/ui.js`, and offscreen-cached Arena board frame trims in `js/renderer.js`**
- [ ] **Step 4: Run `node --check js/constants.js js/match.js js/renderer.js js/ui.js && node tests/verify_logic.js` and commit**

---

### Task 8: 2v2 Family Team Versus ("Sun Team vs Moon Team") & Team Combo Celebrations

**Files:**
- Modify: [js/constants.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/constants.js), [js/match.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/match.js), [js/bot.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/bot.js), [js/net.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/net.js)
- Modify: [index.html](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/index.html), [js/ui.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/ui.js), [js/main.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/js/main.js), [css/style.css](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/css/style.css)
- Test: [tests/verify_logic.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/verify_logic.js)

**Interfaces:**
- **Lobby Mode Option (`versus_teams` / `2v2 Teams` pill alongside `Versus` & `Co-op Boss`):**
  - Assigns 4 seats (`Solo + 3 Bots` or 4-player Room; auto-fills empty seats with friendly Bots if `<4`) into **`☀️ Sun Team`** (Seats 1 & 2, warm gold badge) vs **`🌙 Moon Team`** (Seats 3 & 4, lavender-blue badge), with 1-tap Sun/Moon team swap pill in Lobby!
  - **Strict Zero Friendly Fire:** `pickTarget` in `js/match.js` and `js/bot.js` strictly filters out teammates (`target.teamId !== sender.teamId`). Tapping your partner's mini-board lets you **"🎁 Toss a Helper (4🪙)"** (reusing Task 6's helper rescue!) instead of attacking them!
  - **Team Combo Burst (`"☀️ TEAM COMBO!"` / `"🌙 TEAM COMBO!"`):** When both partners clear lines within `3.5s` of each other, triggers a joyful duo banner + `+2` bonus Match Coins for both partners + `+1` bonus warning row to the rival team leader!
  - **Team Victory Resolution:** Match ends when one team has both players knocked out OR on the 3:00 timer (combining team Star Points → fewest team Hearts lost → total team lines), crowning **`☀️ Sun Team Wins!`** or **`🌙 Moon Team Wins!`** with all 4 Family Awards shown!

- [ ] **Step 1: Add failing `2v2` Team Versus tests in `tests/verify_logic.js` (zero teammate targeting by auto-leader or bots, partner Toss-a-Helper works, 3.5s Team Combo bonus fires, and Team Victory ranking resolves accurately)**
- [ ] **Step 2: Implement `2v2 Teams` mode across `constants.js`, `match.js`, `bot.js`, `net.js`, `index.html`, `ui.js`, `main.js`, and `css/style.css`**
- [ ] **Step 3: Run `node --check js/constants.js js/match.js js/bot.js js/net.js js/ui.js js/main.js && node tests/verify_logic.js` and commit**

---

### Task 9: Final `v3.0` Full 4-Layout Visual E2E Verification, FPS Check & Live Docs Sync

**Files:**
- Modify: [tests/visual_e2e.js](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/tests/visual_e2e.js)
- Modify: [HANDOFF.md](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/HANDOFF.md)
- Modify: [docs/live-game-brief.md](file:///h:/My%20Drive/Game%20Development/Starlight%20Blocks/docs/live-game-brief.md)

- [ ] **Step 1: Update Lobby version badge to `v3.0` and extend `tests/visual_e2e.js` to verify zero scroll on Lobby (`390×844` & `1280×720`), 2v2 Team Versus badges, Frost Yeti & Truffle Toad Co-op Boss views, Toss-a-Helper mini-board pill, Arena wooden trims, and Victory Family Awards with `0` console errors and `0` overlaps/clipping**
- [ ] **Step 2: Run full logic, Skill Lab, and 4-layout visual E2E suites and export visual proof sheet to `testing result/v3.0/`**
  Run: `node tests/verify_logic.js && node tests/verify_v26_dev.js && node tests/visual_e2e.js`
  Expected: `100%` logic & E2E tests PASS, visual proof screenshots saved inside `testing result/v3.0/`.
- [ ] **Step 3: Update `HANDOFF.md` (`v3.0`), update `docs/live-game-brief.md`, sync Live Game Brief Google Doc (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`) via `gdocs mutate import-md "docs/live-game-brief.md" --update 1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4 --auto-fit-tables`, and commit cleanly**
