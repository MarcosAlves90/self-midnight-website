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

Current provisional limits: 128 retained rows, 24 KiB per stored delta,
16 actions per reversal, 30 rows scanned per audit page. Roles and action
metadata are preserved on retained rows. A page may contain fewer visible
rows because inaccessible subjects are filtered. Full table snapshots are
not persisted as audit payloads.

## Coverage checklist during development

- [x] Canonical explicit token and remote-vehicle positions: record final
  committed outcomes; only simple token positions are reversible so far.
- [x] Canonical table deletion: atomic bounded cleanup.
- [x] Pointer/drag previews: excluded from the journal.
- [x] Shared encounter-event commands: one record for a committed material
  encounter update and an audited stand-up roll even without a state change.
- [ ] Other authoritative roll routes and roll outcomes from specialized commands.
- [x] Shared tabletop commands: structure, membership, scene and offers.
- [ ] Separate canvas, artwork and layer writes.
- [ ] Companion command families with secondary documents (offers,
  scene items, campaign/encounter resources and archive effects).
- [ ] Long-session retention/pagination and write/latency measurement.
