# Selected tabletop context and adjacent tokens

These are synthetic accounts, character sheets and tables against a loopback Firebase emulator, not production records.

| Browser | Width | Scenario |
| --- | --- | --- |
| Edge | 1440 × 900 | Adjacent target selected, Grab bound to Gama |
| Edge | 390 × 844 | Guest selects Alfa then opens Demoralize with the touch action in the map controls |
| Firefox | 1440 × 900 | Adjacent target selected, Grab bound to Gama |
| Firefox | 390 × 844 | Guest selects Alfa then opens Demoralize with the touch action in the map controls |

The relocated action dock was captured at the integrated product change from PR #437 head 8139349ab5e75ebede0eefa82a3042f9123de633. The subsequent focused fix for remote selection and dock focus is validated separately by its tests. For each browser, the two-account smoke test also completed a full round with two GM-owned sheets and one guest sheet, real API requests with one write per attack, focus restoration, and synchronized turn advancement and end without refresh.
