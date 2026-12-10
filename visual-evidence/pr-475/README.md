# PR 475 — editable tabletop art

Captured on RedSprite in Microsoft Edge. The actual tabletop console is rendered with synthetic scene data and an isolated browser-side persistence fixture; no production assets or accounts were used.

- **1440×900 desktop:** move and resize a selected drawing independently, with a second stroke and an image visible.
- **320×740 and 390×844 touch emulation:** select a map image, then resize without stretching it; clipped handles remain in the map viewport.
- **768×900 touch emulation:** the same image controls fit the tablet-sized canvas.

The browser checks also covered write-on-release, context menus on drawing and image body, canceling removal, focus restoration, page reload, camera anchoring, read-only player view, and exclusive pencil/pointer gestures. Separately, the actual route handlers passed authenticated integration checks against isolated Firebase emulators: two editors racing, conflict handling, image and stroke deletion, legacy art compatibility in focused API tests, and denying unauthorized mutation and direct binary reads.

Combined with C1/C2 CSS at de2783dc and C3 at 06d54d39: Edge 320x740 and 740x360 confirm the tool dock remains visible, hit-testable and separate from the tray/navigation; edit stays highlighted and toggling the pencil exits edit mode. The selected image resize grip remains hit-testable above the expanded asset tray in short landscape, and the image footprint stays anchored to grid coordinates while zooming.
