# Canvas architecture and CI follow-up

Code: 415c956f7a24ec3c2c4868b34a83844e52b5b3e4

The only failure in POLIS run 48916631320 was an existing test guarding the ordinary position workflow against inline geometry logic. Group artwork bounds now reuse dimensions computed when indexing the members. The test and gate are unchanged. The previously failing spatial suite passed with the planner and mounted hook tests (26 total). Added a test for a failed inventory refresh followed by reconnect. TypeScript, lint and the six Firestore emulator suites (51 tests) passed locally.

The desktop/Shift and emulated 390 × 700 touch browser fixture passed again, with identical measured coordinates. See the [new desktop capture](./desktop-grupo.png) and [mobile capture](./mobile-grupo.png). Browser fixture remains synthetic.
