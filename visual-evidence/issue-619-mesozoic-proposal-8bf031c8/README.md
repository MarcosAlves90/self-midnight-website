# Mesozoico native frame review draft — not active

Exact code: 8bf031c8d182efc5346c12fe6e6b23dd21318143. Base: 438ce41309397517109cfb3bbf5adf187ddd8478.
Amber sediment, an olive foliage trace and lower abstract fossil inclusion;
no humans, tools, lettering or new images. Main's existing Egypt and
Glacial CSS and the pilot registry are unchanged.

Chromium fictional cards at 1440/768/390/320 CSS px: Modern vs Mesozoico,
portraits and fallback, long names, NP, hidden treatment and custom accent.
Unchanged heading/action geometry, same 5:7 footprint, reachable and
actionable controls, no horizontal overflow and zero external requests.
Twelve actual identity-export PNG captures at 1440 and 390 CSS viewport
through the existing capture pipeline with a trusted fixture-only
selector: nonblank 640×896, transparent sampled outside corners and the
existing official badge within the upper safe zone. Inspected real
390 fallback PNG and the 320/390 screenshots; the offset inclusion stays
visibly separate from the mask.

Replay: copy fixture.tsx as src/app/qa-card-619/page.tsx and png-fixture.tsx
as src/app/qa-card-619-png/page.tsx in a disposable checkout of the exact
SHA. Start local Next.js at 127.0.0.1:37625. Run review.cjs then png-proof.cjs
with output directory and PLAYWRIGHT_DIR, SHARP_DIR and CHROMIUM values
pointing to installed modules/executable. Delete the temporary routes
afterwards. This is not production acceptance, other-browser coverage or
final art approval.
