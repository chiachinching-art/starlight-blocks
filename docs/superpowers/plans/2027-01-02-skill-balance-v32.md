# Starlight Blocks v3.2 Skill Balance & Slime Puddle Rework Plan

**Goal:** Rebalance Golden 1×1, Rainbow Beam, Slime Splat, and Thunder Zap per `docs/superpowers/specs/2027-01-02-skill-balance-v32-design.md` so all 10 skills feel distinct, fair, and rewarding.

**Architecture:** Pure vanilla JS modules (`constants.js` -> `board.js` -> `match.js` / `bot.js` -> `renderer.js`), verified by `tests/verify_logic.js`, `tests/verify_v30.js`, and `tests/visual_e2e.js`.

**Spec:** `docs/superpowers/specs/2027-01-02-skill-balance-v32-design.md`

## Tasks
- [ ] **Task 1: Constants & Descriptions (`js/constants.js`)** — Update `APP_VERSION` to `v3.2`, cooldowns (`golden_drop: 16`, `rainbow_beam: 24`, `slime_splat: 28`, `thunder_zap: 32`), and British English descriptions.
- [ ] **Task 2: Board Mechanics (`js/board.js`, `js/match.js`, `js/bot.js`)** —
  - `canPlace`: block cells where `board.slimeGrid[cy][cx] > 0`.
  - `applySlimeSplatImpact`: place 4 (Kid: 2; Boss: 2 / Kid: 1) reachable surface empty-space puddles (`slimeGrid[y][x] = drops`, `2` / Kid `1`), never in top 4 visible rows or overlapping `board.active`.
  - `lockActivePiece`: decrement all `slimeGrid` puddles by 1 and pop at 0 with splash FX; remove old slimed-row hollowing; add `+2` bonus Match Coins (`goldenBonusCoins`) when `wasGoldenHelper && linesCleared > 0`.
  - `applyGoldenDrop(board, count)`: queue `count` (default `1`, skill cast `2`) `H1` pieces.
  - `applyRainbowBeam(board)`: sweep top 2 occupied rows horizontally, vaporising blocks + popping slime puddles.
  - `applyThunderZapImpact(board, isKid)`: punch 2 jagged holes (Kid: 1).
- [ ] **Task 3: Renderer VFX (`js/renderer.js`)** — Draw bouncy turquoise slime puddle bumpers with drop-countdown badges on empty `slimeGrid` cells; render horizontal rainbow top-shave laser across `fx.rows` for `rainbowBeamFx` (zero `shadowBlur`).
- [ ] **Task 4: Tests, Visual Verification & Docs (`tests/verify_logic.js`, `HANDOFF.md`, `docs/live-game-brief.md`)** — Update & add tests for all 4 reworked skills, run `node --check`, `verify_logic.js`, `verify_v30.js`, `visual_e2e.js`, and sync `HANDOFF.md` + Live Google Doc.
