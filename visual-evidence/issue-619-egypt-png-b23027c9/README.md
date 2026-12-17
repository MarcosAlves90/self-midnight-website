# #619 · Real PNG renderer from the existing identity export card

Chromium at 1440 and 390 CSS pixels. Each of the twelve downloaded files
was decoded via Sharp and is a nonblank 640×896 PNG. Fictitious identity
(long hero name, civil name, NP 99, fixed imagePosition 35), with the
existing synthetic portrait and with its absence. The DOM uses the actual
IdentityExportCard and production captureElementAsPng({ pixelRatio: 2 });
no buttons, links, inputs or forms are inside the captured node. Zero
external browser requests. The Egypt and Corsair art materially differs
from Modern in exported pixels (script thresholds and outputs included).

Production still does not forward an approved appearance to the export
component. The isolated test opts in to the exact preview-frame attribute
on the real export surface so the existing CSS is evaluated and rasterized.
This verifies renderability, not active gallery/editor/export wiring,
ownership, real portraits, Safari or Firefox. No production route is added.

Replay at b23027c9 in a disposable checkout: copy png-fixture.tsx as
src/app/qa-card-619-png/page.tsx and serve local development at
127.0.0.1:37620. Run png-proof.cjs with PLAYWRIGHT_DIR and SHARP_DIR pointing to
those installed Node modules, CHROMIUM pointing to the local Chromium
executable, and an empty writable directory as the first argument. Remove
the fixture afterward.
