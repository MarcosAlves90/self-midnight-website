# Map tools visual QA (PR #468)

Source snapshot: `f0ebee058793c2ae8439961065351c1f3e525d67`. Edge headless on RedSprite, using the actual MidNight tools, backdrop, and drawing components and styles in an isolated fixture. The map is synthetic, and the fixture replaces the remote transport with local per-tab synchronization. This is not a Firebase-hosted end-to-end run and does not show physical mobile hardware.

| Image | Viewport | Demonstrates |
| --- | --- | --- |
| gm-desktop.png | 1440 × 900 | Right rail, uploaded image as map background, and drawn stroke |
| gm-tablet.png | 820 × 1180 | Shared, temporary pointer and persisted stroke |
| gm-phone.png | 390 × 844 | Narrow menu geometry and layer visibility |
| gm-landscape.png | 740 × 360 | Short horizontal layout and accessible image controls |
| guest-reload.png | 1440 × 900 | Saved image and drawing after a guest reload; no GM tools |

Interactive checks covered staged upload feedback, drawn points, guest-view synchronization, pointer expiry, Escape focus restoration, and menu bounds. API behavior (permissions, upload normalization, caps and replay) and image load recovery are independently covered by automated tests in the PR.

## Merged-layout smoke check

The two integrated screenshots use the actual merged encounter console on commit 874df05c. Checked both left and right rails, camera button hit targets, the image menu, and Escape focus after brush and Activity at 320 × 740 and 740 × 360. These are local Edge fixtures and do not access Firebase.
