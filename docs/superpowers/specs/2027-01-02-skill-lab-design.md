# Starlight Blocks — Developer Skill Lab Design (v2.7)

**Date:** 2027-01-02  
**Size:** Focused feature redesign (replaces the v2.6 in-match Developer Toolbox drawer with a dedicated Skill Lab stage).

## Intent & Why
The game owner wants a calm, dedicated space to test **every Skill effect (and Shop Trick)** directly on their own full-size board so they can judge both **visual polish** and **real gameplay impact**—without bots attacking, timers ticking, pieces rushing them, or menus closing after every tap. It must stay future-proof so any new Skill or Trick added in later versions appears automatically.

## Goals
1. **Dedicated Skill Lab entered straight from the Lobby:** Unlocking Developer Mode (same discreet entry via Lobby version tap or Comfort Settings + passcode `1234`) launches the **Skill Lab** directly—no need to start a live match first.
2. **Full animation + real board effect on your own board:** Every Skill (both Defence and Mischief) and every Shop Trick fires directly onto the player's own main board using the real game engine, real Pet cast-first pose, real VFX, and real physical block reactions.
3. **Playable calm sandbox board:**
   - No rival bots, no rival mini-boards, no match timer, no Sunset Fever, no coins/Trick Shop clutter, and no Game Over / KO interruptions (if blocks ever reach the top, the stack resets cleanly with a friendly notice).
   - Starts with a pre-built **sample block stack** (5 realistic rows with gaps) so blasts, sweeps, beams, bombs, and paintbrush patches have blocks to react on immediately.
   - **Auto-Fall defaults to Off** so pieces never rush the tester, while keyboard and touch controls remain live so the tester can move, rotate, and drop pieces (e.g., placing a Golden 1×1, dropping a Spark Bomb, clearing a line to trigger Magic Paintbrush, or feeling Frost Lock / Slime Splat / Giggle Twist during play).
4. **Always-visible Effect Panel (never auto-closes):** Tap a skill, watch it play out on the board, tap again to replay, or tap the next skill immediately.
5. **1-tap Testing Helpers always within reach:**
   - **Reset Stack** (restores the clean 5-row sample stack and clears lingering status effects).
   - **Send Test Hit** (fires a mock incoming attack onto the player's board—ideal for testing **Bubble Shield** blocking & popping, or previewing warning rows).
   - **Clear Bottom Line** (triggers a real bottom-line clear—ideal for testing **Magic Paintbrush** chain-explosions in one tap).
   - **Auto-Fall: Off / On** toggle, **Clear Board**, **Kid Variant: Off / On** (for Tricks), plus live **Pet** and **Arena** switchers.
6. **Future-proof auto-population:** Skills, Tricks, Pets, and Arenas are read dynamically from the live game rosters in `js/constants.js`—any new Skill or Trick added in future updates appears automatically with zero manual UI edits.
7. **Responsive Desktop & Mobile Portrait layouts:**
   - **Desktop (`1280×720`):** Board + NEXT + HOLD + Pet on the left/centre; always-visible Skill Lab panel side-by-side on the right. Keyboard controls work anytime.
   - **Mobile Portrait (`390×844`):** Board + NEXT + Pet in the upper area; bottom dock has a 1-tap segmented switch between **`✨ Effects`** (default, always-open Skills/Tricks/Board panel) and **`🎮 Play Board`** (real thumb controls for moving/dropping pieces).

## Non-Goals & Anti-Goals
- **No in-match Developer Toolbox drawer:** Normal Versus and Co-op Boss matches stay 100% clean with no floating `DEV` badge or mid-match cheat drawer.
- **No live multiplayer access:** Developer Mode remains strictly hidden and disabled whenever a Room Code multiplayer room is active.
- **No fake "animation-only" playback:** Effects must use the real board & skill rules so the owner can judge true gameplay feel, not a disconnected preview.
- **No layout overlap or FPS regressions:** Must respect all locked Phone 60–120 FPS performance rules and 100% British English copy.

## Approaches Considered
1. **Dedicated "Skill Lab" with Always-Visible Effect Panel & Playable Sandbox Board (Chosen):** Clean stage from the Lobby, no bots/timers, real playable board (paused auto-fall by default), always-open auto-populating Skills/Tricks/Board panel, and mobile 1-tap switch between Effects and Play Controls. Best balance of visual clarity and real gameplay testing.
2. **Pure Auto-Demo Showcase (No Manual Controls):** 1-tap scripted demos for every skill, but prevents the owner from moving pieces to feel disruptive effects like Frost Lock, Slime Splat, or Giggle Twist.
3. **Keep Live Match Screen + Sandbox Toggle:** Faster to wire, but leaves rival cards, coins, and match UI cluttering the screen.

## Builder Notes (Decisions Left to Implementation)
- Implement `skill_lab` as a dedicated match mode inside `js/match.js` (1 player, zero bots, zero timer/KO, auto-seeded sample stack) reusing the real board canvas, Pet canvas, VFX overlay, and audio engine.
- Replace the v2.6 floating `#devDrawer` with the docked Skill Lab panel (visible only while in Skill Lab mode) and keep `devPinDialog` (`1234`) as the discreet Lobby unlock gate.
- Update automated logic tests (`tests/verify_logic.js`) and headless Chrome E2E visual tests (`tests/verify_v26_dev.js` / `tests/visual_e2e.js`) to verify both Desktop (`1280×720`) and Mobile Portrait (`390×844`) Skill Lab layouts, auto-population of future skills, and real board effects, saving visual proofs to `testing result/`.
