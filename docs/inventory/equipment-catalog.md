# Equipment Catalog, version 1 (#603)

Inventory → **Catálogo de equipamentos**. This is a record of in-game
Equipment Points and templates, not a shop. The first batch uses original
Midnight descriptions, without reproducing book passages, layouts, art or
logos. Printed-page references point to Green Ronin's [Deluxe Hero's
Handbook, third edition](https://greenroninstore.com/products/mutants-masterminds-deluxe-heros-handbook).
The book title and page reference identify the source; they do not imply
publisher endorsement.

## Source reconciliation and release decisions

The existing [Chapter 7 matrix](chapter-7-capability-baseline.json) remains
the complete row-level diagnostic index. The references below do not replace
its published and reconstructed game values or exception evidence.

| Printed page(s) | Row-level tracker | Version 1 decision |
| --- | --- | --- |
| 213–216 | Core rules, general gear, electronics, observation, survival and utility examples | Original templates with original descriptions; the 25 EP worked utility example links to the existing alternate-item group editor, never a catalog purchase. |
| 217 | closeGear, all 13 ordinals | No direct table import in this batch. Ordinals 4, 5, 10 and 13 retain unresolved reconstructed totals. Equipment built from scratch still uses the existing editor. |
| 219 | rangedGear, all 20 ordinals | Existing preset at ordinal 2 retained exactly. The training profile is an original template using the shared Damage resolver, not a new Handbook row. Ordinals 6, 13, 14, 16 and 17 retain their prior unresolved breakdowns. |
| 220 | areaGear, all 7 ordinals | Restricted non-acquirable reference. Ordinals 2–5 retain unresolved breakdowns; no automated attack is added. |
| 221 | protectionGear, all 9 ordinals | Existing presets at ordinals 1–2, unchanged. Ordinals 3–4 and 7–9 have source-verified values and share existing Protection or active-defense profiles. Ordinal 6 is visible only as a GM-assisted reference (3 published EP, reconstruction unresolved); ordinal 5 remains a tracked pending exception. |
| 222–225 | vehicles, all 32 reference IDs | Link to the established vehicle builder. Printed mismatches and paid loadouts remain in #604, never copied into an incomplete template. |
| 226–231 | headquarters, all 9 reference IDs | Link to the established headquarters builder. Missing conditional features and reconstruction remain in #605. |
| 231–233 | Constructs, outside the ordinary Equipment catalog | The existing construct audit stays separate. |

For each template, the detail panel distinguishes a published or original
reference cost, the value recalculated by the shared equipment engine, and
no automatic calculation. A mismatched value is not offered for acquisition.
GM-required templates cannot be acquired or copied from the catalog.
Catalog assistance does not grant a check, vision, gear availability, or
passive effect by text alone.

## Saving and customizing

Owners may open a new editable copy, then review and save through the same
versioned Inventory flow. Copying never saves automatically. The existing
legacy model can be kept or explicitly converted to an editable custom
profile. A copy's name, description, calculated price, media and profile
can change without altering the catalog. A new calculable copy requires a
confirmed canonical quote and sufficient Equipment Points, including after
customization. Legacy manual editing stays available independently.

The trusted Inventory write stores the stable catalog ID and version in a
protected character receipt. Sheet reads attach that receipt to a matching
owned item; ordinary sheet writes cannot assign or erase the receipt and a
client-supplied nested label is ignored. Older clients can edit existing items
without erasing lineage. Lineage cannot bypass campaign, readiness, PP/EP or
Power Level decisions.

Catalog rollback changes what is offered, not the stored items or prices.
A previously copied item continues to use the existing session rules. Older
unlabeled presets remain recognizable without rewriting any historic sheet.

For a hosted release, publish the accompanying Firestore rules before the
web UI. Existing items have no new field to backfill. This order protects
the lineage receipt during mixed-version client use.
