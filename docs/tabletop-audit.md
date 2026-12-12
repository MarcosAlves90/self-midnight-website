# Tabletop audit (server-side)

The rollout flag `MIDNIGHT_TABLETOP_AUDIT_ENABLED` defaults to disabled. Do not
enable it on a deployed application until the coverage table and emulator
performance checks are complete. No event is backfilled for earlier play.

## Access

| Effective role | Record accepted actions | List metadata | Undo or redo |
| --- | --- | --- | --- |
| Verified owner GM of this active table | Yes | Yes, limited to visible subjects | Yes, limited to visible subjects |
| Other site GM | Only commands already allowed by existing gameplay rules | No | No |
| Ordinary participant | Only commands already allowed by existing gameplay rules | No | No |
| Unauthenticated, suspended or no table access | No | No | No |

These checks do not grant gameplay authority. The audit API rechecks owner and
current GM status. It does not publish stored deltas, account snapshots, or
historical data for subjects whose sheets the owner GM can no longer access.
Firestore clients cannot read or write the journal directly.

## Consistency

The mutation and its audit entry commit in the same Firestore transaction.
The audit head serializes appends. The shared events route uses a per-actor,
per-table request ID receipt to reject repeats within retention, including rolls
that do not move the table version. Reversal checks the current table version,
then adds a linked compensating entry rather than editing the original. A new
action after undo clears the redo stack and increments the lineage number.
A gap in recorded state versions blocks reversal across the gap. Standalone
audit-only events do not alter game state. Unreconstructable mutations are
barriers, not silently skipped. Tombstoning a table deletes its bounded journal
in the same transaction, even if recording was disabled after earlier use.

Current limits: 128 retained rows, 24 KiB per stored delta,
16 actions per reversal, 30 visible rows per audit page with at most 128 retained rows examined. Roles and action
metadata are preserved on retained rows. Pages and reversal selections use opaque row identifiers. The API does not
expose internal order numbers, branches, private rows or stale canvas IDs.
Full table snapshots are not persisted as audit payloads.

## Coverage and exclusions

- [x] Canonical explicit token and remote-vehicle positions: record final
  committed outcomes; simple token positions and their lock toggles are
  reversible only when the existing reducers reproduce each transition exactly.
  Cross-resource/group effects and mechanics without a proven safe inverse
  remain explicit reversal barriers.
- [x] Canonical table creation and duplication record the new table baseline
  (the copy does not modify the source). Deletion is atomic bounded cleanup.
- [x] Pointer/drag previews: excluded from the journal.
- [x] Shared encounter-event commands: one record for a committed material
  encounter update and an audited stand-up roll even without a state change.
- [x] Specialized Damage, Affliction, Weaken (including team variants),
  Nullify (direct, area, simultaneous), Cure, Demoralize, Linked Offense,
  Interpose, and natural damage recovery: record materially committed
  actions and dice consumed by their authoritative d20 callbacks. Combat dice
  stay in private storage; the metadata endpoint does not return their faces.
- [x] Shared combat initiative, turn/recovery, checks, resistance and maneuver
  dice are observed at authoritative consumption, not at entropy generation.
  Vehicle maneuver/pursuit dice are taken from the committed resolution so
  unused tie-break candidates are not recorded.
- [x] Shared tabletop commands: structure, membership, scene and offers.
- [x] Separate canvas artwork, text, layer order, and group writes: record
  material changes and object identifiers, not image bytes or annotation text.
  Temporary pointer/drag previews remain excluded.
- [x] Dynamic arrays, devices, Fortune, complications, Countering, sensory,
  environmental hazards, information opportunities and hero point commands.
  Sensory and information opportunity metadata are private to their existing
  game flows and excluded from the generic history endpoint.
- [x] Secondary document command families: assessments, complication
  proposals, GM prep, inventions, invitation by account, narrative items,
  campaign Luck, and standalone adventures. Cross-map adventure movement
  records the committed changes in both affected active maps atomically.
  The generic metadata endpoint omits private subsystems; their own APIs
  continue to decide who can view their outcomes.
- Standalone maintenance jobs and account erasure are not game commands;
  they do not backfill audit rows. An unknown version interrupts reversible
  continuity. Opaque audit entries intentionally block dependent undo rather
  than replaying private, external, or unverified state.
- [x] Long-session movement retention, pagination and route latency measured below.

## Loopback development measurement

On Black Water's isolated Auth/Firestore emulators, a synthetic 16-piece table
processed 136 alternating position commits per flag setting. After excluding the
first 12 commands per setting, the route p50/p95 was 9.43/11.36 ms without
recording and 10.71/11.84 ms with recording. Each steady-state append beyond
retention adds a head update, one new row and one prune to the ordinary table
transaction. A 30-row metadata page took 20.05 ms. The retained movement row
mean was 638 bytes measured as serialized JSON (not Firestore billed bytes).
The retained history contained exactly 128 entries; the API rejected a cascade
beyond 16 without updating the table. This is one synthetic loopback run, not
a production or specialized-combat throughput claim.
