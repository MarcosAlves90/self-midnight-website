# Headquarters construction (#605)

The fictional Headquarters editor follows the *Mutants & Masterminds Deluxe
Hero's Handbook*, printed pp. 226–231. A Small structure starts at 0 EP and
Toughness 6. Add 1 EP per size category or +2 Toughness; a smaller size
credits only this structure and the total stays non-negative. A Medium
structure with Toughness 10 and four standard installations costs 7 EP.

- Each listed standard installation is 1 EP. Communications uses the existing
  private in-game campaign channel, only when the GM explicitly selects it.
  Computer, Garage, Gym, Infirmary, Laboratory, Library, Living Space and Power
  System are priced reference entries, not automatic bonuses or permissions.
- The security system has a fictional Technology DC 20 at 1 EP, +5 per extra
  EP through DC 40. It does not simulate equipment or ways to bypass it. A
  Dual-Size structure buys the interior normally, then adds 1 EP for a smaller
  exterior. A Workshop can name a specialty without granting capabilities.
- Other installations, campaign-specific effects and unrecognized special
  ranks stay descriptive and GM-adjudicated. No real-world communication
  service, procedural security instructions, new access path or combat tool
  is provided. The nine published examples and uncertain totals remain in the
  [Chapter 7 matrix](chapter-7-capability-baseline.json). The editor does not
  certify a published total whose paid components it cannot represent.

## Saving, alternates and contributions

Existing unversioned records keep their saved cost and descriptions. The
migration preview recognizes a limited, auditable set of standard names and
refuses uncertain upgrades; applying it changes a draft, not the campaign.
The compact and 7 EP team examples are original drafts; they do not acquire
items. The private account sheet and authoritative Equipment quote are the same
sources used by Inventory.

A personal HQ can join a same-sheet **Sedes pessoais alternativas** group.
The existing group engine retains each full quote, charging the most expensive
and 1 EP per additional HQ. A shared HQ does not belong to an alternate group;
it must be independently funded. Linking a structured HQ in a campaign
freezes the asset's linked identity against ordinary item edits until the GM
unlinks it or uses the reconstruction flow.

The owner GM submits an exact split between distinct linked members. The
existing protected Equipment ledger charges each share once and checks each
sheet's available EP in the same transaction. Another member does not acquire
ownership or access by contributing. Personal (not shared) HQ linking uses a
zero-effect marker for write protection, so it does not override the alternate
group budget. A stale allocation or one that cannot be afforded commits
nothing. Returning to personal use restores its whole cost on the owner's
sheet. A contributor may still edit their own Inventory, but cannot delete
the funding sheet or leave the campaign until the GM removes the share.
Removing a member follows the same rule. If a historical contributor sheet
is already missing, the GM can rebalance or end the shared financing without
recreating that sheet. Reconstruction cannot silently keep a missing payer.
No separate database or application currency is involved.

## Reconstruction

The GM owner can replace the structure's typed design in the existing campaign
record with its stable asset ID, sheet, image, paid budget and grants. A
personal rebuild must fit within the original allowance; a shared rebuild
must match the exact funded total. The prior profile is retained alongside
historic channel generations; a new communications history starts, and a
retry from the previous generation cannot write into the new one. Canceling
the form makes no writes.
