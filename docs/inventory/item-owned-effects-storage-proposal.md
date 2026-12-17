# Proposed item-owned storage contract (#636)

**Storage direction approved; not enabled.** On 2026-12-14, the maintainer chose a private manifest plus item-scoped records. This extends the Option B ownership ADR; it does not approve the exact application schema/client fence, migration or release. This document and its isolated tests add no deployed collection, marker, rule or flag.

## Proposed model

Keep the normal sheet as the owner and revision authority. Put a small coherence manifest and one compact canonical definition record per owned item behind a server-only boundary. Use one transaction for every admitted mutation. Route reads through the owning feature, with only eligible definitions projected into a session. No records are written to existing sheets by default.

| Alternative | Tradeoff |
| --- | --- |
| Embed the graph in the normal sheet | Fewer reads but prior owner/admin clients can read the whole document. Adding to raw powers contaminates legacy authoring, passive effects and PP; adding another field still enlarges unrelated lists and exposes raw data. Reject. |
| One separate private graph per sheet | Simpler than several records and useful reference prototype. Large descriptions/arrays make single-document size and single-item fetch cost harder to bound. |
| Private manifest plus per-item records | Recommended for a synthetic prototype. No graph bytes on unrelated reads and compact scoped access; must demonstrate one coherent revision, bounded whole-inventory reads and complete deletion. |

## Invariants for the experiment

- The server derives owner, stable IDs and eligibility; the client names selections, not owner, forged definitions, costs or grants. Keep canonical vocabulary/revision with each accepted normalized definition; changes to the rules catalog do not silently reprice prior accepted items.
- Read sheet revision/generation, manifest and necessary records in one coherent snapshot. A permitted purchase recomputes the authoritative quote from the same state, then atomically stores the item, definition, manifest, ledger/receipt and any media changes. Exact retained retry reports the original commit without a second charge; a current-view revision is separate. Multi-item/funding actions stay disabled until they fit those invariants.
- Do not mirror owned definitions into personal powers or treat them as unconditional passives. Reuse the existing engine. Inventory, the permanent Inventions writer, funded changes, advancement, Status, public render/import/export and current Encounter routes each keep their ordinary visibility/permission checks. Frozen prior scenes never change. Both erasure paths and ordinary sheet deletion need explicit lifecycle tests.
- Store no real graph or capability marker until an exact supported-client fence prevents an old client from stripping or mutating dependent state. An already-readable raw document cannot give field-level confidentiality. A server-only manifest is not proof of an old-client fence. Local Mode remains unavailable for new owned writes until old-tab isolation and rollback are proven.
- Rollback disables new authoring while retaining admitted reads and receipts. Preserve established links and prices until authorized review. Backups, dry run, migration and activation are separate decisions.

## Local evidence

Reproducers: [sizing and disposable transaction](../../tools/benchmarks/item-effect-storage/README.md).

Synthetic Black Water Node/Vitest probe: existing canonical decoder plus in-memory partition, with 32 unrelated legacy definitions. 70 sampled warm iterations after 12 warmups per case. These are compact serialized JSON bytes and process timings, not Firestore sizes or production/browser/network benchmarks.

| Items × alternates/item | Note length per definition | Selection JSON bytes | Hydrated Power JSON bytes | Decode and partition p50 / p95 |
| --- | ---: | ---: | ---: | ---: |
| 8 × 2 | 80 | 5,633 | 10,137 | 0.07 / 0.20 ms |
| 32 × 4 | 256 | 64,517 | 95,503 | 0.26 / 0.61 ms |
| 64 × 8 | 256 | 229,149 | 343,079 | 0.67 / 1.11 ms |
| 128 × 8 | 512 | 753,589 | 981,411 | 1.37 / 2.35 ms |
| 64 × 16 | 2,000 | 2,327,117 | 2,544,983 | 1.65 / 2.51 ms |

The same synthetically valid definitions produced about 2.33 MB of selection JSON in the largest case. That supports separating private payloads and bounding aggregate and per-item bytes in a prototype. It does not choose a supported product limit or claim every valid single item fits. Stress-test a long item, the shared manifest and the actual authorized whole-inventory path in local emulators; measure serialization, contention and rollback. Do not enforce limits on existing records in this slice.

The existing legacy Inventory suite also passed nine Auth/Firestore emulator cases at exact writer audit PR head `00926724e890a7f3fff619a3d895b366976c8a24`, with Java 21, explicit demo project and loopback. It exercises ordinary Inventory, alternate equipment, vehicle/HQ funding and concurrent confirmations of a legacy invention going permanent once. It does not test the proposed schema, production or deployed-client compatibility.

**Decision:** prototype the split private shape. Finalize the exact schema and compatibility fence only after independently testing the affected readers and writers. Do not activate or migrate as part of this work.

### Disposable transaction probe

In a fresh Firestore emulator with an explicit demo project and loopback host, a disposable Admin-SDK fixture exercised a sheet, a private manifest and one item document. It used the current canonical Device quote (gross 10 PP, easily removable to 6 PP) and raced two confirmations for the same intent. The final balance was 14 from 20, with exactly one stored item, committed version 2, and unchanged legacy power list and frozen scene data. A later disjoint revision 3 returned the original receipt version 2 without charging again. Separate fixture assertions rejected a mismatched actor, changed replay and stale request. The probe is an experiment, not the application permission model: it has no new Firestore rules, real authenticated clients, production endpoints, media, erasure, failover or old-client evidence. It is not sufficient to enable storage.

### Follow-up: independent generations, shared transaction

The follow-up probe uses a pair: a sheet revision for the entire current sheet and an item generation for private mutations. A disjoint edit advances only the former. A new purchase must match both coordinates and advances both together in the same transaction; no rule requires the two counters to be numerically equal. Reads for purchase take both coordinates, balance, the relevant item and its receipts from that transaction's snapshot.

A synthetic tape with a two-receipt window checks a full fixture command fingerprint (actor, operation/version tag, ordinal, both starting coordinates, item identity, name and rank). An exact replay returns the historical committed revision and separately the live revision. A changed retained intent is rejected, and an expired ordinal cannot be recast as a new request even if the caller supplies a fresh revision or item ID. The window size and serial ordinal scheme are experimental, not a product choice; reset, restoration, trusted identity, multiple writers and receipts across devices still need separate design and evidence.

In the local test a concurrent duplicate caused one charge; an unrelated change advanced the sheet to revision 3 but left the item generation at 1; a fresh purchase using that pair succeeded at revision 4 without rewriting the unrelated change. At revision 5 there were three items, three 6 PP debits, unchanged legacy powers and frozen scene data, only the last two receipts, and no debit from expired attempts. The quote is computed during the transaction from the test payload and trusted fixture state where applicable. This is still a disposable Admin-SDK fixture, not a live authorization result, production storage recommendation, release or migration approval.


### Local authenticated rules experiment

A separate test-only policy form checks whether an ordinary client can read its sheet but not directly access the private manifest, receipts or item, even as a client admin. The fixture admits a named metadata patch on a recognized marker and next revision; full replacement without the marker, dependent field changes, stale revisions, deletion, and client creation of a marker are rejected. An unrecognized marker remains viewable to the normal participant but read-only. An unmarked sheet still accepts the fictional legacy replacement. The test re-reads the original manifest and item to verify they did not change.

This fixture has dummy paths, claims, a single allowlisted metadata field and no shipped policy. Simulated authenticated Firestore clients exercise the rules engine, but this does not establish real actor checks, deployed client compatibility, complete mutation field coverage, old offline behavior, local-tab fences, erasure or rollback. Validate those separately before considering activation.

### Historical application repository, fictional rules only

The local historical test executed `FirebaseCharacterRepository` and its own
mapper/serializer from `5d6e680addc490ed534e85bcb5f4cb6c281f762a`, rather
than constructing the legacy write in the test. With a fictional compatible
identity already containing both names, the repository could read the sheet
without projecting the private payload; a hero-name-only patch advanced its
revision. Its full save and deletion of a protected sheet were rejected,
and full save on the unmarked sheet succeeded. The private item was unchanged.

A sparse historical identity exposed a compatibility boundary: the mapper
supplies an empty civil name, so the nominal hero rename includes an extra
identity field in the write. The narrow policy correctly rejects it. Do not
broaden the direct-client fence just to make that fixture pass. An old client
with a sparse identity needs an explicit supported replacement path or a
clear upgrade/read-only boundary. This historical source experiment does
not validate any currently deployed build or offline tabs, and it does not
change application storage, rules, authorization, or UI.

### Private lifecycle gate

The local [lifecycle probe](../../tools/benchmarks/item-effect-storage/README.md)
uses the actual self-erasure preflight/worker and administrative DELETE handler
with synthetic authentication and fresh loopback Firestore. A hypothetical
manifest, item and receipt beneath the account are removed by both current
recursive paths. Self-erasure removes the subtree before the mocked Auth
deletion. Unrelated accounts and a scrubbed, non-identifying frozen snapshot
are unchanged. The administrative request without admin authority is rejected.
No production records, provider calls or rules are exercised.

The generic `items` collection group is already scanned as shared history by
self-erasure preflight. A private record using that group beneath the erasure
subject provably blocks acceptance as an unresolved reference; using a distinct
fictional group passes without weakening the reference sweep. This is a name
collision to avoid when finalizing the schema, not approval of a shipped path.
The fixture independently confirms that a non-recursive sheet delete does not
remove the private sibling records. Deny marked-sheet generic deletion until
a dedicated writer verifies scope and cleans owned records, dependencies and
media without rewriting frozen sessions. Do not assume the administrative
fallback without recursive support cleans any private descendants. Real media,
cross-references, shared identifying snapshots, retry after partial deletion,
and unsupported-client compatibility remain activation gates.

### Disabled owner-only reader

`src/lib/private-item-effect-reader.ts` moves the read side out of the
disposable transaction probe into a callable module. It is off by default
and returns before resolving paths or starting Firestore when disabled. No
runtime route or repository calls it. Trusted wiring must supply authenticated
identity, scoped references and a generation accessor; all names and marker
values used in its probe are fictional. The reader does not grant GM/admin,
encounter, library or public reads. It starts one read-only transaction and
compares the independent sheet revision and item generation. Bounded manifest
entries, item scope, record revision, known codec and existing ownership
partition must all agree before returning the owner Inventory projection.
Unknown or stale input never yields a partial graph or a raw receipt, and the
absence of a trusted marker grants no new effect.

Unlike #669, this is the actual callable application-layer reader with a local
Firestore adapter fixture, not a transaction whose implementation exists only
inside the test. The probe does not choose shipped path/marker names or limits,
prove a deployable policy, or supersede release gates. No activation until final
routing/authorization and mixed clients are verified, writer and receipt
coherence plus dependency/media deletion are proven, and consumer surfaces,
active sessions, interchange and Local Mode have the documented parity.

### Disabled first-purchase boundary

`src/lib/private-device-purchase.ts` exercises one owner Device confirmation
against an already initialized, explicitly opted-in, empty fictional manifest.
It shares the private snapshot read with the reader, recomputes the owned
quote, and runs existing budget/Power Level validation with a temporary
linked power in memory. It checks that the calculated PP delta equals the
quote. The baseline must also account for existing legacy Device costs: an
unpriced or discrepant legacy Device blocks the fictional purchase without
changing its recorded data. Unrelated Equipment is not used as PP evidence.
The transaction writes the Device without a power link, its private
canonical selection, independent coordinates and one retained receipt. It
never writes or supplies a new personal power, mutates a frozen scene, or
returns private receipt metadata. An exact retry keeps the historical balance
and committed revision separate from the live coordinates.

The probe's one-purchase/one-receipt limit and explicitly fictional marker
are deliberate. There is no initialization, route, collection name choice,
media, group/funding, array, second purchase, replacement, deletion, Local
Mode, or production support. Real admission, a separately reviewed
authoritative balance projection, multi-operation receipts, dependent writers
(including permanent Inventions), protective rules and rollback gates are
still required before activation. No migration or automatic repricing.
