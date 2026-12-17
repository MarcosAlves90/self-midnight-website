# #619 Glacial native frame proposal — inactive

Code: 49b77af904dbac86590322a7bea4193ecdc96463. Base 8ed9c624, with only
the Glacial delta after the Egypt fix. No user template/live activation.
Visual: real card surface at 1440/768/390/320, all same geometry, colors
tested, preserved focus/actionability and hidden treatment, and no
external browser requests or page overflow. Checked the 390px screenshot
visually. Real PNG: actual IdentityExportCard and captureElementAsPng
with fixture-only selector, 12 valid 640×896 PNG downloads for Modern,
Corsair and Glacial (desktop/mobile, portrait/fallback), transparent
Glacial outer facets and opaque interior probes, NP badge remains below
the shoulder. The production export route still does not render frames.
 
Stress: synthetic server fixture with 3/20/50/100 cards at 1440/390 widths,
13 requests for both frames at each count; zero external. Three warm
paired runs per count. Log pairs are [Modern ms, Glacial ms, Modern request
count, Glacial request count]. At 100 desktop the median was 656→641ms and
mobile 479→464ms, developer-server navigation to load, not production
performance or a stable bound; no broad performance certification.

Replay from this exact SHA in an isolated checkout: copy fixture.tsx to
src/app/qa-card-619/page.tsx, png-fixture.tsx to src/app/qa-card-619-png/page.tsx,
and stress-fixture.tsx to src/app/qa-card-619-stress/page.tsx. Start Next in
local mode with --webpack --hostname 127.0.0.1 --port 37621. Set
PLAYWRIGHT_DIR and SHARP_DIR to installed Node modules, CHROMIUM to the
local Chromium executable. Run review.cjs with output directory, then
png-proof.cjs with a separate output directory, and stress.cjs. Remove
temporary routes afterward. Use no real profiles or data.
