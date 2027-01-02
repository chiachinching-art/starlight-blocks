# Tricks Rework & Golden 1×1 Skill Lab Fix (`v3.4`)

**Date:** 2027-01-02  
**Size:** Small change

## Intent & Why
Make the two lowest-cost Shop Tricks (**Giggle Twist** and **Mystery Ribbon**) feel genuinely useful, funny, and worth spending Match Coins on, while fixing a bug where **Golden 1×1** only gave 1 cube inside the Skill Lab.

## Goals & Non-Goals
- **Goals:**
  - **Giggle Twist (3🪙):** Spins the rival's falling piece once and **locks its rotation** (showing a clear `🔒` padlock on the piece) so they cannot rotate it back before landing it.
  - **Mystery Ribbon (4🪙):** Pops a gift bow onto the rival's falling piece and **swaps it mid-air into a tricky surprise shape** (guaranteed different from their current piece, favouring awkward zigzags).
  - **Golden 1×1 Skill Lab Fix:** Queue **2** Golden `1×1` cubes in Skill Lab testing, matching real matches.
  - Keep gentle Kid-mode variants and British English copy across tooltips and callouts.
- **Non-Goals:**
  - No changes to **Frost Lock**, **Magnet Fix**, **Row Scrambler**, **Mirror Flip**, or Golden 1×1's real-match balance.
  - No changes to Co-op Boss Trick damage values or Trick Shop coin costs.

## Approaches Considered (Mystery Ribbon)
1. **Surprise Shape Swap *(Picked)*:** Pops a ribboned gift bow on the rival's falling piece and swaps it mid-air into a tricky surprise shape (Kid: swaps NEXT piece instead). *Why picked:* Instant, funny, visually clear, and distinct from Giggle Twist and Slime Splat.
2. **Ribbon-Tied HOLD & NEXT Lock:** Hides NEXT and locks HOLD for 3 drops. *Trade-off:* Strong vs veterans, less noticeable for casual players who rarely use HOLD.
3. **Speedy Ribbon Rush:** Doubles fall speed for 2 drops. *Trade-off:* Easily bypassed by fast hard-droppers.

## Decided Design Details
1. **Giggle Twist (`giggle_twist`, 3🪙):**
   - **Family / Pro:** Rotates the rival's active falling piece once and sets a rotation lock on that piece until it lands (or is swapped out via HOLD). Attempting to rotate while locked gives a subtle locked wobble/feedback and does not rotate.
   - **Visual:** Clear `🔒` padlock badge drawn right on the locked falling piece + `"🔒 TWIST LOCKED!"` callout + playful swirl ring.
   - **Kid:** Spins the NEXT piece once without locking rotation so kids never get stuck.
   - **Boss Move:** Truffle Toad's `Giggle Spores!` uses the same upgraded Giggle Twist helper.
2. **Mystery Ribbon (`mystery_ribbon`, 4🪙):**
   - **Family / Pro:** Transforms the rival's active falling piece mid-air into a different tricky shape (prefers `S` or `Z` zigzags; if already `S`/`Z`, swaps to the opposite zigzag or `T`/`J`/`L`; never overwrites a Golden `1×1` Helper or Spark Bomb). Nudges the swapped piece cleanly inside walls and above existing blocks so it never overlaps.
   - **Visual:** Ribbon bow & confetti pop burst directly on the falling piece + `"🎁 SURPRISE!"` callout.
   - **Kid:** Wraps and swaps the NEXT piece into a surprise shape instead of changing the falling piece mid-air.
   - **Boss Move:** Frost Yeti's `Icicle Tumble!` uses the same upgraded Mystery Ribbon helper.
3. **Golden 1×1 (`golden_drop`, 16s):**
   - Fix Skill Lab trigger and preview so Golden 1×1 queues **2** cubes, matching live matches.

## Left to the Builder
- Exact padlock badge styling and confetti burst timing (following zero-`shadowBlur` performance rules).
- Updating `constants.js` tooltips (British English), `verify_logic.js` unit tests, and visual E2E verification.
