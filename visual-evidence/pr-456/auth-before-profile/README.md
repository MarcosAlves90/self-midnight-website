# PR #456 — accounts before their site profile is synced

Exact source: d0bb60eb8c123377743fa7c0f9a64d965f154874.
RedSprite: Edge desktop (1440x900) and Firefox mobile viewport (390x844).
The synthetic guest did not have a Firestore profile document. The GM found the account by its Auth display name, inspected the sheet, and added the participant without placing a piece or starting initiative. Direct guest Firestore access changed from denied to allowed; a stale selection after Auth freeze was rejected. The fixture used the real component and route handlers with the Firebase emulators, not the deployed dashboard.
