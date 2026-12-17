# Egypt visual containment · final review evidence for #619 / #673

Exact reviewed code: bf789691f27d9fa98166b9711dec687da25b7a3e. This updates
the preliminary b23027c9 screenshots and PNG evidence. The shared visual
surface now clips both its decorative frame and the painted siblings. The
shoulder height caps above the power badge at export width. The outer
interactive article and its focus ring are not clipped.

- Chromium at 1440, 768, 390 and 320 CSS px: equal geometry to Modern,
  5:7 envelope, no overflow or external browser requests, existing heading,
  NP and hidden treatment. Every Egyptian-card fixture button remained
  focusable and actionable in the click hit test.
- Real IdentityExportCard + captureElementAsPng in the 1440 and 390 viewports:
  12 downloads decoded as nonblank 640×896 PNG. Checked fully transparent
  sampled pixels outside both shoulders and bottom corners, opaque interior
  samples, and measured the official badge above the fixture clip boundary.
  Four exact Egypt raster samples are in pngs/; all 12 measurements are in
  png-results.log. Fixture opts in to the same frame attribute, without
  activating it in the real renderer/persistence flow.

Replay from exact SHA in a disposable checkout: copy fixture.tsx to
src/app/qa-card-619/page.tsx and png-fixture.tsx to
src/app/qa-card-619-png/page.tsx. Serve Next in local mode at 127.0.0.1:37620.
Run each provided .cjs script with an output directory as its first
argument, PLAYWRIGHT_DIR and SHARP_DIR set to the installed Node modules
(sharp only needed for PNG decoding) and CHROMIUM to the executable.
Remove both temporary routes when finished. Production routes and release
gates are unchanged; browser/PNG validation is fictional and Chromium-only.
