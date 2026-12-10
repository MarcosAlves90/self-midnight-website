# PR #455 final integration visual evidence

Exact source: 134947776b2d8a714b2f6d4bf1aedfa41b0f5f99. RedSprite, synthetic accounts only. Real map/tray component over HTTP to actual application handlers and Firebase Auth/Firestore emulators, not the full authenticated dashboard.

Edge desktop (1440x900) and Firefox mobile (390x844) show same-name sheets with the owner identified, and drag/touch placement. A second authenticated table member read the same committed revision; the sheet owner was not granted access. Freezing an already selected account rejected keyboard placement and did not write a revision.