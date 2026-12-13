# Alternate Equipment groups

## Price and membership

A group is a versioned inventory choice among existing Equipment IDs from one
sheet. The ordinary item's acquisition price and identity stay unchanged.
The budget derives the highest certified full price plus 1 PE per extra eligible
member. With costs 8, 6 and 4 PE, the group spends 10 PE. The highest-priced
member is the pricing base; if several tie, the user may choose between them.
Group members cannot also belong to another group. An item with unconfirmed
pricing or unsupported effects is not eligible.

The owner confirms the preview in Inventory. The server recomputes membership
and both quoted totals in the same versioned transaction, with replay protection.
Removing a member restores its ordinary price and leaves its ID, cover and
references intact. An edited group with an unavailable or invalid canonical
record does not grant a discount or affect combat. Admission certifies a group
against the complete source sheet before omitting non-equipment rows from the
Mesa snapshot. Pricing changes are not silently pushed into an active scene.

## Using a group in the Mesa

The GM first prepares a group by readying an eligible option. Only one option
can supply effects. On the appropriate linked sheet's turn, use the existing
free-action rules to switch once per group per turn. This spends no Hero Point
and does not allow an independent draw to bypass the switch. On-hand,
damage, ammunition and other availability checks still apply. For modes of
one physical item, a damaged or unavailable mode disables the shared item;
a collection of separate items does not share their damage.

This uses the ordinary typed equipment capabilities, cost proofs and defense/
Damage consumers. It is not a Power Point array or a deployment mechanism.
Existing alternate vehicles are visible as a compatibility view but use their
existing deployment, records and campaign financing without a migration write.
Headquarters alternatives remain outside handheld switching.

Rules basis: _Mutants & Masterminds Deluxe Hero's Handbook_, 3e, pp. 188–190
(Alternate Effect), 215–216 (Equipment and Utility Belt), 223 and 230 (vehicle
and headquarters specialties). Recognized profiles, the GM's initial
preparation, and the existing-vs-future scene boundary are Midnight policies.

## Verification

- Unit tests cover canonical 8/6/4 pricing, fail-closed groups, mixed active
  defenses and attacks, preparation, per-turn switching, and shared damage.
- Isolated synthetic Auth/Firestore covers owner-only group writes, repricing,
  reference-preserving member removal, stale confirmation, atomic concurrency,
  replay, legacy vehicle records, and the actual versioned Mesa switch.
- The Inventory Ego fixture verifies preview, repricing, cancellation, reload,
  and the real Mesa switch control at desktop/mobile widths. The browser uses
  synthetic fixture transport and is not a production permission test.
