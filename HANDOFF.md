# Handoff — Starlight Blocks (`v1.2`)

- **Current Branch:** `main`
- **Live Public URL:** `https://chiachinching-art.github.io/starlight-blocks/` (GitHub Pages from `main`, completely separate from Starlight Meadows)
- **GitHub Repository:** `https://github.com/chiachinching-art/starlight-blocks`
- **Design Document:** `docs/superpowers/specs/2027-01-01-starlight-blocks-v1-design.md`
- **Build Plan:** `docs/superpowers/plans/2027-01-01-starlight-blocks-v1.md`
- **Live Game Brief (Google Doc for Gemini Notebook):** [Starlight Blocks — Live Game Brief](https://docs.google.com/document/d/1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4/edit) (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`)
- **Tests:** `29/29` logic, Option A Relaxed Family Ladder, Rival Tennis Counter, Sunset Fever, Star Crown, beginner coins, 15s Skill cooldown, 2-slot rotating Trick Shop, multiplayer sync & XSS regression tests (`node tests/verify_logic.js`) · `8/8` headless Chrome E2E & layout checks (`node tests/visual_e2e.js` across `390×844` Mobile Portrait & `1280×720` Desktop, board `248×481px`, roomier `44px` 4P rival canvases, all 4 Flip × Compact/Wide combinations, `15px` breathing gap above thumb pads, `0` console errors, `0` broken assets, `0` clipping/overlaps) · `node --check` clean on all 9 JS modules.
- **Visual Proofs (`testing result/`):**
  - `01_lobby_390x844.png` — Lobby with always-visible 1-line Skill descriptions, How to Play button & Kid auto-bot defaults (`390×844`)
  - `01b_how_to_play_390x844.png` — Picture-led single-screen "How to Play" visual guide fitting cleanly on `390×844`
  - `02_4p_portrait_midmatch_390x844.png` — 4P Mobile Portrait showing glowing vertical warning bar, Strategy Pill, roomier 4P rival boards, visible first piece, 3–10 coin Trick Shop & out-of-the-way Pet sticker button (`390×844`)
  - `03_sunset_counter_390x844.png` — Final 45s Sunset Fever warm glow + ribbon, red warning bar, `COUNTER!` boomerang arc, Star Crown & top-edge non-blocking `Fresh start!` banner (`390×844`)
  - `04_desktop_pause_1280x720.png` — Desktop Solo Pause overlay (`Esc` / `P` / `⏸`) with Resume, Restart & Back to Lobby (`1280×720`)
  - `05_desktop_pure_classic_1280x720.png` — Desktop Pure Classic mode with Quick Trick & Skills hidden from Controls box and clear mode badge (`1280×720`)

## v1.2 Release Highlights (`2027-01-01`)
- **Option A Relaxed Family Ladder (`js/constants.js`, `js/board.js`, `js/bot.js`, `js/match.js`, `js/main.js`):** Rebalanced Kid bots (~1 line/15–20s, 0 garbage in Kid-vs-Kid), Family bots (~1 line/6–8s with breathing pauses), and Pro bots (~1 line/3–4s, max 2–3 rows/burst); capped incoming warning garbage at max 4 rows globally; softened Family & Pro fall-speed ramps; auto-defaulted Solo lobby bots to Kid when Kid is chosen (still editable).
- **Exciting PvP ("Rival Tennis" + Sunset Fever + 1-Tap Pet Stickers):** Added a glowing vertical warning bar beside the wooden board stepping grey → yellow → red over ~2s, universal line-clear bounce-back with `COUNTER!` callout & boomerang spell arc, tap-to-target rival boards & Leader/Revenge/Almost KO Strategy Pill (3–4P), temporary Star Crown Bounty (+1 outgoing row for that match only), Final 45-Second Sunset Fever warm meadow glow + ribbon + gentle pace lift + double Match Coins, and 4 safe 1-tap Pet stickers ("Nice try!", "Uh oh!", "Revenge!", "Woohoo!") tucked in the top bar well clear of thumb pads. Pure Classic hides Tricks, Skills, Crown bonuses & Sunset double coins while keeping the clean warning bar.
- **Fair Coins, Lobby Guide, Pause & Polish:** Kept Trick Shop prices strictly 3–10 coins with 100% synced icon/label/cost/effect, added +1 beginner Match Coin every 3 pieces placed, added soft wiggle + "Need X more coin(s)!" hint on unaffordable taps, added picture-led single-screen "How to Play" guide & always-visible 1-line Skill descriptions, added ~1.5s Space auto-restart guard on Victory screen, added Solo Pause (`Esc`/`P`/`⏸`) with Resume/Restart/Lobby, added snappy `3 · 2 · 1 · GO!` countdown, fixed first piece to spawn immediately visible at the top, pinned Heart Rescue `Fresh start!` banner to top edge of board, hid Quick Trick/Skills from Pure Classic Desktop Controls, enlarged 4P rival canvases, and added kid-friendly Room Code errors & parent safety note.

## v1.1 & v1 Foundation (Locked Family Rules Kept Intact)
- Enlarged portrait board & thumb pads, 15s instant-cooldown Skills, 2-slot rotating Trick Shop, 100% British English copy, zero ads/accounts/real money, 0-coin fresh-start matches, Pure Classic toggle, fair Kid/Family/Pro rules, Flip Left/Right & Compact/Wide comfort toggles.
