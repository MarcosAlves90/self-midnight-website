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
| Multi-tool                  | For an eligible Technology repair, a ready and intact tool can change the existing missing-tools penalty from −5 to −2 only when the GM deems it suitable. The console explains that choice; it does not roll or auto-authorize a repair. | Handbook p. 216; priced as one Feature in Midnight using pp. 111, 215    |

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
