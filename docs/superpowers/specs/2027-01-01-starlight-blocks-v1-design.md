# Starlight Blocks v1 — Design Document

**Date:** 2027-01-01  
**Project Folder:** `Starlight Blocks/` (sibling of `Starlight Meadows/` inside the owner's Game Development root)  
**Target Platform:** Mobile portrait-first web app (`390×844`) + responsive tablet/desktop horizontal view (`1280×720` with keyboard controls)  
**Language:** 100% British English copy throughout (`colour`, `defence`, `centre`, `side-lines`, `practise`, `favourite`)

---

## 1. Intent & Why

Build **Starlight Blocks v1**, a cheerful, storybook-styled 2–4 player PvP Tetris web game inspired by the warm charm of *Starlight Meadows*. It is designed so young children, casual family members, and experienced Tetris players can play together fairly in the same match — on phones in portrait mode or on tablets/computers — with **zero ads, zero accounts, zero real money, and zero carryover power between matches**.

Every match starts fresh on equal footing (with per-player difficulty handicaps that keep kids smiling and adults challenged), combining classic satisfying Tetris play with lighthearted Pet-cast Skills and a 1-tap Match Coin Trick Shop.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Joyful 2.5D Storybook Diorama feel:** Straight-on 10-column Tetris board inside a warm wooden frame over a sunlit Windmill Meadow scene, chunky glossy bevelled blocks with `#4c2b1a` outlines, bouncy land-squish, exact-shape glowing landing shadow, sparkly line-clear bursts, and cheering Pets launching visible flying spell arcs.
- **Effortless one-session family play:** Jump straight into Solo vs 1–3 Friendly Bots or a 2–4 player 4-character Room Code match (with optional Bots filling empty seats).
- **Zero-mis-tap portrait ergonomics:** Option A two-thumb curved arc at `390×844` with a clear breathing gap below the action strip, plus persisted per-player **Flip Left/Right** (left-handed) and **Compact / Wide** spacing settings.
- **Fair mixed-skill rules:** Auto-adapting All-Pro Classic Knockout (Best of 3) vs. Mixed Heart Rescue mode (with gentler Kid trick variants, Golden Hearts, "Fresh start!" Pet rescues, and Side-line Supporter cheer stickers).
- **Fresh-start match economy:** Match Coins always reset to `0`, Skill gauges reset to `0%`, and a **"Pure Classic (No Tricks)"** room toggle cleanly removes Skills & Tricks when players want pure Tetris.

### Non-Goals (v1)
- No backend servers, accounts, leaderboards, or persistent meta-progression/shop unlocks across matches.
- No free-text chat, ads, tracking, or in-app purchases.
- No custom-painted new biome backgrounds in v1 (reuse Windmill Meadow and the 4 starter pets from Starlight Meadows).

### Anti-Goals (Failure Modes to Prevent)
- **Thumb mis-taps:** Action strip buttons (Trick Shop / Skills) sitting flush against Hard Drop, HOLD, or directional pads so players accidentally fire tricks while playing.
- **Unreadable landing alignment:** Landing shadow drifting off-grid or failing to match the exact rotated footprint of the falling piece.
- **Kids feeling punished or stuck:** Harsh attacks/tricks overwhelming Kid players, or Mixed matches dragging on forever after an adult is knocked out.
- **Modal interruptions mid-match:** Buying a Trick Shop item pausing gameplay or opening a confirmation pop-up.
- **American English leaks:** Any UI text using US spelling (`color`, `defense`, `center`, `favorite`).

---

## 3. Approaches Considered & Chosen

### Approach 1 — Chosen: Reuse Starlight Meadows Art + Live-Drawn Canvas Diorama & Zero-Backend Web Stack
- Copy the 4 hand-painted starter pet sprites (`pet_dragon`, `pet_slime_pup`, `pet_owl_chick`, `pet_dino` + their `_atk` action poses) and the sunlit `map_windmill_meadow.webp` scene from `Starlight Meadows/assets/` into `Starlight Blocks/assets/`.
- Build as a standalone vanilla HTML/CSS/JS web app (zero build step, fast load, easy GitHub Pages hosting) rendering the wooden diorama frame, chunky bevelled blocks, exact landing shadow, Pet animations, flying spell arcs, slime splats, frost ice, and sparkle bursts smoothly on HTML5 Canvas.
- Use the proven host-authoritative PeerJS star topology (lazy-loaded on demand, 4-char unambiguous Room Codes, `?room=XXXX` join links, mock transport for tests) for 2–4 player zero-backend multiplayer.
- **Why chosen:** Fastest path to a crisp, lightweight, immediately playable v1 that looks authentically part of the Starlight Meadows world and delivers full multiplayer on day one.

### Approach 2 — Rejected for v1: Custom-Painted Portrait Diorama Art First
- Same game engine, but generating bespoke portrait-aspect Windmill Meadow backgrounds and painted wooden frame assets before building.
- **Why rejected:** Adds upfront art generation/review turnaround and larger download weight without improving core gameplay feel for v1; can easily be layered on in v2.

### Approach 3 — Rejected: Bot-Only v1, Room Code Multiplayer in v2
- Deferring 2–4 player Room Codes until a later version.
- **Why rejected:** Family PvP across phones is a core requirement of v1.

---

## 4. Core Gameplay, Controls & Fair Family Rules

### 4.1 Tetris Board & Feel
- **Grid:** Standard `10` columns × `20` visible rows (plus `4` hidden spawn buffer rows above row 0).
- **Piece Bag & Rotation:** Classic 7-bag randomizer (`I, O, T, S, Z, J, L`) with SRS-style rotation and forgiving wall/floor kicks.
- **Kid Helper Cubes:** On **Kid** difficulty, every 5th spawned piece (or immediately if stack height reaches `>= 10` rows and the previous piece wasn't a helper) is a cheerful starry `1×1` helper cube that plugs single-cell gaps easily.
- **Exact-Shape Glowing Landing Shadow:** Computed via vertical raycast from the active piece's current cells to the lowest valid row; drawn directly on the 10-column grid with a warm glowing outer rim and soft tinted interior matching the active piece's exact cell shape and colour.
- **Land-Squish & Line-Clear Spectacle:** Locking a piece triggers a brief `~0.16s` vertical squish-and-bounce on the settled blocks; clearing 1–4 rows flashes the cleared rows warm gold, pops sparkly star particles, hops the Pet, and awards Match Coins & Skill charge.
- **Lock Delay & DAS:** Forgiving `0.50s` lock delay (up to `8` move/rotate resets per piece) and crisp tap + hold auto-repeat (`165ms` initial delay, `52ms` repeat) on touch and keyboard.
- **HOLD & NEXT:** `HOLD` swaps once per drop cycle (starts empty, displays mini piece icon right inside the HOLD button on portrait / beside the board on desktop); `NEXT` shows the next `3` pieces vertically.

### 4.2 Per-Player Difficulty Settings
Each player (and each Bot seat) picks **Kid**, **Family**, or **Pro** in the Lobby before the match:

| Setting | Fall Speed | Shapes | Incoming Attacks & Tricks | Special Rule |
|---|---|---|---|---|
| **Kid** | Slow (`1.05s/row`, gentle floor `0.78s/row`) | 7-bag + occasional `1×1` helper cubes | Incoming garbage halved (`floor(n/2)`, minimum `1` only for `>=2` incoming rows, with a wide 2-cell easy gap); gentler Kid trick variants | 3 Golden Hearts in Mixed rooms |
| **Family** | Medium (`0.68s/row`, gentle ramp to `0.38s/row`) | Classic 7-bag | Normal attacks & normal tricks | 2 Golden Hearts in Mixed rooms |
| **Pro** | Fast (`0.40s/row`, smooth ramp down to `0.14s/row` over 3 min) | Classic 7-bag only | Full attacks & full tricks | **Counter & Cancel:** Clearing lines cancels pending incoming warning rows 1-for-1 using the **attack rows generated** (from the Attack Table + combo bonus; e.g. Double cancels 1, Triple cancels 2, Quad cancels 4, combo Single cancels 1; non-combo Single cancels 0) and sends any surplus attack rows back at the targeted rival (`"↩️ Countered!"`). 1 Golden Heart in Mixed rooms. |

- **Standard Line-Clear Attack Table** (before Kid halving / Pro counter):
  - 1 line = `0` garbage rows (awards `+1` coin & charges skills; combo `>= 2` sends `1` nudge row)
  - 2 lines = `1` garbage row
  - 3 lines = `2` garbage rows
  - 4 lines (Starlight Clear!) = `4` garbage rows
  - Consecutive combo bonus: `+1` extra row at combo 3+, capped at `+2`.
- Incoming garbage enters a **pending warning queue** (visible as glowing warning pips on the left rim of the wooden frame) for `1.2s` before rising on the next piece lock, giving Pro players a clean Counter & Cancel window and giving Bubble Shield a clear block beat.

### 4.3 Auto-Adapting Survival Modes
Determined automatically from the room's active seats (humans + bots):

1. **All-Pro Room (every player is Pro) → Classic Knockout (Best of 3):**
   - No Hearts, no match timer.
   - Topping out immediately KOs the player for that round; their Pet waves a cheeky white flag (`"🏳️ KO!"`).
   - Last player standing wins the round and earns a **Golden Crown (`👑`)**. Brief `3.5s` round celebration → next round starts automatically (Match Coins & Skill charge reset to `0` each round!).
   - First player to **2 Crowns** wins the Best-of-3 match!

2. **Mixed Room (at least one Kid or Family player) → Heart Rescue Mode:**
   - Starting Golden Hearts: **Kid = 3**, **Family = 2**, **Pro = 1** *(our call — confirmed as default)*.
   - **Pet Rescue ("Fresh start!"):** When a player tops out with `>= 1` Golden Heart remaining:
     - Consumes 1 Golden Heart.
     - Their Pet leaps up with a rainbow sparkle wave and cheer bubble `"Fresh start!"`.
     - Clears the **bottom half of the occupied stack** (up to 10 bottom rows — removing tangled garbage and dropping the board safely low) and grants `2.0s` of gentle rescue shield immunity.
     - Every other still-standing rival earns **+1 Star Point (`⭐`)**.
   - **Knocked-Out → Side-line Supporter:** Topping out with `0` Hearts remaining **also awards every still-standing rival +1 Star Point (`⭐`)** *(our call so knockouts never reward less than rescues)*, and gently dims that player's board into a friendly **Side-line Supporter** panel with 4 tap-to-send British cheer stickers (`🎉 Brilliant!`, `⭐ Go on!`, `💨 Watch out!`, `💛 You got this!`). Tapping a sticker pops a cheerful floating badge on active players' screens (1.5s cooldown, never obstructing active boards).
   - **Match End (Owner-Approved):** Ends when **only 1 player remains standing**, OR when the **gentle 3:00 match timer** hits `0:00` — whichever comes first!
   - **Tie-Break on Timer Expiry *(our call for mixed-skill fairness)*:** Highest **Star Points (`⭐`)** → **fewest Hearts lost** (so players who never topped out tie fairly regardless of starting Heart handicap) → **most lines cleared**.

### 4.4 Auto-Leader Targeting (3–4 Players)
- In 1v1 matches, attacks/tricks target the single opponent.
- In 3–4 player matches, all offensive line clears, Mischief Skills, and offensive Tricks automatically target the **current standing Leader**:
  - Ranked by highest Star Points (Mixed) or Round Crowns (All-Pro), tie-broken by lowest stack height (safest board), then highest lines cleared; never targets self or knocked-out players.
  - A warm `🎯` badge on the targeted rival mini-board clearly shows where your Pet will launch spells next.

---

## 5. Fresh-Start Powers (Zero Carryover)

Both systems reset to `0` at the start of every match (and every Best-of-3 round), and are **completely hidden** when **"Pure Classic (No Tricks)"** is enabled.

### 5.1 Pre-Match 2 Skill Slots (Choose 2 of 6)
Players choose any **2 Skills** in the Lobby (default pre-selected: `Star Sweep` + `Meteor Bump`). Skills recharge purely from clearing lines (1 line = `+1` charge, 2 lines = `+2`, 3 lines = `+3`, 4 lines = `+4`; both slots charge simultaneously from each clear; tapping a ready Skill button fires immediately with zero pop-up and resets that slot's charge to `0`):

| Category | Skill | Charge Cost | Effect (Normal) | Kid Target Variant |
|---|---|---|---|---|
| **Defence** | **Star Sweep** | 6 lines | Clears your bottom `2` rows with a golden star wave (does not send garbage). | *(Self)* |
| **Defence** | **Bubble Shield** | 4 lines | Surrounds your board in a glossy bubble blocking the next incoming garbage wave or offensive trick (`"🫧 Blocked!"`). | *(Self)* |
| **Defence** | **Golden 1×1 Drop** | 4 lines | Inserts a shimmering Golden `1×1` helper cube at the front of your NEXT queue (drops immediately as your next piece). | *(Self)* |
| **Mischief** | **Frost Lock** | 5 lines | Pet launches an icy arc freezing the target rival's NEXT preview in ice for `4.5s`. | Gentler `2.5s` frosty shimmer where shapes remain dimly visible |
| **Mischief** | **Meteor Bump** | 6 lines | Pet launches a fiery star-meteor pushing `2` messy garbage rows (with `1.2s` warning beat; Pro can Counter & Cancel). | Halved to `1` row with a generous 2-cell easy gap |
| **Mischief** | **Slime Splat** | 5 lines | Pet flings a wobbly berry-green slime patch covering a `4×5` upper-side corner of the rival's board for `4.0s`. | Small translucent `3×3` giggle patch for `2.5s` (blocks remain readable) |

### 5.2 In-Match 3-Slot Quick-Buy Trick Shop (Match Coins)
- **Earning Match Coins:** 1 line = `+1`, 2 lines = `+2`, 3 lines = `+4`, 4 lines = `+6`, plus `+1` per consecutive combo clear (`combo >= 2`). Coins always start at `0` each match.
- **3-Slot Strip Behaviour:**
  - Always displays `3` one-tap trick buttons side-by-side in the lower action strip (balanced across tiers: Slot 1 pulls from `{Giggle Twist, Mystery Ribbon}`, Slot 2 starts with `Magnet Fix` and cycles `{Magnet Fix, Row Scrambler}`, Slot 3 cycles `{Row Scrambler, Mirror Flip}` so all 5 tricks appear naturally and no duplicates show at once).
  - Tapping an affordable slot fires **instantly** (no confirmation pop-up, zero pause), spends coins, triggers the Pet's `_atk` pose + visible flying spell arc (or self-sparkle for Magnet Fix), and refreshes that slot after `0.8s` with a quick sparkle flip.

| Trick | Cost | Normal Effect | Kid Target Variant |
|---|---|---|---|
| **Giggle Twist** | 3 coins | Spins target rival's currently falling piece `90°` once with a giggle star. | Spins their **NEXT** piece before it drops (never disrupts mid-fall). |
| **Mystery Ribbon** | 4 coins | Wraps target rival's next `2` pieces in pastel gift boxes in their NEXT strip. | Wraps `1` piece only, with a glowing **width sparkle clue** (`2` / `3` / `4` dots). |
| **Magnet Fix** | 5 coins | **Self-rescue:** Smooths jagged gaps across your bottom `6` rows by sliding overhanging blocks gently downward into empty pockets with magnetic sparkles. | *(Self)* |
| **Row Scrambler** | 6 coins | Slides target rival's bottom `2–3` occupied rows sideways in a playful wave. | Slides `1` bottom row only. |
| **Mirror Flip** | 10 coins | Flips target rival's board visually left-to-right for `5.0s` (with sparkling mirror rim; left/right inputs stay aligned with visual direction so steering remains fair). | Harmless celebratory **rainbow colour-swap wave** for `4.0s` — dazzling spectacle, zero confusion! |

---

## 6. Visual Style, Starter Pets & Audio

- **2.5D Storybook Diorama:** Sunlit Windmill Meadow backdrop (`assets/map_windmill_meadow.webp`, softly framed with warm cream/sky vignette), thick bevelled honey-oak wooden board frame with rounded rivets and soft drop shadow, clean warm dark-cream grid interior with subtle column guides so pieces & landing shadow pop with effortless contrast.
- **Chunky Glossy Blocks:** 7 distinct storybook gem colours + Golden `1×1` star block + warm stone garbage blocks, each drawn with crisp `#4c2b1a` dark-brown outline, top glossy crescent highlight, bottom bevel shadow, and subtle sparkle tint.
- **4 Selectable Starter Pets** (copied from `Starlight Meadows/assets/`):
  - **Sparky** (Sky-Dragon: `pet_dragon.webp` + `pet_dragon_atk.webp`)
  - **Bloop** (Crown Slime: `pet_slime_pup.webp` + `pet_slime_pup_atk.webp`)
  - **Mocha** (Owlet: `pet_owl_chick.webp` + `pet_owl_chick_atk.webp`)
  - **Rexy** (Baby Dino: `pet_dino.webp` + `pet_dino_atk.webp`)
- **Pet Juice & Cheer Bubbles:** Pets bob gently beside the board, hop with sparkles on line clears, flash their `_atk` pose when launching curved glowing spell arcs right up into the targeted rival mini-board, wave a cheeky white flag on Knockout, and display short British English cheer bubbles (`"Yay!"`, `"Super star!"`, `"Fresh start!"`, `"You got this!"`, `"Splendid!"`, `"Nice block!"`).
- **Cozy Web Audio SFX:** Built-in zero-asset Web Audio synthesizer for wooden block clicks, crisp rotations, bubbly chime scales on line clears, cheerful fanfare on Rescue/Victory, playful swooshes on spell arcs, plus a 1-tap Sound On/Off toggle.

---

## 7. Responsive Layouts & Comfort Controls

### 7.1 Portrait Phone-First — Option A Two-Thumb Layout (`390×844`)
Strict non-overlapping vertical flex/grid zones inside `100dvh` (`overflow: hidden`, `touch-action: manipulation`, safe-area aware):

```text
┌─────────────────────────────────────┐
│ [Mode/Room]   [⏱ 2:45]   [🔊] [⚙️]  │  ← Slim top utility bar (~34px)
│  ┌────────┐ ┌────────┐ ┌────────┐   │
│  │ Rival1 │ │ Rival2 │ │ Rival3 │   │  ← Rival Band (~126px; ~19% total top)
│  │ 🐉♥♥🎯│ │ 🫧♥♥  │ │ 🦉♥   │   │     (1 larger card in 1v1; 2–3 compact in 3–4p)
│  └────────┘ └────────┘ └────────┘   │
├─────────────────────────────────────┤
│        ┌──────────────┐  ┌──────┐   │
│        │              │  │ NEXT │   │
│        │  10×20 WOOD  │  │ [1]  │   │  ← Main Diorama Stage (~388px)
│        │    BOARD     │  │ [2]  │   │     Board centred; NEXT (3) + Pet on right
│        │  (shadow +   │  │ [3]  │   │     (Incoming warning pips on left rim)
│        │   squish)    │  └──────┘   │
│        │              │   🐉 "Yay!" │
│        └──────────────┘             │
├─────────────────────────────────────┤
│ [🎀3][🧲5][🪞10]  [🪙7]  [⭐][☄️]  │  ← Lower Action Strip (~58px)
│          (14px breathing gap)       │  ← Explicit clear gap above thumb arc!
├─────────────────────────────────────┤
│                     [HOLD]          │
│               [⚡]       ╭──────╮   │
│  [ ◀ ] [ ▶ ]             │  ↻   │   │  ← Curved Two-Thumb Arc (~180px)
│     [ ▼ ]                ╰──────╯   │     (Flip Left/Right mirrors left & right zones;
│                                     │      Compact/Wide adjusts gap & side inset)
└─────────────────────────────────────┘
```

- **Breathing Gap:** Minimum `12–16px` empty visual gap between the Lower Action Strip and the upper edge of `HOLD` / `Hard Drop` so fast thumb play never clips Trick Shop or Skill buttons.
- **Per-Player Comfort Settings (Settings popover & Lobby quick toggle, saved in `localStorage`):**
  - **Flip Left / Right (Left-Handed):** Mirrors the bottom curved thumb arc horizontally (Rotate, Hard Drop along upper-right curve, and HOLD move to the left thumb; Left, Right, and Soft Drop move to the right thumb).
  - **Thumb Spacing (`Compact` / `Wide`):** Adjusts button cluster width and spacing while keeping all buttons strictly inside `390px` with zero horizontal clipping or overlap.

### 7.2 Horizontal Desktop / Tablet Layout (`1280×720`)
- Three-column sunlit diorama stage with zero vertical scrolling:
  - **Left Panel:** `HOLD` box, Match Coin pouch + 3-slot Quick-Buy Trick Shop (`1`, `2`, `3` hotkeys), 2 Skill buttons (`Q`, `E` hotkeys), and compact keyboard legend.
  - **Centre Stage:** Large crisp 10×20 wooden board + vertical `NEXT (3)` strip + perched cheering Pet beside the frame.
  - **Right Panel:** Spacious Rival Arena displaying 1 large rival board (1v1) or up to 3 clear rival boards (3–4p) with live silhouettes, danger glows, Pet badges, Hearts/Crowns, and Star Points.
- Touch controls automatically hide on non-touch wide desktop viewports (or can be previewed/tested cleanly when resizing to portrait).

---

## 8. Lobby, Bots & Zero-Backend Room Code Multiplayer

### 8.1 Lobby Flow (Clean Mobile-First Card)
1. **Player Setup:** Nickname input (default `"Star Player"`), **4 Starter Pet** selector (Sparky, Bloop, Mocha, Rexy), **Difficulty** pills (`Kid` / `Family` / `Pro`), and **2-Skill Picker** (choose 2 of 6 grouped cleanly as Defence & Mischief).
2. **Mode Tabs:**
   - **Solo vs Bots:** Pick `1`, `2`, or `3` Friendly Bots, set each Bot's difficulty (`Kid` / `Family` / `Pro`) and pet, toggle **"Pure Classic (No Tricks)"**, and tap **Start Match!**.
   - **Room Code (2–4 Players):**
     - **Create Room:** Generates a 4-character unambiguous Room Code (alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, skipping `I, O, 0, 1`), displays a big copyable code + shareable `?room=XXXX` link, lets Host see joined players' Pets/Difficulties, optionally add Friendly Bots to empty seats, toggle **"Pure Classic (No Tricks)"**, and tap **Start Match!** once `>= 2` seats are filled.
     - **Join Room:** Enter 4-character code (or auto-fill from `?room=XXXX`), pick your own Pet, Difficulty, and 2 Skills, and tap **Join Room**.
3. **Comfort Controls Button (`⚙️`):** Accessible from both Lobby and in-match for **Flip Left/Right**, **Compact / Wide** thumb spacing, and **Sound On/Off**. *(Our call: in Solo vs Bots, tapping `⚙️` pauses the match; in live Room Code multiplayer, it opens a compact floating comfort panel without pausing other players' phones.)*

### 8.2 Multiplayer Sync Architecture
- **Host-Authoritative PeerJS Star Topology** (same proven pattern as `Starlight Meadows/js/coop.js`, using prefix `starlight-blocks-`, lazy-loaded PeerJS CDN with dual fallback URLs, public STUN servers, and a clean pluggable mock transport for automated unit & E2E verification without external internet).
- **Zero-Lag Local Feel:** Each human simulates their own falling piece locally at 60 FPS so touch/keyboard input feels instantaneous; clients send compact board snapshots (~5 Hz + on piece lock) and immediate event packets (`attack`, `trick`, `skill`, `rescue`, `ko`, `sticker`) through the Host, who resolves targeting (Auto-Leader), Heart/Star Point tallies, round/match end, and broadcasts authoritative room state back to all peers.
- **Post-Match Room Lifecycle & Late Joiners *(our call)*:** Room Code rooms stay open across matches (`Lobby ↔ Match ↔ Victory Summary`) so the Host can tap **Rematch** or **Back to Room Lobby** without anyone re-entering the 4-character code (all Match Coins, Skill gauges, Hearts, and boards reset cleanly to `0` on each Rematch). If someone enters a Room Code while a match is already mid-play, they receive a friendly `"Match in progress — join once this round finishes!"` notice instead of breaking live state.
- **Graceful Disconnect *(our call)*:** If a guest disconnects mid-match, the Host seamlessly converts that seat into a Friendly Bot taking over from the guest's last synced board state (with a friendly toast) so everyone else finishes the match smoothly without stalling. Mid-match seat reclaim is out of scope for v1; disconnected players can simply rejoin for the next Rematch in the Room Lobby. If the Host leaves, guests receive a calm `"Host ended the room — returning to the Lobby"` banner with zero errors.

---

## 9. Module Plan & Testing Scope (Left to the Builder)

- **Folder Structure inside `Starlight Blocks/`:**
  - `index.html`, `css/style.css`
  - `assets/` (copied WebP sprites from `Starlight Meadows/assets/`: `map_windmill_meadow.webp`, `pet_dragon*.webp`, `pet_slime_pup*.webp`, `pet_owl_chick*.webp`, `pet_dino*.webp`)
  - `js/constants.js` (tetrominoes, SRS kicks, difficulties, 6 skills, 5 tricks, pets, British copy)
  - `js/audio.js` (cozy Web Audio SFX synthesizer)
  - `js/board.js` (pure 10×20 board engine, 7-bag, Kid 1×1 helper, exact landing shadow, garbage/Counter & Cancel, Magnet Fix, Row Scrambler, Star Sweep)
  - `js/match.js` (multi-player match orchestrator: All-Pro Best-of-3 Knockout vs. Mixed Heart Rescue + 3:00 timer, Auto-Leader targeting, Trick Shop 3-slot rotation & Kid variants, Coins, Skills, Supporters, flying spell arcs)
  - `js/bot.js` (Kid / Family / Pro AI controller using the same board & power engine)
  - `js/net.js` (zero-backend 4-char Room Code PeerJS engine + mock transport for deterministic tests)
  - `js/renderer.js` (2.5D wooden diorama canvas renderer, glossy bevelled blocks, land-squish, landing shadow, sparkles, frost/slime/mirror/bubble VFX, perched Pet + cheer bubbles + flying spell arcs, rival mini-board silhouettes)
  - `js/ui.js` (Lobby, settings/comfort toggles, Option A portrait controls with Flip & Compact/Wide, desktop HUD, Supporter stickers, Victory/Round summary)
  - `js/main.js` (bootstrap, RAF loop, keyboard + touch bindings, debug/test hooks)
  - `tests/verify_logic.js` (comprehensive Node unit tests covering board, landing shadow, Kid/Family/Pro rules, Counter & Cancel, All-Pro vs Mixed Heart Rescue, Match Coin reset, Trick Shop + Kid variants, Pure Classic mode, Bots, and Room Code mock multiplayer)
  - `tests/visual_e2e.js` (headless Chrome E2E & layout verification at `390×844` and `1280×720`, checking zero overlap/clipping, Flip Left/Right + Compact/Wide toggles, zero console errors, and exporting the 4 review screenshots into `Starlight Blocks/testing result/`)

### Verification & Deliverable Screenshots
Exported to `Starlight Blocks/testing result/` (and reviewed visually before reporting pass/fail):
1. `01_lobby_390x844.png` — Lobby / Difficulty & 2-Skill Pick screen (`390×844`)
2. `02_4p_portrait_midmatch_390x844.png` — 4-Player Mobile Portrait mid-match showing rival mini-boards, Trick Shop, flying spell arc, and Option A controls (`390×844`)
3. `03_1v1_portrait_midmatch_390x844.png` — 1v1 Mobile Portrait mid-match (`390×844`)
4. `04_4p_desktop_1280x720.png` — Desktop 4-Player view (`1280×720`)
