# #673 — Egyptian solar disk separation

Exact local evidence for 676bece3bd12cf973835e5ee0acf9621250cce87, one CSS
change on top of bf789691 with no live registry/editor/storage activation.
The lower solar disk is smaller and lowered to the 86% art field. The
soft relief rings remain decorative; the bright disk no longer overlaps
or touches the fallback mask.

Measured from the entire SVG mask bounding box to the first solid gold
pixel: 6.7 CSS px in the 320 viewport and 11.3 CSS px at 390; 23.8 CSS px
at 768 and 1440. In each actual 640×896 export, the first gold pixel is
87.3 raster pixels below its SVG bounding box. This is conservative: the
painted shape within the SVG leaves additional visible space. The 320 and
390 screenshots and actual PNG were inspected. All real PNG downloads
(Modern, Corsair, Egypt × portrait/fallback × desktop/390/320) are nonblank
640×896 with protected title, NP and frame probes intact. No external
requests, layout overflow, or changes in tested controls/geometry.

Fixtures are Chromium-only with synthetic identity; no live approval,
end-to-end production integration, or other browsers are implied.

Replay: in an isolated checkout at the exact SHA, copy fixture.tsx to
src/app/qa-card-619/page.tsx and png-fixture.tsx to
src/app/qa-card-619-png/page.tsx. Start Next.js in local mode on
127.0.0.1:37622 and run the included review.cjs and png-proof.cjs with a
writable output directory and environment variables PLAYWRIGHT_DIR,
SHARP_DIR and CHROMIUM pointing to their installed locations. Delete the
temporary routes afterward.
