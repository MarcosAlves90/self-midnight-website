# Chapter 7 equipment and Device baseline (#597)

**Baseline:** `e6b908de49ef10b76d75fe1411f6906ba7090a79`. This is a characterization
and test slice, not a catalog release or a new rules engine. Update this baseline
in #598–#608 as their boundaries are actually verified.

## Authority and certification

- **Rules:** Steve Kenson, [*Mutants & Masterminds Deluxe Hero’s Handbook*](https://greenroninstore.com/products/mutants-masterminds-deluxe-heros-handbook), Green Ronin, third edition. References are to the **printed** page, not the PDF viewer page (in the checked copy, add one). Cross-check Equipment and power-level limits at pp. 24–26, Alternate Effect at pp. 127–129, Removable at pp. 201–202, and vehicle collisions via p. 224's combat cross-reference.
- **Platform:** identifiers, declaration and write gates, actual routes, UI availability, existing game execution and backward compatibility are documented separately from the book.
- **GM:** campaign restrictions, permission to acquire restricted gear, short-term loans/use, feature interpretation, unusual combinations and missing cost particulars are rulings, never silent automatic grants.
- **Evidence:** *automatic* requires positive and negative proof at the relevant editor, schema, authoritative validation, PP/EP/PL accounting, sheet projection, command, lifecycle, persistence and authorization boundaries. A schema passing a unit test cannot certify combat. No broad row is automatically certified by this audit. A partial row may name an individually verified function or fixture without certifying its whole category.

The [machine-readable matrix](chapter-7-capability-baseline.json) maps all
52 issue-trace IDs, all 25 audit case IDs, source paths, boundary owners, and
missing evidence. The audit case labels are operational descriptions recovered
from the parent and child tickets, not verbatim text from the original triage
report. Empty boundary arrays mean not established here, not a claim that no
other implementation exists.

## Printed page and table index

| Printed page | Source scope and normal form | Pricing/coverage decision |
| --- | --- | --- |
| 209 | Device versus Equipment; persistent owner, temporary holder, linked effect and descriptor | Device uses PP; Equipment uses EP. Name or technology/magic descriptor does not determine the funding route. |
| 210 | Temporary Device access, permanent replacement, suits, costumes and ordinary/extraordinary protections | Zero-cost descriptors are not purchased effects. Only modeled capabilities should project onto the sheet. |
| 211 | Enhanced equipment cases; invention design, construction and use | Model the recipe's PP independently from temporary use. The design and construction checks use DC 10 + recipe PP, with stage prerequisites. |
| 212 | Jury-rig, mishaps, rituals and ordinary property | Different time/check paths; a temporary project is not a Device purchase or EP asset. Ordinary property and playable purchased capabilities are distinct. |
| 213 | Equipment cost, alternate options, on-hand, restricted, damage/repair, charges variant | 5 EP per Equipment rank. Highest-cost group member funded in full; applicable alternate option ordinarily costs one additional EP. Consumable tracking is a table decision. |
| 214 | Availability, loss, bonus stacking, no Extra Effort; start of general equipment | Do not add overlapping equipment bonuses by default or reuse permanent power options blindly. Temporary availability and restrictions belong to the GM/session. |
| 215 | General communication, observation and survival equipment | Model game effects/ranks/limits when specified, otherwise declared Feature or indicated skill tool; no implied runtime automation. |
| 216 | General equipment and kits; utility belt worked example; opening weapon mechanics | The utility belt example funds 25 EP / five advantage ranks. This confirms a game budget and alternate-group example, not a supported general group. |
| 217 | Melee item table: simple, archaic and exotic; game effect, rank, critical threshold, EP | Normalize effect and modifiers separately from the item name. Strength-based, Reach, Affliction and expanded critical rules need explicit runtime coverage. |
| 218 | Additional melee/ranged/game effect descriptions; heavy weapon section | Separate descriptors from game modifiers and from restricted availability. No extra runtime support inferred from the text. |
| 219 | Ranged item table: projectile, energy, heavy and thrown; accessories | Keep range, effect rate, critical and flat modifiers separate. A subset of one canonical ranged preset is recognized by the runtime; generic profiles are not. |
| 220 | Grenades/explosives game table with effect, resistance DC and EP; Armor intro | Game resistance/area and penetration are separate from ordinary damage. No general artwork/item authoring to execution proof. |
| 221 | Armor and shields table; vehicle traits introduction | Normalize Protection/Limited/Impervious separately from active-defense bonuses and prerequisites. Only two specific armor profiles are recognized. |
| 222 | Vehicle Size Categories and Vehicle Trait Cost tables; basic features | Size establishes three baseline traits, not a full price. Calculate movement in each game mode, trait improvements and priced features separately. |
| 223 | Vehicle features/option descriptions and ground examples | A feature label is not an operational executor. Distinguish feature flags from effects and paid game modifiers. |
| 224 | Vehicle example table: ground, water, air, space and exotic; collision reference | Printed defense is a Defense score; code stores a modifier. Source examples may include priced loadouts not encoded in the trait columns. See reconstruction limits below. |
| 225 | Example vehicle details and special loadouts across game modes | Preserve auxiliary movement/effect components by source reference. A row with omitted or inconsistent component detail must not be silently repriced. |
| 226 | Headquarters Trait Cost and Structure Size tables | Small/Toughness 6 baseline, signed size adjustment, +2 Toughness per EP, explicit feature charges. Displayed minimum is not a full formula for specialized features. |
| 227 | Headquarters features, computer/defense systems and game effects | Feature presence, priced ranks and executable effects are separate. Printed special rules not inferred from a text tag. |
| 228 | HQ feature continuation, dimensional access, dock, dual size, Effect | Preserve feature parameters and separate main/alternate footprints rather than averaging sizes or applying a generic flat charge. |
| 229 | HQ features including library, isolation, facilities; conditional operation | Setting/authorized actors and game access are not universally fixed by item ownership. |
| 230 | HQ power/security/workshop; shared and alternate headquarters | Main and alternate contributions are distinct; do not make a single user's purchase establish group ownership or access for every base. |
| 231 | Sample Headquarters and start of Constructs | Reference both the ordinary bases and exotic profiles; the printed total is not proof the current HQ editor can encode each component. Constructs are not Equipment. |
| 232 | Construct abilities and exempt/absent traits; command, powers and advantages | Not applicable is not rank zero; explicit NPC agency, control, action economy and PP funding are distinct from inventory. |
| 233 | Sample Constructs (Zombie, Robot and Robot (Giant)); damage/repair | Use printed character-style PP totals as published; buybacks, immunities and repair boundaries must be checked before claiming character-sheet compatibility. |

This index locates pricing, rule and example sections. The matrix records the
49 tabulated gear examples at pp. 217, 219–221 by page and ordinal, with
normalized game ranks/traits, published price, reconstructed components where
available, prerequisites and unresolved differences. Other chapter pages
include property, availability and descriptive examples with no fixed price,
plus invention/ritual and utility belt worked examples. This is not a catalog
import: null means unknown or inapplicable according to the row, never zero.
#603–605 own implementation and unresolved pricing. PP, EP and PL evidence
and authorization are tracked separately in each capability's boundary
results. “Established” applies to the stated bounded assertion only.

## Reconstructed and discrepant examples

All points and traits here are fictional game values.

| Printed source / normalized sample | Published or fixed arithmetic | Observed baseline / caveat |
| --- | --- | --- |
| pp. 24–26, 201, 213 · Equipment 5; 17 EP declared | 5 × 5 = 25 EP; 25 − 17 = 8 | Targeted test verifies the ledger and excludes a separately linked Device. Repricing the profile is still not automatic. |
| p. 201 · 98 gross PP normal Removable; 5 gross PP normal Removable + Indestructible | 98 − ceil(98/5) = 78 PP; 5 − ceil(5/5) + 1 = 5 PP | Power engine unit evidence covers the rounding and the flat Indestructible offset. A Device row's stored PP can differ; validation has IDs but not priced powers. |
| p. 219 · canonical ranged profile, rank 3, standard critical | 3 × 2 = 6 EP, without added flat modifiers | Exact preset recognized. Changing declared cost or removing its preset tag prevents recognition, despite a valid-looking schema. No real-world parameters are involved. |
| p. 221 · two Protection-only examples, ranks 1 and 3 | 1 and 3 EP | Exact recognized preset costs. A shield's active defenses or a condition-limited vest is not the same resolver path. |
| p. 221 · ordinary active-defense shield bonus +1 or +2 | 2 or 4 EP from two active defenses | Rule cost only; not one of the recognized Protection presets. |
| pp. 222–224 · Medium game motorcycle: paid traits +1 Strength, Speed 6, +3 Toughness | 10 EP without extra traits; matches the printed example | The size bases match the local tests. The special mounted-loadout minimum is not a general vehicle pricing engine. |
| pp. 222–224 · Large car example, printed Defense 8 | Large base Defense 9 as a score; the sample lists Defense 8 and 10 EP | Disagreement between baseline/table headline and sample details. Do not quietly recalculate cost or translate 8 directly into the app's signed modifier. Check the complete example/errata in #604. |
| pp. 226, 231 · Small reference base; Large without special pricing | Small cost 0 before features; Large size cost +2 | Size table implemented. The current HQ record validates a minimum; signed size, parameterized features, and sample headquarters totals are a separate reconciliation task. |
| pp. 231–233 · construct absent ability and assigned financing | No ordinary EP valuation; printed PP totals use character-like traits and buybacks | Dedicated modules exist for profile, ability semantics, command and repair. No normal Equipment record should substitute for a construct. |

The matrix also includes indexed numeric diagnostics for all **32 vehicle**
and **9 headquarters** examples, plus the **3 construct** subtotal checks. In the
vehicle table, **22** rows have at least one displayed trait below the size
baseline after normalizing Defense from score to modifier; a below-base trait
is not a discount. A one-mode movement estimate balances the Medium example's
10 EP, but leaves 2 EP unallocated in the Large car example. Five of the 18
single-mode estimates exceed their printed total: ground-04, ground-05,
ground-06, water-02 and water-06. The estimate assumes one paid movement mode and
adds size plus each positive Strength, Defense and Toughness delta; these
mismatches disprove that approximation for those rows, not the printed costs.
Movement and feature breakdowns need independent reconstruction.
The headquarters diagnostics separate size and Toughness from unallocated
feature costs, and the construct component totals reconcile to 4, 25 and 57 PP.
The latter is only an arithmetic check, not validation of individual build
components. The referenced gear tables have not been serialized into an
importable catalog; #603 needs to verify each supported record and its modifiers.

## Existing delivery history

- #11: prior inventory/Equipment/repair umbrella; do not reopen for this audit.
- #158–#161 and #290: Device suppression/recovery, persistence and arrangement
  interaction are reusable, not missing wholesale. #259 covers existing power
  arrangements, not the new general alternate Equipment authoring.
- #285: invention/advantage work is the project foundation; #606 must not create
  a competing project clock or broaden secret-result access.
- #442 and #478: preserve current table/cards, item media and sheet provenance
  when moving toward shared authoring. #415 remains outside this audit.

## Reproduce the characterization

Run from a clean checkout of the baseline for pre-existing tests and this PR's
test file for the added characterization. Node 20 and the repository lockfile:

```sh
git ls-files src | grep -Ei '(inventory|asset-budget|session-equipment|device|equipment|narrative-item|invention|construct|vehicle|headquarter|power-cost|verified-power-catalog-inventory).*\.test\.(tsx|ts)$' \
  | xargs npx vitest run
npx vitest run src/modules/character-assets/domain/chapter-7-baseline.test.ts
```

The 68 existing files returned **346 passes, 1 skipped emulator case**; the
additional Damage/Affliction sample returned **107 passes**. Five added characterization tests passed: four asset-domain tests and one
whole-power pricing test. [Exact case and browser reproduction](chapter-7-reproduce.md). Examples exercised price rounding
and its negative cases, unresolved Device references, exact versus nonmatching
game presets, authorization and repairs, operation and deployment paths,
shared funding, and construct and invention semantics. No mixed result was
promoted to end-to-end certification. The Inventory Ego fixture uses the real
component with loopback synthetic transport; desktop and 390 portrait passed
retry/reload, table/card, admin link without unauthorized upload, and owner
draft preservation. The separate synthetic Mesa Ego position fixture validated
image, drawing, text, marker, token and remote vehicle position paths, with
a player UI-control denial and recorded write shapes. The fixture logs a
version on writes but does not assert revision conflict behavior. This does
not certify an opt-in loadout, construct command or mounted combat action. [Pinned desktop and mobile captures](https://github.com/MarcosAlves90/self-midnight-website/tree/9248b01c063ae324353f8371c01caf202dd50b6b/visual-evidence/issue-597). Environment evidence is not authorization to claim a
production workflow or hardware test.

Next owner: #598 for canonical pricing and references, then the dependency order
in #596. Owner/GM policy choices and incomplete sample reconstructions remain
open with their listed downstream rows.
