# PR 488: independent manual defense bonuses

- Baseline: `c4dc5293e7a27262bba62cee2ab286993ce03f99`.
- Tested feature head: `3f1ac29e3a6b9cd34a660f668f77afaf14eb6ab1`.
- Host: RedSprite, headless Microsoft Edge; 320, 768 and 1440 CSS pixels wide.
- Picture names: `<width>-before.png` is baseline edit mode; `default`, `active`, and `explanation` are the same fixture on the feature head.

The fixture bundles the real AdvancedStatus, DefensesProvider and MidNight CSS. To avoid paging during the cold Next build, it substitutes a synthetic localStorage-backed character context at the persistence boundary; the budget placeholder in the pictures is not the application's real budget. No hosted, personal, or production data was used. A separate Status-provider integration test checks that the real PP budget remains unchanged.

Synthetic character: Vigor 5, permanent Proteção 2 and no purchased Resistência. Verified 7 → 9 with +2 → 5 with −2; empty input resets to 7 without changing Esquiva’s separate bonus. Input rejects decimals without saving; stored values survive simulation reload and an independent sheet remains separate. The exception opens by keyboard at 1440 and tap at 320/768. All three widths fit the input, and the final screenshot keeps the effective total beside the defense instead of below the opened explanation.