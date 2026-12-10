# PR #453 — Mesas toolbar on RedSprite

The before/after images were recorded in the real `/dashboard/mesas` workspace, with an isolated Firebase Auth and Firestore emulator. The table, accounts, and character sheets are synthetic. No production accounts or game data were used. The baseline is `90ee585d`.

| Browser and viewport | Before | After |
| --- | --- | --- |
| Edge, 1440 × 900 | [Before](baseline-edge-1440.png) | [After](after-edge-1440.png) |
| Edge, 1004 × 768 | [Before](baseline-edge-1004.png) | [After](after-edge-1004.png) |
| Edge, 390 × 844 | [Before](baseline-edge-390.png) | [After](after-edge-390.png) |
| Firefox, 1440 × 900 | [Before](baseline-firefox-1440.png) | [After](after-firefox-1440.png) |
| Firefox, 390 × 844 | [Before](baseline-firefox-390.png) | [After](after-firefox-390.png) |

The separate Mesas, Cena and Painéis controls have visible labels at 390 px. The Mestre badge uses text and a shield; it does not confer permission. The grid is still the main workspace. The controls maintain their same names and order when the viewport changes.

Rules reference: the Deluxe Hero's Handbook (3e), pp. 242–243, illustrates initiative and taking turns in a conflict. This PR does not reinterpret initiative, add a gameplay rule, or change any permission; these captures document interface behavior.

Additional views: [Firefox panel menu at 390 px](after-firefox-panels-390.png), [Edge open map settings at 390 px](after-edge-map-settings-390.png), and [Edge open placement tray at 390 px](after-edge-tray-390.png). The latest source commit, 11fb8b19, changes sheet-focus callback timing without changing the pictured layout.
