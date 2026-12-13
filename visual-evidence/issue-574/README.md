# Issue #574 — Artwork without redundant move grips

Synthetic Ego Browser fixtures only. Baseline app main `c61702b2eed6d92898c6b6dc80aebf4cb99fbd16`, candidate `5047cd18839128583812c40a44ebc575b04e2df5`. No user-provided screenshot, production, physical handset or Firefox testing.

Before/after for images, strokes and text compares the 44×44 mouse-intercepting icon with a pointer-transparent keyboard target. Its visible focus outline is distinct from the retained resize and precision actions. Keyboard arrows and Shift+arrows write at the original increments and retain focus; Escape returns to map pan. Locked artwork retains the shared cue. Traces cover mouse and CDP touch direct dragging, overlap, delayed acknowledgement across two sessions, precise positioning, resized artwork including an oversized stroke, and inline text/notes.
