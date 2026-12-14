# Complications authoring (#631)

The catalog keeps the pre-existing 28 persisted labels and their order within
the two groups. Its descriptions are original Portuguese writing aids. Examples
are fictional prompts, not official text or rules. The two responsibility
labels retain distinct meanings: a reason to use one's powers and an outside
obligation that can collide with a mission.

Content cross-check: Green Ronin's third-edition system reference text as
reproduced in [d20HeroSRD, Character Creation](https://www.d20herosrd.com/character-creation),
sections Motivation and Other Complications. Corroborating publisher example:
[Faith, Complications, p. 1](https://greenronin.com/wp-content/uploads/2024/02/VA_Heroes_Faith-compressed.pdf#page=1).
The Deluxe Hero's Handbook PDF and its printed page numbers weren't locally
available for direct verification; the HTML reference has no corresponding
printed page numbers. Display strings and local in-app descriptions are not
claims that all catalog labels are separate, mandatory rule categories.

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
