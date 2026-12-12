# PR 528: NPC-independent cross-account player sheet actions

These screenshots exercise the tabletop map, selection, turn dialog and scoped action panel at source commit 1d930073170123c98bf1e07ceb20a994e9a62e6c.

- Ego Lite, Black Water, 1200 × 880: keyboard selection, eligible state and neutral denied state.
- Ego Lite, Black Water, 390 × 844: Chromium-emulated single-touch, eligible state and neutral denied state. No horizontal overflow.
- A synthetic encounter and synthetic eligibility transport were used for the browser check. No production sheets or identities appear. Local Auth/Firestore integration tests separately use synthetic accounts and the actual routes.
- For both widths, selecting/opening did not write a command. The eligible Defend control submitted the selected participant and exact revision. No scoped controls were offered for the denied sheet. The approved panel showed only one set of spend controls.
