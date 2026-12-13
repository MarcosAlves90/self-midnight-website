# Canonical asset checkouts (#598)

The character sheet stays the source of power effects and point debits. A
Device's link points at a same-sheet root, including the root of a flat
Alternate Effect array. It does not debit PP a second time. Equipment consumes
the **five Equipment Points (PE) per Equipment rank** pool.

## Pricing contract

- A supported Equipment preset is identified from its whole typed profile;
  its proposed price does not participate in identification. Currently only
  the three already implemented session presets qualify. No generic profile
  is certified by adding a preset tag.
- A new canonical Device quote derives gross and net PP from the sheet power
  engine. One root or one flat array is required. Its valid root-level
  Removable modifier is applied once, counting array fees first. A competing
  root/alternate claim, ambiguous modifier, invalid stored rate or unsupported
  priced option is not a zero-point purchase. The current canonical path will
  not certify custom effective Action, Range or Duration values over the
  catalog definitions merely because a base rate matches. Existing altered
  profiles remain manual until that pricing combination is supported. For example, normal Removable
  derives 98 → 78 PP; 5 → 4 without Indestructible or 5 → 5 with it.
- A group of separate power roots has no assumed rounding/allocation rule in
  this slice. A conflicting, unsupported or previously unfunded record stays
  readable and manually priced unless the user explicitly adopts a valid
  quote. Devices still use existing runtime lifecycle and Mesa gating.
- Owner or permitted Inventory access is still checked separately. A checkout
  that accepts a new/replacement power is owner-only. The browser cannot
  submit its own effect/modifier definitions; the narrow wire contract
  accepts catalog IDs and allowed choices. Auth, overflows and ability/PL
  projections have distinct outcomes.

## Change, retry and legacy handling

Inventory displays the proposed amount alongside the entered amount. The
**Aplicar custo calculado** control is off by default. Checking it uses the
derived quote when saving; cancelling, rejecting a quote or reading a legacy
record never reprices it. The backend recomputes from its current same-sheet
snapshot; inconsistent quote/price, unavailable catalog/profile, invalid
link, insufficient budget or stale version cannot create a partial purchase.

Canonical writes add the asset and any permitted power change in the same
existing versioned Firestore transaction that protects inventory media. An
operation ID is bound to the verified actor and a fingerprint of the
normalized request plus base version. The 32 most recent receipts make
identical retry idempotent and reject reuse for a different request.
Authorization/erasure locks are checked before replay; normal updates preserve
server-created receipts and do not reset the sheet revision. A receipt reports its committed revision and, if
replayed later, the current sheet revision for safe reload. The browser never
makes a version or receipt authoritative. For ordinary app edits, removing a
linked power or adding a missing/competing link is rejected without
retroactively blocking the same unrelated legacy discrepancy. Cost changes
provide dependency feedback without changing stored prices. Existing frozen
encounter snapshots are not rewritten.

Legacy/direct administrative edits outside these supported routes do not
inherit a certification. There is no automatic migration or production
scan. The dry-run comparison returns stored and expected cost, or a clear
manual/narrative/unsupported diagnosis, and never modifies assets, links or
media. The current portable import/export remaps links through its existing
IDs. Do not run blanket migrations or publish user data. Roll back the new
editor/checkout independently; the ordinary sheet model and prior balances
remain readable, and server-managed receipts are not copied to exports.

## Verification

The focused suites cover EP/PP and PL, array limits, altered prices and
modifiers, ownership, versioned writes/retries, simulated transaction
interruption, compatibility/transfer, and protected Firestore receipts.
The isolated Ego fixture uses the real Inventory UI and synthetic transport.
Desktop and mobile demonstrate an entered 7 PP untouched until confirmation,
then a 4 PP quote and one persisted request; reload retains 4 PP. It is not a
production account or a live-browser proof of server authorization. Run the
real local Firestore rules suite separately for the actor/transaction checks.

[Pinned synthetic Ego captures and assertion rows](https://github.com/MarcosAlves90/self-midnight-website/tree/f4f3e6a38bd37084519d373a56ef4f24e2fe9e1f/visual-evidence/issue-598).
