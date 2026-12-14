# Midnight #617 Status tables

Baseline: be3465a34e4570e57ec9f340a50543ddcc1d053b. Initial candidate: 7421a8cb64678313b3f3666737f269d11a9ba690.

Synthetic local-mode sheet; no production state. Tested in the product's
supported dark theme. Ego Chromium widths: 1440, 768, 390 and 320 px.
Gecko: 1440 and 320 px, including a negative modified value.
No physical mobile or screen-reader session.

- The computed header tint and outer corner radius match the existing
  Skills footer. The Advantages sticky areas keep opaque backing.
- All eight computed skill accents match AttributeCard; each Defense
  matches its linked ability. Advantages has no line or tint.
- The signed two-/three-character totals at 320 px stay on one line;
  ±9999 manual inputs produce centered totals over at most two lines
  with the marker separately inside the cell. The test measured glyph
  geometry, not the outer button. No horizontal overflow in the fixtures.
- The lead line, distinct Toughness info and real warnings remain.
  The 50-advantage viewport retains pinned header/footer while scrolling.

## Saffron follow-up: negative skill ranks

Final candidate: 08160760b23a96f958803a67490deb9fc7405535.

At 390 px a short negative read-only rank moved right by 8 px when sharing
one flex line with the warning. A separate warning row now leaves the rank
and editable input centered independently without changing the warning or
negative-value semantics. The recorded Ego four-width run checks negative
short and long values and zero, view and edit, warning bounds, and the
editable field description. Gecko independently checks the negative rank
at 1440 and 320 px. No physical mobile or screen-reader claim.
