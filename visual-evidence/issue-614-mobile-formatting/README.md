# Midnight #614 visual validation

Baseline main: . Candidate: .
Ego/Chromium, local tabletop fixture with synthetic content only.
The keyboard overlay simulates visualViewport in the harness while the layout
viewport remains unchanged. The region below it is not a native keyboard, and
these tests do not certify Android or iOS selection handles or IME behavior.

- : before, 390 × 844.
- : after, 390 × 844, safe bottom.
- : after, 390 × 844, 428 px visible height.
- : after rotation, 844 × 390, 248 px visible height.
- : desktop, one shared editor and anchored toolbar.
- : Post-it dimension control independent from text styling.

The candidate simulated an overlapping viewport with vertical offset as well.
The bar ended 8 px above the simulated visible edge, the field stayed clear of
the property panel, and the test observed zero writes until explicit save.
