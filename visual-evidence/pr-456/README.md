# PR #456 — Table participant name picker

Source: 4d980df1fe6f278832e291dfb0e41f16e4077593.
RedSprite: Edge desktop (1440x900) and Firefox mobile viewport (390x844).
Synthetic accounts only. The fixture exercises the production React component and Next route handlers with Firebase Auth and real Firestore rules in local emulators, not the deployed dashboard.
Validated selecting a site account by name and granting table access, without placing a piece or starting initiative. Guest access was blocked before addition and allowed afterwards. Disabling an account after selection caused addition to be rejected.
