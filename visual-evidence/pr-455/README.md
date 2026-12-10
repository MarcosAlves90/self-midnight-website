# PR #455: cross-account piece tray

RedSprite; synthetic accounts and loopback only. The actual map/tray component called the real Next route handlers over HTTP against Firebase Auth/Firestore emulators. This was an isolated harness, not the entire signed-in dashboard.

- Edge 1440x900: two same-name sheets distinguishable by owner; drag places the correct sheet. Freezing a second account after lookup still rejects keyboard placement without writing a new revision.
- Firefox 390x844: the same chooser fits without horizontal overflow; touch placement succeeds.
- An authorized member can read the committed revision after placement. The sheet owner is still not a table member and cannot open the table.
- Rendered component/app source came from ab9f74c6; exact review head 096e7b92 only changes Testing Library selector matching.