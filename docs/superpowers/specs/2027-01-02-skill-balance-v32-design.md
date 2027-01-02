# Starlight Blocks v3.2 — Skill Balance & Slime Puddle Rework Design

## Intent & Why
Players reported two clear balance issues across the 10-skill roster:
1. **Slime Splat** felt unfairly overpowered and frustrating because clearing a row with a slimed block deleted the rest of the row while leaving the slimed block(s) stuck floating in mid-air with zero line-clear credit.
2. **Golden 1×1** and **Rainbow Beam** felt unattractive compared to Magic Paintbrush, Spark Bomb, and Star Sweep.

This focused v3.2 balance pass reworks **Slime Splat**, **Golden 1×1**, **Rainbow Beam**, and **Thunder Zap** so all 10 skills feel distinct, fair, and exciting to pick.

## Goals
- Replace Slime Splat's floating-block trap with **temporary jelly puddles on empty spaces** that block placement for **2 piece drops** (Kid: **1 piece drop**) and then pop cleanly away.
- Make **Golden 1×1** the fastest, snappiest utility/economy skill (**16s**, queues **2** Golden 1×1 cubes, **+2 bonus Match Coins** when a Golden cube clears a line).
- Turn **Rainbow Beam** into a genuine skyline-flattening & ceiling-saving defence skill (**24s**, horizontal rainbow laser sweeping the **top 2 occupied rows** of the player's stack + popping slime puddles there).
- Lightly tune **Thunder Zap** (**32s**, **2 jagged holes** instead of 3; Kid stays **1 hole**) so it stays impactful without feeling brutal.
- Keep Co-op Boss slime attacks (`Slime Drop!`, `Mega Toad Hop!`) using the same fair 2-drop jelly puddles.

## Non-Goals & Anti-Goals
- Do not change the 6 well-balanced skills (`star_sweep`, `bubble_shield`, `spark_bomb`, `magic_paintbrush`, `frost_lock`, `dragon_blast`).
- Never allow slime puddles to spawn in the top 4 visible spawn rows (no unfair instant top-out) or overlap the currently falling piece.
- Never allow slime puddles to remain permanently stuck on the board; every puddle must expire cleanly after its drop countdown.
- Maintain 100% British English copy, zero `shadowBlur` in per-frame rendering, and 60–120 FPS mobile smoothness.

## Approaches Considered
- **Slime Splat:** Considered (1) keeping 2-clear slimed blocks without hollowing rows (felt too weak/meaningless), (2) dropping permanent jelly blocks from above, (3) sticky controls only, and **(4) Chosen:** **Slime Puddles on Empty Spaces** — splatters 4 bouncy jelly puddles (Kid: 2) onto reachable empty spaces along the active building surface that block pieces from entering for 2 piece drops (Kid: 1), then pop cleanly.
- **Golden 1×1:** Considered (1) Drill Cube phasing through blocks, (2) 3 cubes at 24s, and **(3) Chosen:** **Golden Twin Cubes** — 16s recharge, queues 2 Golden 1×1 cubes, +2 bonus Match Coins when a Golden cube clears a line.
- **Rainbow Beam:** Considered (1) buffing vertical column zap to 5 blocks, (2) 2-column gravity beam, and **(3) Chosen:** **Rainbow Top-Shave** — 24s recharge, horizontal rainbow laser across the top 2 occupied rows of the stack (+ clears any slime puddles in those rows).

## Exact Skill Specifications (v3.2)
| Skill | Cooldown | Exact Behaviour |
| :--- | :---: | :--- |
| **Slime Splat** (`slime_splat`) | `28s` | Places **4** slime puddles (Kid: **2**) in reachable empty cells along the rival's active building surface (`slimeGrid[y][x] = drops`, where `drops = 2`, Kid: `1`; never in top 4 visible rows, never overlapping active piece). `canPlace` treats `slimeGrid[y][x] > 0` as blocked. Each piece lock decrements all `slimeGrid` cells by `1`; cells reaching `0` pop with a jelly splash. Co-op Boss slime moves place `2` puddles (Kid: `1`) for `2` drops (Kid: `1`). |
| **Golden 1×1** (`golden_drop`) | `16s` | Queues **2** `H1` Golden 1×1 cubes at the front of `nextQueue` (skill cast calls `applyGoldenDrop(board, 2)`; single-helper sources like Party Event / Toss-a-Helper / Cheer Spark continue queuing `1`). When an `H1` piece locks and clears `>= 1` line, award `+2` bonus Match Coins (`goldenBonusCoins: 2`) with a `+2🪙 GOLDEN!` callout. |
| **Rainbow Beam** (`rainbow_beam`) | `24s` | Finds the highest occupied visible row (`topY`) on the player's board and sweeps a horizontal rainbow laser across `topY` and `topY + 1` (up to 2 rows, clamped to `TOTAL_ROWS - 1`), vaporising all blocks and clearing any `paintGrid` / `slimeGrid` cells in those rows, with rainbow confetti & horizontal laser VFX. |
| **Thunder Zap** (`thunder_zap`) | `32s` | Punches **2** jagged holes in the rival's lower stack (Kid: **1** hole). |

## Constraints
- Pure vanilla HTML/CSS/JS, zero build step, zero `shadowBlur` in `renderer.js`.
- 100% British English copy across `js/constants.js`, `docs/live-game-brief.md`, and `HANDOFF.md`.
- Preserve all locked v1–v3.1 family-friendly rules and pass `node --check`, `node tests/verify_logic.js`, `node tests/verify_v30.js`, and `node tests/visual_e2e.js`.
