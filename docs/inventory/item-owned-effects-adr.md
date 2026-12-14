# Proposed ADR #636: device effect ownership and one funding path

**Status:** proposed; maintainer approval required before implementation. **Audited tree:** `7dec2eb041296bc3d3d9183fca698a5d491d53dd`. #648 supplies the #635 controlled catalog baseline; neither the reported incident nor every catalog case is resolved.

## Current boundaries and work still required

| Boundary | Source anchors and implications |
| --- | --- |
| Device links and authoring | `src/modules/character-assets/domain/{types,plan-canonical-asset-edit,preserve-device-links}.ts` and `src/components/pages/inventory/{inventory,inventory-form,inventory-browse,inventory-scene-context}.tsx` (browse is `inventory-browse.ts)). The authored asset links power IDs; the planner resolves dependencies. A link alone does not establish ownership or authorize deletion. |
| Pricing and admission | `src/modules/character-assets/domain/{canonical-asset-pricing,asset-budget}.ts` quote and classify assets. `src/modules/character-build/domain/economy.ts` currently sums the whole input power list into PP. A Registry/Inventory projection must not create a second bill. Trace power-cost, PP/PE and NP admission consumers before changing any projection; NP checks inspect effective mechanics rather than funding ownership. |
| Hosted writes and generic writes | `src/lib/{inventory-item-write,canonical-inventory-intent}.ts` provide the existing owner-scoped transaction with base version and replay receipt. `src/services/repository/character-repo.ts` and `firebase/firestore.rules` are separate write/authorization boundaries, including full replacements. A UI filter is not a protection for trusted ownership; cover creation, edit, removal, direct writes and scope. |
| Local persistence | `src/services/repository/local-character-repo.ts` uses its own coordinated writes; parity includes cross-tab stale state, complete replacement/import and delete behavior, not only quote math. |
| Scene/device readers | `src/app/api/encounters/[encounterId]/devices/route.ts`, `src/modules/asset-uses/domain/{device-lifecycle,device-protection-loan,array-device-links}.ts`, and linked-power reads in `src/modules/encounter-session-state/application/` (leap, teleport, ground charge, invention recipe/acquisition). Freeze and resolve existing IDs as recorded; never reinterpret an old snapshot under new ownership. Runtime changes belong in downstream tickets. |
| Pack and library/reference reads | `src/lib/character-exchange/{validate,import,export,template}.ts` own portable shape and ID remapping. Personal Powers and reusable library/array projections need a separate callsite checklist before implementation: classify editable personal roots, reusable templates and instances, and runtime-only item-owned projections. Do not serialize receipts or private lifecycle data. |

This pass traced direct linked-ID callsites and primary write/price boundaries, not every indirect consumer of the generic powers arrays. A complete reader/writer inventory and mixed-client validation are still AC1 work. Follow the same inventory for downstream scene and Status work, including #640 and #642.

## Options

| Option | Benefit | Cost / failure mode |
| --- | --- | --- |
| Embed definitions in the asset | Natural ownership, same document and atomic delete. | Every consumer that expects a power ID/array graph needs an adapter; duplicated codecs and ephemeral IDs would break frozen references. |
| Owner-tagged shared definitions | Reuses the real effect/modifier/array types, lookups and stable IDs while making management and funding explicit. | Existing flat readers might still show, edit or charge item roots. Unsafe unless classified read projections, trusted writes and mixed-client fencing are in place first. |
| Exclusive internal links | Smaller transition from current storage; same calculation and ID paths. | Link exclusivity must be enforced atomically; inferred ownership from ordinary legacy links is unsafe, including shared roots and deletion. |

**Recommendation (not yet approved):** owner-tagged definitions on the same sheet boundary, with explicit ownership for *new* definitions. Server creates and owns the tags/IDs. Personal Powers UI/library and generic writes cannot modify item roots; Inventory is the only authoring surface. Keep canonical typed effect/modifier/array representation and IDs; every item has its own exclusive graph (resolve internal references in the same sheet, reject cross-owner edges/cycles). Do not infer ownership for an untagged legacy root. Use an explicit versioned decoder and classify unknown/mixed definitions without executing or overwriting them. Reject new-mode writes for incompatible clients rather than projecting writable duplicates.

## Money and transaction contract

Calculate once from trusted sheet state: Equipment buys PE (five per Equipment advantage rank), Devices debit PP once for the complete graph, narrative zero only without purchased traits. Ledger switch and owner filtering must land atomically; never remove linked legacy power charges unless the approved conversion transaction replaces them explicitly. Apply device-wide Removable after effects/array fees, ceil(gross/5) × tier, with Indestructible reducing the applicable discount by one; retain existing validation/floors. Expected fixtures: 10 easy → 6 PP, 12 easy → 6 PP, 98 normal → 78 PP. These are requested acceptance fixtures, not new runtime proof. No copying a reference price into payable cost.

Reuse server recomputation, budget/NP gates, optimistic version checks, trusted IDs and existing receipt/fingerprint semantics. A fingerprint binds actor/sheet/intent/version and writes item, definitions, funding representation, receipt and eligible media linkage atomically. A replay does not write; mismatched or stale intents reject. External image upload is not atomic with Firestore: stage it, bind only on commit and cover failed/unbound cleanup via existing media lifecycle. Deny generic edits to protected owned definitions and owner metadata; validate local parity. No invented GM price exception.

## Acceptance and rollback plan

- Before schema: complete the consumer inventory above and get decision approval. Then test decoder/ownership cases, array validation and stable identity; test legacy valid/shared/missing/competing/manual/unknown and frozen session fixtures separately. Never delete personal or externally referenced definitions. Dry run must show recorded vs expected cost, affected dependencies and ownership ambiguity to an authorized maintainer, require confirmation, and make no write itself.
- Run focused pricing, economy/budget, planner/validation and power-cost suites. Add positive and negative admission and PP/PE fixtures, including array fees, Indestructible and one-charge/zero-narrative proof. Compare ordinary personal sheet totals before/after.
- Use synthetic Auth/Firestore and local fixtures for owner vs other/admin/hidden scope, direct/replace/import denial, stale and concurrent writes, replay, budget/NP, failed media/no partial change, deletion with multiple dependencies and no orphan. Check pack round trips with remapped IDs, opaque unknown metadata, no receipts, and frozen snapshots that continue to read under old semantics.
- Land dual reads and proof first; keep new writes gated until the fixtures pass. Rollback disables new authoring and preserves readers/data/IDs; revert or reconcile financial changes only with explicit review. No production migration without separately approved backup, dry run, idempotent conversion and rollback rehearsal.

The issue points to Handbook 3e printed pp. 24–26, 188–190, 201–202, 209–233 and research §§7–8, 14, 17. This ADR does not attest those pages or the underlying research as independently checked. Source behavior above is separated from proposed MidNight policy; disputed scope or pricing requires an explicit decision.
