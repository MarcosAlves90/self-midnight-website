# Standalone appearance contract (MCF v1)

This slice establishes a pure decoder. It does not add controls, saved
appearance data, artwork, a renderer, or a permission change. See the
appearance audit for the remaining delivery gates.

`parseCardTemplate(text)` accepts a JSON document and returns either a newly
constructed template or one diagnostic with a stable code and a path.
Invalid text is never rendered. Whitespace is ordinary JSON whitespace.
Properties are unique per object, including escaped spellings of the same
key. Member ordering does not change meaning. Start with the 16 KiB input cap
and a maximum of 8 nested objects/lists; then validate the closed schema.
Do not silently remove unknown fields. Unsupported versions fail explicitly.

Use the 13 stable native IDs, the enumerated layout and portrait options,
and one of the favorite/preset/custom accent modes. Explicit colors are
6-digit hex and normalized to uppercase. Name length is measured in Unicode
code points after trimming. Bounds are 24 ornaments with at most 4 gradients.
Geometry is finite and expressed as percentages of the permitted rendering
region, not raw CSS coordinates; zero-size geometry and overhang are invalid.
These geometric checks alone do not enforce protected content. A later
renderer must clip the entire inert decorative region, behind trusted
identity and action layers. No template string is interpreted as layout code.

Do not reuse this document as a sheet or pack payload. The later save boundary
must validate independently and preserve ownership, scope, version and
unrelated saved fields. Existing modern appearance must remain the fallback
for absent or unsupported data. Do not silently clear unreadable saved data.

## Native frame pilot

The Corsair native pilot is an opt-in development preview of the real shared
`CharacterCardSurface`. It does not wire templates to production reads or
make any saved data eligible for a frame. Existing cards do not pass the
pilot prop, and explicit modern preview produces their identical markup.
The nautical plan lines, rope edge and bronze/timber surfaces use fixed CSS
without an asset fetch. Heading, NP, photo/fallback, footer action and
trusted hidden treatment remain in the shared host. No new artwork is
approved by this change.

To reproduce locally in a **disposable** checkout, copy
`tools/benchmarks/page-loading/fixtures/character-card-pilot.tsx` to temporary
`src/app/qa-card-619/page.tsx`, start the server with
`NEXT_PUBLIC_LOCAL_MODE=true` bound to loopback, and pass
`cardPilotOptions={port,name,evidence}` to the Ego pilot benchmark. Remove
the temporary route before building, committing or publishing. The fixture
uses fictional sheets only. At 1440, 768, 390 and 320 px the pilot and modern
had identical 5:7 geometry, heading and action bounds, and the same trusted
hidden accent. The decoration was distinct. This is not the final art
approval or PNG/portrait/browser certification.

## Owner storage foundation

This slice reserves the appearance field from regular character saves,
patches and portable packs without changing other forward-compatible data.
The hosted API uses the signed account identity and a strong sheet-generation and version
precondition for an explicit save/reset. It checks the account erasure
fence in the transaction, validates bounded UTF-8, and updates the sheet
revision together with the private canonical template. The template is not
embedded in the broadly readable sheet. Generic owner and administrator
clients cannot access the private collection directly.

The owner-only batch returns an opaque edit tag even when a sheet has no
template. Pass it as If-Match on save/reset; an expired tag cannot mutate
a replacement sheet at the same numeric revision. The batch reads at most 24 requested IDs using two bounded
queries, not one request per card. An appearance must match the current
Firestore document creation generation. A deleted or recreated sheet
cannot pick up a leftover template; this also applies to a malformed or
future saved version. A template for a deleted sheet is inaccessible
through the batch, and account erasure removes the private namespace.
There is no new sheet-delete workflow or cross-account appearance reader
in this slice. The existing scoped Local Mode repository uses the same
validation and version rules and projects only normalized data. Local Mode does
not use the hosted tag. Its editor revision includes a local epoch that
rotates on full saves and new sheets, including recreation at the same
ID. Existing sheets remain readable with a legacy epoch and no migration.
This fences separate appearance edits without changing old generic
full-save version numbering.

Hosted transport and local storage behavior were exercised with fictional
sheets and demo Firestore. No actual card is wired to author or render
these templates yet. Before client integration, verify access transitions,
visibility of shared sheets, deletion lifecycle and caching at gallery
scale. Do not read through a generic administrator collection or create a
per-card network request.


## Isolated preview and standalone files

The unmounted authoring pilot supports the Modern and Corsair presentations.
It accepts JSON text or one UTF-8 file at a time. The file size is checked
before reading and against the resulting bytes; malformed UTF-8 is rejected
rather than repaired. A rejected or abandoned import leaves the current draft
unchanged, and neither import nor download is a save. Download emits only the
normalized template JSON and does not reuse the character pack format.

The copyable authoring prompt uses fictional data and documents the current
pilot frames. It does not send a model request or interpolate names, portraits,
or identifiers. The standalone format and appearance files are not a way to
change a sheet, its visibility, or its export permissions. This preview is not
an approved release of all artwork, nor does it establish production gallery
or PNG parity.
