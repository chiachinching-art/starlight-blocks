---
description: Game development rules and mandatory session handoff workflow for Starlight Blocks
---

# Starlight Blocks — Game Development Rules

These rules apply to **every session** working in this project folder.

## 0. Communication Style (User Preference)
- **Plain, layman-friendly language:** The project owner is not a coder. When reporting findings, issues, design options, or progress in chat, explain everything in terms of **what players actually see, feel, and experience in the game**. Skip deep coding jargon, raw filenames (`.js`, `.css`, `.webp`), function/variable names, and internal technical terms unless explicitly asked.
- **100% British English copy in-game:** Always use British English spelling (`colour`, `defence`, `centre`, `favourite`, `side-lines`, `practise`) across every screen, button, tooltip, and Pet cheer bubble.
- **Test Results & Visual Proofs Folder (`testing result/`):** Whenever presenting verification results, visual proof sheets, or comparison screenshots to the user, always save the final result files inside `testing result/` (`Starlight Blocks/testing result/`) so the owner can open and review them directly in Google Drive.

## 1. Mandatory Session Continuity (`HANDOFF.md` & Live Google Doc)
- **At session start:** Read `HANDOFF.md` first for current status, latest version, test counts, and next steps.
- **Before every commit / milestone:** Update `HANDOFF.md` with:
  1. The **top summary header** (current version, test/visual pass counts, Live Google Doc link).
  2. Concise notes on what changed and any remaining known issues / next steps.
- **Keep `HANDOFF.md` lean (< ~200 lines):** Summarize older milestones so session-start context stays fast.
- **Sync live Google Doc for Gemini Notebook:** Whenever `HANDOFF.md` is updated for a new version or milestone, also refresh the plain-English **Starlight Blocks — Live Game Brief** Google Doc (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`) via `gdocs mutate import-md "docs/live-game-brief.md" --update 1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4 --auto-fit-tables` so the owner's Gemini Notebook stays automatically up to date.

## 2. Architecture & Asset Hygiene
- **Vanilla stack only:** Pure HTML, CSS, and JS (`window.StarlightBlocks*` modules), **zero build step**, fast load on phones and desktops.
- **Storybook WebP sprites:** Reuse compressed transparent `.webp` Pet sprites (`pet_dragon`, `pet_slime_pup`, `pet_owl_chick`, `pet_dino` + `_atk` poses) and `map_windmill_meadow.webp` from Starlight Meadows; convert any newly generated art to compressed `.webp` (`512×512`, `< 80 KB` per sprite) and remove raw `.png`/`.jpg` sources before committing.
- **Zero carryover between matches:** Match Coins reset to `0`, Skill gauges reset to `0%`, and no persistent pay-to-win or unlockable combat power ever carries across matches. Only player comfort settings (Flip Left/Right, Compact/Wide thumb spacing, Sound, Nickname, preferred Pet/Difficulty) save locally.

## 3. Family-Friendly Design & Locked v1 Rules
Do not regress or revert these without explicit user approval:
1. **Zero ads, zero accounts, zero real money, zero free-text chat.**
2. **Portrait phone-first Option A two-thumb layout (`390×844`):** Top ~20% rival boards (1 larger in 1v1, 2–3 compact in 3–4p), middle 10-column wooden board + vertical NEXT (3) + cheering Pet, lower action strip (3-slot glowing Quick-Buy Trick Shop + Match Coin pouch + 2 rechargeable Skill buttons) with a **clear breathing gap** above the bottom curved thumb arc (Left/Right + Soft Drop below on left; extra-big Rotate + Hard Drop upper-left curve + HOLD above Rotate on right), plus **Flip Left/Right** and **Compact / Wide** spacing toggles.
3. **Responsive desktop horizontal view (`1280×720`)** with full keyboard controls.
4. **Auto-adapting survival rules:** All-Pro rooms run **Classic Knockout (Best of 3)** with Counter & Cancel and cheeky Pet white-flag `"KO!"`; Mixed rooms (any Kid or Family) run **Heart Rescue Mode** (Kid 3 Hearts, Family 2 Hearts, Pro 1 Heart; `"Fresh start!"` half-board rescue awards rivals +1 Star Point; knocked-out players become Side-line Supporters with cheer stickers; match ends on last player standing OR gentle 3:00 timer finish).
5. **1-tap Trick Shop with gentler Kid variants & Pure Classic toggle:** Buying a trick never opens a modal or pauses play; `"Pure Classic (No Tricks)"` cleanly hides Trick Shop, Match Coins, and Skill buttons.
6. **Auto-Leader targeting** in 3–4 player matches.

## 4. Verification & Git Safety
- Run `node --check` on all modified JS files, `node tests/verify_logic.js` for game rules/multiplayer logic, and `node tests/visual_e2e.js` (headless Chrome at `390×844` and `1280×720`, zero console errors, zero overlap/clipping, screenshots saved to `testing result/`).
- Visually inspect exported screenshots before claiming layout or visual polish is complete.

## 5. Phone 60–120 FPS Performance Rules (Never Repeat Pre-v2.4 Slowdowns)
**Go bold on visual polish, optimize under the hood:** Never shrink, tone down, or hold back on big, lively, expressive animations (pet leaps, dramatic spell bursts, bouncy block pops, celebratory banners). Achieve smoothness through smart rendering — not timid visuals — and let lower quality modes gracefully trim only extra background particles:
1. **Cache static artwork once, never repaint from scratch every frame:** Keep the wooden board frame, grid lines, and bevelled block sprites cached offscreen and stamp them in one draw rather than rebuilding bevels, clips, and borders 200+ times per frame.
2. **Never measure screen layout inside the animation loop:** Cache canvas sizes and spell-target positions on match start, resize, or comfort toggle — never call layout measurements (`getBoundingClientRect` / `offsetWidth`) every frame after updating UI styles.
3. **Zero heavy canvas blur shadows in per-frame loops:** Avoid `shadowBlur` inside block, ghost, particle, snowflake, firefly, or frame loops; use crisp layered translucent strokes/halos or pre-baked sprites instead.
4. **Skip unchanged layers & gently pace background/rival redraws:** Do not clear and redraw HOLD, NEXT, Spell overlay, or Cut-In canvases when nothing changed; gently pace rival mini-boards and idle Pet breathing while keeping active gameplay and animations full speed.
5. **Cap particles & respect the Quality Scaler:** Bound dust, confetti, and splash bursts so big clears never cause stutter, and make new heavy effects scale cleanly across `Auto / High / Medium / Low` quality modes.
6. **Keep touch instant & buffered:** Fire touch controls on finger touch-down (`pointerdown`), redraw the board immediately so the active piece and landing shadow stay in sync, and keep input buffering working across piece lock, hit-pause, and spawn.
