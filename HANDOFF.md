# Handoff — Starlight Blocks (`v2.0.1`)

- **Current Branch:** `main`
- **Live Public URL:** `https://chiachinching-art.github.io/starlight-blocks/` (GitHub Pages from `main`, completely separate from Starlight Meadows)
- **GitHub Repository:** `https://github.com/chiachinching-art/starlight-blocks`
- **Design Document:** `docs/superpowers/specs/2027-01-01-starlight-blocks-v1-design.md`
- **Build Plan:** `docs/superpowers/plans/2027-01-01-starlight-blocks-v1.md`
- **Live Game Brief (Google Doc for Gemini Notebook):** [Starlight Blocks — Live Game Brief](https://docs.google.com/document/d/1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4/edit) (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`)
- **Tests:** `32/32` logic, v2.0 Skill Cut-Ins, Rainbow Beam & Thunder Zap, Co-op Boss vs Slime King, 30s Party Events, 3 Arenas, Option A Relaxed Family Ladder, Rival Tennis Counter, Sunset Fever, Star Crown, beginner coins, 15s Skill cooldown, 2-slot Trick Shop & multiplayer Room Code sync tests (`node tests/verify_logic.js`) · `14/14` headless Chrome E2E & layout checks (`node tests/visual_e2e.js` across `360×640`, `360×690`, `375×667`, `390×720`, `390×844`, `412×915` Mobile Portrait, `844×390` Landscape Rotate Gate, `1024×640` Compact Laptop & `1280×720` Desktop, enlarged board `246×478px`, Jumbo Thumb Pads with `100px` Rotate & `14px` breathing gap, all 4 Flip × Compact/Wide combinations, zero Skill/Shop overlap, zero ribbon-name overlap, `0` console errors, `0` broken assets, `0` clipping/overlaps) · `node --check` clean on all 9 JS modules.
- **Visual Proofs (`testing result/`):**
  - `v2_0_proof_sheet.png` — Single combined visual proof sheet stitching all 6 key v2.0 screens (`390×844` & `1280×720`)
  - `01_lobby_390x844.png` — v2.0 Lobby with 8 Skills, 3 Storybook Arenas, Versus / Co-op Boss switcher, Party Events (30s) toggle & Per-Bot Pet picker (`390×844`)
  - `02_v20_arctic_jumbo_pads_390x844.png` — Arctic Pairs arena + drifting snow, Edge-to-Edge Jumbo Thumb Pads, Lucky Mystery Tricks party ribbon (0 overlap with rival names) (`390×844`)
  - `03_v20_mushroom_cutin_390x844.png` — Mushroom Forest arena + glowing fireflies, Fancy 1s Thunder Zap Skill Cut-In with cheeky Thunder Cloud prop & Sunset Fever ribbon (`390×844`)
  - `04_v20_coop_boss_390x844.png` — Family Co-op Boss vs Slime King (dizzy hit wobble, chunky HP bar, Team Golden Hearts, Starlight Zone x2, 3 teammate mini-boards, enlarged main board & Jumbo pads intact) (`390×844`)
  - `05_v20_boss_victory_390x844.png` — "Slime King Defeated!" team summary showing Boss Damage, Rescues & Lines Cleared (`390×844`)
  - `06_v20_desktop_coop_cutin_1280x720.png` — Desktop Co-op Boss on Arctic Pairs with Rainbow Beam Skill Cut-In (`fx_rainbow_wand.webp`) (`1280×720`)
  - `07_v20_mobile_responsive_360x690.png` — Compact Android phone with browser bar (`360×690`, zero Skill/Shop overlap, zero cut-off thumb buttons)
  - `08_v20_phone_bar_390x720.png` — Standard phone with browser address bar (`390×720`, fluid side column, clean Trick Shop & breathing gap)

## v2.0.1 Real-Phone Responsive & Landscape Polish (`2027-01-01`)
- **Fluid Mobile Portrait Scaling:** Made the right column (`NEXT`, Pet stage, and 2 Skill buttons), rival/boss header, and Trick Shop scale smoothly to any phone height (`360×640` through `412×915+`) so Skill buttons never overlap the Trick Shop or `HOLD` when a mobile browser address bar is open.
- **Responsive Thumb Pads & Narrow-Phone Fit:** Thumb controls scale smoothly on `360px` and `375px` phones so `Rotate` and `HOLD` never clip off the right edge, while keeping full Jumbo sizes on `390×844+`; tightened Lobby header and in-match topbar for `<= 380px` phones.
- **Landscape Phone Rotate Gate & Canvas Guard:** Added a friendly `"Turn Phone Upright"` overlay for sideways phones (`<= 520px` tall landscape) and guarded block/pet canvas drawing against tiny dimensions so rotating a phone can never crash the board.
- **Compact Laptop Fit (`1024×640`) & Upgraded E2E Suite:** Added compact desktop breakpoints so shorter/narrower laptops fit with zero overlap or bottom clipping, and expanded `tests/visual_e2e.js` from `11/11` to `14/14` covering real phone sizes, Skill/Shop overlap checks, Landscape Rotate Gate, and `1024×640` laptops.

## v2.0 Release Highlights (`2027-01-01`)
- **Edge-to-Edge Jumbo Thumb Pads & Tap Cushions:** Reclaimed the empty centre grass gap on mobile portrait so Left, Right, Soft Drop, Hard Drop, and Rotate (`100px`) fill the bottom thumb zone with generous invisible tap cushions, keeping a `14px` safe gap below the Trick Shop and keeping the enlarged board (`245×476px`), Flip Left/Right, and Compact/Wide intact.
- **Fancy 1-Second Storybook Skill Cut-Ins + 2 Brand-New Skills:** Added snappy ~1s caster/target freeze cut-ins with bold Skill banners, zooming Pet poses, and cleaned hand-painted spell props (`fx_meteor_bump`, `fx_frost_lock`, `fx_thunder_zap`, `fx_rainbow_wand`) + Comfort Settings `Skill Cut-Ins: On / Fast` toggle. Added **Rainbow Beam** (Defence — rainbow laser zapping up to 4 blocks in tallest column) and **Thunder Zap** (Mischief — cartoon golden lightning + 2 sparkly messy rows; Kid: 1 gentle row), now Pick 2 of 8 in Lobby.
- **Family Co-op Boss Mode (2–4P vs Slime King):** Added Lobby mode switcher (`Versus` / `Co-op Boss`) for both Solo with Bots and 4-Character Room Code play. Features Slime King idle + dizzy hit wobble sprites, chunky HP bar, telegraphed Boss moves (Slime Drop / Messy Wave) counterable by line clears, shared Team Golden Hearts + `"Team Rescue!"`, shared Starlight Zone meter (6s gentler speed + double Boss damage), compact teammate mini-boards, and `"Slime King Defeated!"` team summary.
- **30-Second Party Events, 3 Storybook Arenas, Per-Bot Pet Picker & Ribbon Polish:** Added optional Versus `Party Events (30s)` toggle (Coin Rain, Helper Cube Shower, Lucky Mystery Tricks -2 coins; hidden in Pure Classic), 3 selectable Storybook Arenas (Windmill Meadow, Arctic Pairs with snow, Mushroom Forest with fireflies), Per-Bot Pet picker (Sparky, Bloop, Mocha, Rexy) in Solo Lobby, and slimmer top announcement ribbons cleanly positioned below rival names with zero overlap.

## v1–v1.2 Foundation (100% Locked & Intact)
- Versus mode (All-Pro Bo3 Knockout + Mixed Heart Rescue), Option A Relaxed Family Ladder, Rival Tennis warning bar & `COUNTER!` boomerang, enlarged portrait board, 15s instant-cooldown Skills, 2-slot rotating 3–10 coin Trick Shop, Pure Classic toggle, Solo Pause/Restart, 1.5s Space guard, Flip Left/Right, Compact/Wide, 100% British English, zero ads/accounts/real money/carryover power.
