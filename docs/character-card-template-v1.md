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
