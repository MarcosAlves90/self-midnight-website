# PR 486: regular table participants
Exact code head: 623b3607fdbd1b46c7f16c0a64239134b84138e8.

RedSprite, Edge, desktop at 1440 × 900 and touch emulation at 390 × 844. The fixture renders the actual table roster, participant dialog and CSS with synthetic accounts. The requests use the actual PR routes and isolated Firebase Auth and Firestore emulators; this is component/browser integration evidence, not a production screenshot.

- Desktop: open via keyboard, search for an admin and a regular account, dismiss via Escape and restore focus.
- Phone: an account promoted after selection is refused with an explanation. Add a regular player and observe only that account in the roster.
- Direct Firestore and roster access: an eligible admin enters without admission; a regular account is denied before admission, allowed afterward, then denied after revocation.
- Real supported admin role transition: retain a verified regular admission across promotion/demotion and suspend an ambiguous historical admin row. No combatants added or altered.

Browser and emulator integration completed with exit code 0. Production rules and data were not touched.
