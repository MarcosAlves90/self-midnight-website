# PR #467 — Tabletop play rail

Code: `d39938a321fa8a914dfcc3505f2e170be431585e`. Scope: issue #462 (play rail), not the catalog/map-art sibling changes.

The files show the actual MidNight encounter console running in Microsoft Edge on RedSprite. Test accounts and tokens are synthetic. The console was loaded through a lightweight local fixture for reproducible viewport tests; these are browser interaction results, not production, physical-device, or real two-account Firebase acceptance.

| View | Coverage |
| --- | --- |
| 1440 × 900 desktop | Map geometry, keyboard Activity and Initiative, Escape focus return, Extras → Resources. |
| 768 × 1024 tablet | Touch actions, 44px close target, bounded panels. |
| 740 × 360 phone landscape | No clipped rail; menu, focus and map visibility. |
| 390 × 844 phone portrait | Compact buttons, title and navigation do not overlap. |
| 320 × 740 narrow phone | Both free and active combat modes. The camera no longer intercepts the tap on Prepare Combat. |
| Guest at 390 × 844 | Read initiative; no End Combat or turn advance while another character is active. |

[Interaction and geometry results](./results.txt) include actual hit tests against the enabled rail buttons. The fixture used Pointer Events and touch emulation; tests did not force a click past occlusion.

*Mutants & Masterminds Deluxe Hero’s Handbook*, 3e, printed pp. 235–236 (checked locally): initiative orders combatants' turns; standard/move/free/reaction timing and surprise rules retain their existing mechanics. Activity announces available responses, including out-of-turn reactions, to their eligible users.
