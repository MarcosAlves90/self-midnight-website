# Complications authoring (#631)

The catalog keeps the pre-existing 28 persisted labels and their order within
the two groups. Its descriptions are original Portuguese writing aids. Examples
are fictional prompts, not official text or rules. The two responsibility
labels retain distinct meanings: a reason to use one's powers and an outside
obligation that can collide with a mission.

Checked against Steve Kenson, *Mutants & Masterminds Deluxe Hero’s Handbook*,
third edition (Green Ronin, 2013). Chapter 2, “Secret Origins,” covers the eight
motivations on printed p. 27 and the twenty other examples on printed
pp. 28–29 (eleven and nine, respectively). These are PDF pages 28–30 in the
consulted edition. The Hero Point guidance was also checked against
“Earning Hero Points,” printed p. 21 (PDF page 22). The Handbook describes
complications as story obstacles and calls for at least two, including a
motivation; the app’s distinct-entry approval check is separate from the
Gamemaster’s in-play award.

All legacy display labels map to the Handbook examples. In particular,
“Irritação” corresponds to Temper (p. 29); the two “Responsabilidade” labels
correspond to Motivation (p. 27) and outside obligations (p. 29), respectively.
An accident can be caused or suffered (p. 28), not just a side effect of using
powers. No copied rule paragraphs or mandatory new categories are included.

The existing card shell, Tip, NativeSelect, Button, muted input treatment from
IdentityField/HistorySection and shared Textarea stay in use. The history
field's tall minimum is intentionally not reused. The textarea is controlled
without debounce and submits only through the explicit button. The native
details disclosure starts closed and resets when type or edit target changes.
The existing evaluator owns approval counts and missing reasons; the one
announcement remains in the upper banner. The app's sheet approval is not a
new game reward or adjudication rule.

Catalog guidance is presentation-only. The existing identity action still
persists only id, name and description, and imported free-form labels remain
editable. No changes to authorization, rules, schema, or encounter actions.

Editing uses the original same-ID row group as a snapshot. If the current
sheet removes, changes or reorders that group before submission, the draft
stays readable but cannot be applied to a different row. Switching sheets
remounts the authoring section, so the old draft cannot be submitted to the
new sheet.
