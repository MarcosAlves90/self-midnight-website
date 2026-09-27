# POLIS build blocker — vehicle-pursuit-runtime

Date: 2026-09-27
POLIS CLI: V6 6.8.1
Locked baseline: `87a2965b04c329a290ee764ab3b2fb909fbb0a34`

## Result

`polis build` stopped before executing project gates with:

> build embedded baseline: embedded baseline exceeds maximum size 33554432

The baseline snapshot enumerates Git objects reachable from the locked base tree. POLIS V6 6.8.1 fixes `MaxBaselineMemberBytes` at `32 << 20` bytes and exposes no build flag or project-policy override for this limit. The POLIS help lists `build` as the command that runs the project gates while producing a delivery package; it provides no separate gate-only command.

## Baseline evidence

The locked baseline includes these already tracked delivery files:

- `.polis/contracts/vehicle-passengers/delivery.polis` — 29,656,324 bytes
- `.polis/contracts/vehicle-remote-control/validation/delivery/polis-midnight-blue-vehicle-remote-control-6e2463909c6e.polis` — 14,772,778 bytes

Together they exceed the snapshot limit before other repository objects are counted. They remain in the repository as requested.

## Validation status

- POLIS contract lock: created.
- POLIS RED capture: passed; regression patch SHA-256 `861a05f2300ec9d813179d3f28917fe2d74a36b8dad46d11555a4cc6139f4b41`.
- POLIS build: blocked before project gates.
- `test.complete`, `lint`, `typecheck`, and `build` gates: not executed for this change.
- Delivery artifact, `polis verify`, `polis inspect`, and strict `polis preflight`: unavailable because the build did not produce a delivery artifact.

Revalidate after the baseline can be packaged within the POLIS limit or a POLIS release supports this repository baseline size. Keep the locked baseline accurate; do not replace it with an unrelated ancestor to bypass the limit.
