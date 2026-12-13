# Issue #578 — Selection toolbar

Fictional tabletop data captured locally in Ego Browser (Chromium with CDP touch emulation). No production tabletop, user screenshot, physical device or hosted session is included. Baseline app: `e941ccb3b9b940e65eeab97ba5c7bb88630f8d86`. Candidate: `a661765e891de988d324b33323bd240644bd15d1`.

The image, drawing, map text, Post-it and mount dropped from two stacked rows (90 px) to one row (46 px), matching the character reference. Context-pointer placement was already correct in the baseline; tests compare that path to keyboard and HUD invocation and check focus restoration and action parity. Mobile examples cover a read-only Post-it, a locked image without its move control, and an unlocked image opened by hold in portrait and landscape. The scene object is from the Create effect and has no generic precision action.
