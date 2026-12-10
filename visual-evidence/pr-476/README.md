# PR 476 — direct tabletop selection and cursor dock

Fixtures run on RedSprite in Microsoft Edge, rendering the actual tabletop console. Scene art and participants are synthetic; no production map or account is depicted.

- `more-tips-1440x900.png` and `more-tips-desktop-closeup.png`: approved final dock with a 68 × 313 px borderless profile. The final change adds 15 px to each vertical tip compared with the preceding preview, without moving any of the four buttons.
- `more-tips-320x740.png` and `more-tips-740x360.png`: final profiles with image selected by touch. All tool buttons remained reachable; short landscape retained the horizontal layout.
- `after-desktop-drawing.png`: independent stroke selection in Cursor mode, before the CSS-only final tip extension.
- `before-desktop.png`: original issue reproduced; clicking the loaded image leaves it unselected and no Cursor tool is shown.

The replay also covered panning over art without writes, moving through a dedicated grip, context menus, drawing and pointer tool isolation, topmost image/token priority, read-only guest behavior, outside pointer release, tiny artwork, and keyboard traversal from one selected artifact to another.

## Multi-touch follow-up, e908c82c

The 768×900 Edge replay used native emulated touch events in the mounted console. A document capture listener verified that the browser actually delivered a pointerdown with isPrimary=false for the second contact.

1. Original head: start primary on the selected image grip, add a secondary contact over a different stroke, and move only the second contact. The camera moved while the first contact still held the grip (reproduced).
2. Follow-up: repeat with both the move and resize grips. The camera stays fixed, the image remains selected, and there are zero writes during the preview. Move/release the first contact: exactly one place-object request targets the original image, with the intended translation or size change.
3. With the first touch outside the map, add a secondary touch on an image and release. Neither camera, selection nor persistence changes. A normal tap then selects the image again.
4. Another token click and another artifact's keyboard focus were also exercised while the first touch held the grip; neither stole selection.
5. Focused mounted component regression ensures a secondary pointer does not claim input or release the original pointer's ownership. Original desktop, compact viewport, role and tool checks remain applicable; no visual styles changed in this follow-up.
