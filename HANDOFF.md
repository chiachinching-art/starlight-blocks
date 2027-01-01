# Handoff — Starlight Blocks (`v0` / Design Phase)

- **Current Phase:** Brainstorming & v1 Design Spec (awaiting final Builder Check & owner approval before planning/building)
- **Design Document:** `docs/superpowers/specs/2027-01-01-starlight-blocks-v1-design.md`
- **Live Game Brief (Google Doc for Gemini Notebook):** [Starlight Blocks — Live Game Brief](https://docs.google.com/document/d/1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4/edit) (`1s-hMZXl-m0QvkFErQA4Ql6b2PxCWS11JVBDONd3XUY4`, synced `2027-01-01`)
- **Tests:** Not yet built (v1 build starts after design approval + implementation plan)
- **Visual Proofs Folder:** `testing result/`

## Current Status (`2027-01-01`)
- **Folder Split Completed:** Moved all existing Starlight Meadows files safely into sibling folder `Starlight Meadows/` (preserving git history & Google Docs) and created standalone `Starlight Blocks/` folder beside it.
- **Design Approach Approved by Owner:**
  - **Art & Stack:** Reuse Starlight Meadows's 4 starter Pets (Sparky, Bloop, Mocha, Rexy + action poses) and sunlit Windmill Meadow scene, paired with a live-drawn 2.5D wooden diorama board, glossy bevelled blocks, exact landing shadow, and zero-backend 4-character Room Code multiplayer.
  - **Mixed Heart Rescue Match End:** Last player standing OR gentle 3-minute timer finish (highest Star Points, then remaining Hearts wins on time).
- **Progress Tracking Setup:** Created `AGENTS.md`, `HANDOFF.md`, and plain-English Live Game Brief for syncing to Google Docs / Gemini Notebook.

## Next Steps
1. Complete Builder Check review of `docs/superpowers/specs/2027-01-01-starlight-blocks-v1-design.md` and present design doc to owner for sign-off.
2. Create and sync the **Starlight Blocks — Live Game Brief** Google Doc.
3. Write step-by-step v1 implementation plan and build Starlight Blocks v1.
4. Run full automated logic + headless Chrome E2E verification (`390×844` & `1280×720`) and export all 4 review screenshots to `testing result/`.
