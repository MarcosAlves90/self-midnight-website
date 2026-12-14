# Midnight #614 visual validation

Baseline main: d86dd6dee9fe61afd02fd91e3ca82013bf4ef115.
Candidate: 281aa6d39a85f03ead929799d88cc03bc70e1569.

Ego/Chromium rendered the local tabletop fixture with synthetic content only.
The harness simulates visualViewport changes while the layout viewport stays
fixed. The region below the strip is not a native keyboard, and these checks
do not certify Android or iOS selection handles or IME behavior.

- 19776-390-palette.png: before, 390 × 844.
- 390-edits-color-no-keyboard.png: after, 390 × 844, safe bottom.
- 390-edits-color-overlay.png: after, 390 × 844, 428 px visible height.
- 844-short-overlay.png: after rotation, 844 × 390, 248 px visible height.
- 1440-edit-context-anchored.png: desktop, anchored toolbar.
- 390-note-size.png: Post-it dimensions, independent from text styling.

The candidate also simulated a reduced visual viewport with vertical offset.
The bar ended 8 px above its visible edge, the field stayed clear of the
property panel, and the test observed zero writes until explicit save.

## Saffron focus follow-up

With the font-size select genuinely focused, switching by pointer to another
property, rotating from mobile to desktop, and returning to mobile each
restored focus to the original textarea with its backward range intact.
No writes happened in those transitions. The same scenario previously dropped
focus to document.body in all three transitions. The revised Ergo runner
asserts the focus, native range and zero writes, then verifies one explicit
save. The screenshot geometry is unchanged.
