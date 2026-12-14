# Structured vehicles (#604)

The existing Inventory vehicle editor now offers a priced, opt-in
construction profile (version 1). Unversioned vehicles keep their prior
maneuvers, position, art and remote-control matching. Selecting a sample or
applying a migration preview only changes the draft. Saved snapshots and
registered campaign groups remain independent.

## Cost decisions

The [Deluxe Hero's Handbook (third edition)](https://greenroninstore.com/products/mutants-masterminds-deluxe-heros-handbook),
printed pp. 221–225 and its movement effects, is the reference. All values
below describe fictional game mechanics.

- Size cost starts at zero for Medium and increases one EP per category.
  Pay one EP for each rank of Strength and Toughness over that size baseline.
  Defense purchases remove the size penalty one rank at a time, up to zero.
  Defense is stored as a signed modifier, not the printed Defense score.
- Purchased terrestrial Speed is 1 EP/rank, Swimming is 1 EP/rank, Flight
  is 2 EP/rank. The most expensive eligible alternate movement effect is
  paid at full cost, adding 1 EP per extra mode; prices can also be added in
  full for independent modes. Stable tie order keeps a reorder from changing
  the quote. These are movements of the vehicle, not the operator's personal
  movement effects. A water effect loses two ranks when projecting map
  speed. V1 supports effective map speeds of rank 0–20; Swimming requires at
  least effect rank 2 for that reason. Space or special movement stays manual
  in older records; it is not certified in the structured builder.
- Optional paid features include Remote Control (existing owner and
  session authority); the alarm, navigation and hidden-compartment choices
  are costed but run by the GM if used. Do not create a new action or check
  from a descriptive note. Passenger seats are a Midnight convenience, not
  a universal number inferred from size. The existing narrow mounted
  Affliction game effect costs 1 EP/rank and retains its non-alternate,
  single ground mode and no-extra-features requirements. No new types of
  mounted effects or off-map flight rules are granted.
- The worked Medium example is reproducible at 10 EP: 0 size, +1 Strength,
  +3 Toughness, the baseline Defense, and Speed 6. Other examples remain
  diagnostic unless all paid features and rank interpretations are known.
  All 32 published vehicle ordinals and the original discrepancies remain in
  the [Chapter 7 matrix](chapter-7-capability-baseline.json). The builder
  does not overwrite book totals or silently normalize below-baseline values.

## Operation and funding

A new or changed structured vehicle needs a canonical Inventory quote; a
manual amount matching some but not all components does not certify it.
Readiness checks refuse a mismatched structured vehicle before creating a
combat snapshot or campaign registry entry. The original scope, operator
snapshot, selected mode, position rules and action consumption stay in the
existing Mesa action path. The map shows the effective speed, separately
from the purchased effect rank.

A vehicle alternate contributes 1 PE to the Inventory group only after its
full quoted cost is valid against the base. The separate choice of *alternate
movement effects inside a vehicle* is not an alternate vehicle or a
campaign contribution. A registered group's existing ledger continues to
own contribution changes. There are no duplicate PE deductions or implicit
changes to other players' copies when a dry run opens. To redo a registered
group's price, use its existing authorized campaign workflow rather than
overwriting a protected linked asset. Registered bases cannot receive new
alternates through the Inventory, and a price change cannot leave an
existing alternate more expensive than its unregistered base. Pricing
another Inventory item uses actual contributions on both the owner and
contributor sheets, without persisting the projected rows.

Migration is a preview, never a batch rewrite. For recognized legacy mode
labels, a legacy water speed is transformed to the purchased effect rank
that preserves the previous map distance. A legacy Remote Control label is
converted to the priced selection; other notes stay descriptive. Unknown
effects and invalid combinations produce a diagnostic instead of a guessed
cost. Closing the editor cancels a proposed migration without changing
the legacy version or images.
