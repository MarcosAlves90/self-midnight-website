# POLIS documentation and external delivery packages

Keep textual project evidence in this directory: policy, contracts, plans,
proof patches, validation reports, and documentation. Do not store `.polis`
delivery packages in the repository. The repository-wide `*.polis` ignore rule
prevents accidental additions; it does not remove previously tracked files.

The committed `artifact-retention.json` uses `mode: external`. Write all new
producer outputs, including packages, to a durable directory outside the project
with `polis build --out <external-output-dir>`. Verify and inspect the exact
external package before recording a successful delivery. Retention configuration
does not disable policy gates and does not automatically remove legacy packages.

## Archived legacy packages

The three legacy packages below were copied outside this repository and their
SHA-256 values checked before removal from the current tree:

- `.polis/artifacts/packages/sha256-f5f2770078ec612888f3f52482fd2826ddc22b4096da0c9b08ffc043328a2d83.polis`
  - SHA-256: `f5f2770078ec612888f3f52482fd2826ddc22b4096da0c9b08ffc043328a2d83`
- `.polis/contracts/vehicle-passengers/delivery.polis`
  - SHA-256: `796c77d60e879a0e7a2ada8d41cdd81fe98b7385ad1ae1b90cfe823603c018fe`
- `.polis/contracts/vehicle-remote-control/validation/delivery/polis-midnight-blue-vehicle-remote-control-6e2463909c6e.polis`
  - SHA-256: `6e2463909c6ec91f12db4638b472f15b3804b4e647881c4cc9446586edbd79fd`

The archival inventory and checked copies live under the active Hermes profile's
`archive/midnight-package-cleanup-2026-10-03/`, outside the application tree.
Existing textual evidence and configuration remain unchanged.

Removing packages from the current tree does not erase git history or shrink
historical clones automatically. No history rewrite or remote push is part of
this cleanup. Historical references to the old paths identify the original
artifacts; use the inventory hashes to locate their external archival copies.
