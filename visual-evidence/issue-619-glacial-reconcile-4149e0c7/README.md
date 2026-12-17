# Glacial art proposal · exact current-main reconciliation

Reconciled feature head: 4149e0c759f9a8419dee69cfeb98f68669f22a52.
Base: 572e4a44f1462b18074863bc66796f9f1e852399. Prior proposal:
49b77af904dbac86590322a7bea4193ecdc96463. Both base-relative feature
diffs have stable patch ID 8d7380996b930a52bc5f930889038a333ec6be65.

Fictitious Chromium visuals at 1440/768/390/320 preserved the 5:7 envelope,
visible heading, official NP, hidden rail, focusable/actionable controls
and zero external browser requests. The 12 actual fixture PNG downloads
through the real capture pipeline at 1440/390 were again valid 640×896,
with transparent outside facet pixels and badge-safe top geometry. **All
12 PNG files are byte-identical to the prior reviewed fixture**; the new
SHA-256 log identifies them. Prior raster samples and 3/20/50/100-card
stress replay are retained in the [original evidence](https://github.com/MarcosAlves90/self-midnight-website/tree/88c83dd476739e7c4a61d2faf7e729bf586bd55a/visual-evidence/issue-619-glacial-proposal-49b77af9).

Node 20 lint, type check and focused appearance/reader regression tests:
31 passed, one configured local-emulator test skipped. The temporary
routes were removed; no live appearance/authoring changes deployed.

Replay: copy fixture.tsx into src/app/qa-card-619/page.tsx and
png-fixture.tsx into src/app/qa-card-619-png/page.tsx in a disposable
checkout at the exact tested head. Start Next.js local mode with
--webpack --hostname 127.0.0.1 --port 37623. Run review.cjs then png-proof.cjs
with an output directory and PLAYWRIGHT_DIR, SHARP_DIR and CHROMIUM set to
the installed modules/executable. Remove the temporary routes afterward.
