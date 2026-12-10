# PR #456 — typed search past the first page

Exact source: 90ef789a3a22c885d24333ce00cd9fedde3fe203.
RedSprite: Edge (1440x900) and Firefox mobile viewport (390x844).
The synthetic guest had a Firebase Auth display name, no Firestore profile and was not on the first native 12-account Auth page. The GM found the participant after submitting the name once, without clicking load more, then added them without spawning a token or starting initiative. Guest access was denied before and allowed after the addition. Edge also verified stale selection rejection after the target was frozen.
The isolated fixture used the actual React component and Next route with Firebase Auth and Firestore emulators; it did not use production.
