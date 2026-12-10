# PR #471 — Aligned round card and collapsible sidebar

Exact code revision: `fc0c12c094986670dde70ac73a0eb9e86cf15f85`. Issue [#470](https://github.com/MarcosAlves90/self-midnight-website/issues/470), with the participant, category tray and right-map-tool PRs present in the base.

Screenshots are annotated in the browser header. The actual encounter console ran on RedSprite in Microsoft Edge using local synthetic accounts and fixture events, not live Firebase, physical devices or production. No user-provided screenshot is included.

| View | Coverage |
| --- | --- |
| 1440 × 900 desktop | Status directly above Participants, keyboard toggle and disclosure, Resources open during collapse. |
| 768 × 1024 tablet | Touch target, no title/navigation collision, keyboard focus retained. |
| 740 × 360 phone landscape | Fixed title and 44px toggle; controls have their own scroll space. Collapse restores map hit area without closing a camera panel; expanded tray still works and preserves collapse preference. |
| 390 × 844 phone portrait, guest | Collapsed status updates to **Sua vez** without unveiling actions. |
| 320 × 740 phone portrait | Free play has no invented turn; combat keeps the actual turn and controls aligned. |
| Per-user cue | A pending resistance remains available to the eligible owner, and hidden from the other fixture account. |

[RedSprite run results](./results.txt) record measured layout boxes and successful cases. The Resource regression was first reproduced at 320px: the old panel headed over the toggle and intercepted its touch. The independent left slot, under the status card, is included in the passing run.

*Mutants & Masterminds Deluxe Hero’s Handbook*, 3e, printed pp. 235–236 (local canonical copy), separates initiative, turn and reaction timing. The UI change does not alter mechanics or permissions.
