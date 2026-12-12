# Delayed artwork and group inventory follow-up

Code: a35b65fbfdf6d5826c75bf12daebb4ac4b941710

- The mounted hook test moves a mixed token/text group, advances the encounter version before delivering the text revision, then ungroups. The token preview is removed at the version change, and the delayed text projection is removed on ungroup without waiting for Firestore.
- The hold expires after ten seconds if the authoritative update never arrives. An unrelated group command no longer cancels the expiry.
- A mounted test removes and restores an art identity at the same encounter version while a stale request is in flight. Each inventory change forces a fresh read; the old reply cannot bring the group back before the new one arrives.
- Lint, TypeScript and 43 focused tests passed. Server code is unchanged from the 34 Firestore emulator tests verified on the initial revision.
- Rebuilt the synthetic browser fixture from this code; Chromium desktop and emulated touch passed, with the same coordinates and byte-identical group screenshots for both. See [coordinates](./coordinates.json).
