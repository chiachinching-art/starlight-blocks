# Handoff — Starlight Blocks (`v1`)

- **Current Branch:** `main` (v1 published live on GitHub Pages)
- **Live Public URL:** `https://chiachinching-art.github.io/starlight-blocks/` (GitHub Pages from `main`, completely separate from Starlight Meadows)
- **GitHub Repository:** `https://github.com/chiachinching-art/starlight-blocks`
- **Design Document:** `docs/superpowers/specs/2027-01-01-starlight-blocks-v1-design.md`
- **Build Plan:** `docs/superpowers/plans/2027-01-01-starlight-blocks-v1.md`
- **Live Game Brief (Google Doc for Gemini Notebook):** [Starlight Blocks — Live Game Brief](https://docs.google.com/document/d/1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4/edit) (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`, synced `v1`)
- **Tests:** `26/26` logic, power, multiplayer sync & XSS regression tests (`node tests/verify_logic.js`) · `7/7` headless Chrome E2E & layout checks (`node tests/visual_e2e.js` across `390×844` Mobile Portrait & `1280×720` Desktop, all 4 Flip × Compact/Wide combinations in 1v1 & 4P, `0` console errors, `0` broken assets, `0` clipping/overlaps, `17px` breathing gap above Option A thumb arc) · `node --check` clean on all 9 JS modules.
- **Visual Proofs (`testing result/`):**
  - `01_lobby_390x844.png` — Lobby / Difficulty & 2-Skill Pick (`390×844`)
  - `02_4p_portrait_midmatch_390x844.png` — 4-Player Mobile Portrait mid-match with rival mini-boards, Trick Shop, flying Meteor spell arc & Option A controls (`390×844`)
  - `03_1v1_portrait_midmatch_390x844.png` — 1v1 Mobile Portrait mid-match (`390×844`)
  - `04_4p_desktop_1280x720.png` — Desktop 4-Player horizontal arena (`1280×720`)

## v1 Release Highlights (`2027-01-01`)
- **2.5D Storybook Diorama & Starter Pets (`js/renderer.js`, `assets/`):** Straight-on 10×20 board in a warm bevelled honey-oak frame over Windmill Meadow, chunky `#4c2b1a`-outlined glossy blocks, exact-shape glowing landing shadow, bouncy land-squish, sparkly line-clear bursts, 4 selectable cheering Starlight Meadows Pets (Sparky, Bloop, Mocha, Rexy with idle + `_atk` poses), British English cheer bubbles, and curved flying spell arcs.
- **Option A Portrait (`390×844`) & Desktop (`1280×720`) Controls (`index.html`, `css/style.css`, `js/ui.js`, `js/main.js`):** Top ~20% rival boards (1 larger in 1v1, 2–3 compact in 3–4p) with live stack silhouette, green/amber/red danger glow, Pet badge, Hearts/Crowns & `🎯` Auto-Leader badge; middle board + vertical NEXT (3) + cheering Pet; lower action strip (3-slot glowing Quick-Buy Trick Shop, Match Coin pouch, 2 rechargeable Skill buttons) with a clear `17px` breathing gap above the curved two-thumb arc (`◀ ▶` + `▼` below on left; extra-big `↻`, upper-left curve `⚡`, and `HOLD` above Rotate on right); persisted **Flip Left/Right** and **Compact / Wide** comfort settings; full desktop keyboard controls.
- **Fair Family Rules, Bots & Room Code Multiplayer (`js/board.js`, `js/match.js`, `js/bot.js`, `js/net.js`):** Per-player Kid / Family / Pro difficulty (Kid `1×1` helper cubes & halved incoming attacks; Pro Counter & Cancel push-back); auto-adapting All-Pro Best-of-3 Classic Knockout vs. Mixed Heart Rescue (`3/2/1` Golden Hearts, `"Fresh start!"` rescue clearing bottom half & awarding rivals `+1 ⭐`, Side-line Supporter cheer stickers, last standing OR 3:00 timer with fair `Star Points → fewest Hearts lost → lines cleared` tie-break); 6 pre-match Skills & 5 Quick-Buy Tricks (all Kid variants + 0-coin fresh-start reset + `"Pure Classic (No Tricks)"` toggle); 1–3 Friendly Bots & zero-backend 4-character Room Code P2P multiplayer with Rematch rooms and Bot takeover on mid-match disconnect.

## Next Steps
- Optional v1.1 / v2 ideas: bot soft-drop stability polish, per-Bot Pet selector in Solo Lobby, custom-painted portrait Windmill Meadow backdrop art, or extra unlockable Meadow arenas.
