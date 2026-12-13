# Certified operational equipment

The same typed descriptors drive the Inventory quote and the frozen Mesa
capability resolver. A recognized profile with an incorrect charge remains
assisted; opening or editing an older item does not silently reprice it.
Readiness and lifecycle continue to belong to the current session and GM
workflow. For new capabilities the admission snapshot verifies the Equipment
allowance; manual prices, overspent sheets or legacy snapshots without this
proof do not activate custom gear. Only gross stored prices enter this check; projection-only campaign share
fields cannot lower the amount at admission. Campaign vehicle financing and
its independent ledger remain unchanged. The three prior presets remain compatible.
Those changes do not alter the purchased inventory. New GM controls
include the observed encounter revision; an obsolete revision is refused.

## Supported subset

| Profile                     | Effect in the Mesa                                                                                                                                                                                                                        | Basis                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Close or Ranged Damage      | Uses the existing Damage pipeline, range, action economy, resistance and Power Level checks. A widened critical range is a paid trait, not an automatic hit.                                                                              | Handbook pp. 24–26, 216–218                                              |
| Strength-based Close Damage | Adds projected Strength once. Above the item's declared fictional Toughness, no automatic attack is offered; the GM decides exertion and whether to record breakage.                                                                      | Handbook p. 216; assisted handling is a Midnight choice                  |
| Unconditional armor         | Uses the stronger Protection source, with that source's Impervious; when Protection ties, prefer the more Impervious source.                                                                                                              | Handbook pp. 214, 220–221                                                |
| Shield                      | Applies the larger of the shield and the overlapping enhanced active defense. It does not affect Dodge resistance. Armor is selected first; the shield applies only if the resulting active defenses and Toughness respect PL.            | Handbook pp. 24–26, 214, 220–221; PL conflict order is a Midnight choice |
| Multi-tool                  | For an eligible Technology repair, a ready and intact tool can change the existing missing-tools penalty from −5 to −2 only when the GM deems it suitable. The console explains that choice; the GM explicitly starts a Technology roll. | Handbook p. 216; priced as one Feature in Midnight using pp. 111, 215    |

Free text is metadata, not a source of effects. Linked and conditional gear
effects, unsupported Strength-based Ranged Damage, and other unrecognized
items remain GM-assisted. Devices use the existing linked-power and lifecycle
checks rather than qualifying as ordinary equipment. No entries are converted
to new profiles automatically. Only the existing narrative-depletion preset
keeps the manual ammunition controls.

## Reproduction

- Run the relevant capability, defense, Damage, repair and encounter route tests.
- The opt-in synthetic Auth/Firestore integration in
  `src/app/api/encounters/scope-515-emulator.test.ts` covers readied/stale/damaged
  state and a separate authenticated read. Use only the declared demo project
  and loopback emulator hosts; supply a generated, disposable Admin test key.
- The synthetic Inventory page can use the existing TLS Vite fixture. Run
  `ego-browser nodejs < tools/benchmarks/inventory-browser/operational-profiles-ego.mjs`
  in a disposable space to check desktop, mobile and 320 px. It uses the real
  Inventory UI with synthetic transport, not user sheets or production data.

## A scene's item availability and repair

- A purchased item remains on its sheet; the current table can separately make
  it ready, stow it, mark a certified option inactive, apply damage or register
  narrative depletion. The inventory's optional **Consultar estado em cena**
  reads only a matched owned token in a selected active table. It never writes to
  the sheet or makes an unadmitted item operational.
- A GM can approve an eligible item on hand for the scene for one Hero Point.
  Denial does not charge; an existing grant or already-ready item cannot charge
  again. Closing the scene's temporary equipment effects clears that
  availability, its temporary ready and stowed states, active jury rigs and Device loans; it
  does not end combat, change ownership or refund the spent point.
- A certified weapon with only circumstance damage keeps its Damage action
  with a cumulative penalty on its Damage and weapon Disarm attack checks. A lost required feature,
  an untyped unusable outcome or a lost/destroyed item disables automated use.
  Spare independent items in an Alternate Equipment group retain their own
  damage; alternate modes of the same physical item share its damage.
- The GM chooses build DC, build time and tools for Technology. Standard
  repair is resolved outside live combat when the GM confirms the required
  narrative time has elapsed. A jury rig takes a Standard Action during the
  actor's turn in combat and patches one selected damage effect until scene
  end. Failure does not repair. Historical or off-screen GM adjudications
  remain a separate explicitly manual option. These adapt the Handbook
  Technology repair rules (printed pp. 126–128 / equipment damage pp. 213–214)
  to the existing Midnight scene flow.
- Automatic Device lending is deliberately narrow: one canonically priced,
  unconditional, permanent Protection effect, optionally with whole-device
  Removable. Two visible, positioned linked sheets and GM authorization are
  required. The original effect is suppressed on the lender; the borrower
  uses the stronger eligible protection only, checked against their current
  Power Level. The loan stores a scene snapshot, not a copy of a sheet power.
  Return, removal of either token, Device loss or the end of the scene stops
  the loan. The source stays addressable for loss and return even when the
  owner removes it from their current inventory. Recovery restores the
  owner's availability, not a former loan. A borrower can see this
  temporary scene entry even with an otherwise empty inventory.
  Arrays, conditional effects, multi-power Devices and additional modifiers
  retain GM adjudication rather than automatic borrowing.
