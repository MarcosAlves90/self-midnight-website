# Midnight #617 Status tables

Baseline: be3465a34e4570e57ec9f340a50543ddcc1d053b. Candidate: 7421a8cb64678313b3f3666737f269d11a9ba690.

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
