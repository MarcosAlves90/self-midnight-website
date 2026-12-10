# PR 476 — direct tabletop selection and cursor dock

Fixtures run on RedSprite in Microsoft Edge, rendering the actual tabletop console. Scene art and participants are synthetic; no production map or account is depicted.

- `more-tips-1440x900.png` and `more-tips-desktop-closeup.png`: approved final dock with a 68 × 313 px borderless profile. The final change adds 15 px to each vertical tip compared with the preceding preview, without moving any of the four buttons.
- `more-tips-320x740.png` and `more-tips-740x360.png`: final profiles with image selected by touch. All tool buttons remained reachable; short landscape retained the horizontal layout.
- `after-desktop-drawing.png`: independent stroke selection in Cursor mode, before the CSS-only final tip extension.
- `before-desktop.png`: original issue reproduced; clicking the loaded image leaves it unselected and no Cursor tool is shown.

The replay also covered panning over art without writes, moving through a dedicated grip, context menus, drawing and pointer tool isolation, topmost image/token priority, read-only guest behavior, outside pointer release, tiny artwork, and keyboard traversal from one selected artifact to another.
