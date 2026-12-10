# PR #487: Skills table visual QA

- Baseline: c4dc5293e7a27262bba62cee2ab286993ce03f99.
- Candidate: d76604274ac8b98c3ebc8b91cd93f354676a0fdb.
- Environment: Edge on RedSprite, synthetic characters, isolated browser profiles. This builds the real SkillsList and SkillCard with project CSS and synthetic local providers. It does not exercise hosted authentication or the complete Next Status route.
- Viewports: 320x800, 390x844, 768x900, 1440x900 CSS pixels.
- Ordinary rows measured 56.5 px before and 49 px after in view and edit mode; roll hit target remains 44 px and edit input remains 40 px. Measurement JSONs retain viewport and control sizes.
- The long accented title and an unbroken synthetic title elided at both phone widths. Touch and keyboard disclosed the full title; Escape restored focus. No page or table scroll-width overflow. A visual inspection confirmed numeric column alignment before/after for the compact rows and footer.
- 7 ranks, 4 other modifiers and 11 combined, independent of nonzero Intelligence, while ignoring a template. A no-match search preserves the whole-sheet sum. Invalid precision drafts preserve 11; an accepted edit changes it to 15 after reload in this fixture. Switching to a second fixture displays -1. No browser runtime errors were observed in this fixture.
