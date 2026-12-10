# PR #471 — NPC turn-cue review follow-up

Exact code revision: `c222447de3dece7ddc2adb56a125072352973bd1`.

The compact **Sua vez** cue now follows the same existing play-eligibility check as the underlying console, not just direct account UID. A GM-controlled NPC triggers the cue; a guest's sheet continues to show the guest name to the GM. This is a display-only correction, not an authority change.

- [Annotated GM-controlled NPC cue](./gm-npc-collapsed-cue.png)
- [Annotated guest-owned turn cue](./guest-390x844-collapsed.png)
- [Annotated short-landscape expanded tray](./gm-740x360-tray-expanded.png)
- [Nine passing Edge cases](./results.txt) on RedSprite. Includes numeric hit-area checks; Scene and Resources close-button focus at desktop and 320px; camera independence; short screen tray; turn transition from the playable NPC to the guest's own sheet.
- [Four targeted Vitest passes](./targeted-tests.json).

Accounts, turns, and images in these captures are synthetic. Live production, physical hardware, and Firebase synchronization are not implied.
