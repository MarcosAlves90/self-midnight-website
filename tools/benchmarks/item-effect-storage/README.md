# #636 local-only experiments (not application code)

Use a checkout with project dependencies installed. From the repository root:

```sh
MIDNIGHT_OWNED_EFFECT_SIZING=1 ./node_modules/.bin/vitest run tools/benchmarks/item-effect-storage/sizing.local.test.ts
```

Sizing prints medians and percentiles, never fails based on time, and uses generated fictional definitions. For the transaction experiment use Java 21 and a fresh **local demo Firestore emulator only**; start Firestore bound to `127.0.0.1:18557` with project ID `demo-midnight-636-storage-probe`, no service credentials, imported state or production connections. With that emulator still running:

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:18557 \
  FIREBASE_PROJECT_ID=demo-midnight-636-storage-probe \
  MIDNIGHT_OWNED_EFFECT_PROBE=1 \
  ./node_modules/.bin/vitest run tools/benchmarks/item-effect-storage/transaction.local.test.ts
```

The probe refuses other hosts/project IDs. Stop the demo emulator after the test; reruns require a fresh emulator. The fixture creates only fictional records in the emulator. It uses the Admin SDK to exercise transaction behavior, not to establish app or client permissions. All experiment tests skip by default; no tracked Firebase configuration, rules, application code or deployment changed.

To repeat both the original one-intent probe and its independent-generation follow-up in one run, keep the same isolated emulator and environment above; pass both `transaction.local.test.ts` and `coherence.local.test.ts` (with their paths) to Vitest. They use distinct fictional document paths. The follow-up window of two receipts tests expiry and is not a production setting.

Run `authorization.local.test.ts` **separately**, with the same exact loopback environment and a fresh emulator. It installs synthetic rules for the disposable demo project only. It is not an application rules suite and never loads production rules, data, browser credentials or sessions.

The historical repository experiment uses the exact tracked source at
`5d6e680addc490ed534e85bcb5f4cb6c281f762a`. Use a fresh emulator like the
authorization probe and the same three environment variables, then run
`bash tools/benchmarks/item-effect-storage/run-historical-local.sh`.
It checks that package locks match, runs a temporary Git snapshot, and
substitutes only the Firebase connection module with a test client.
It does not run a shipped bundle, render the UI or start the application.

For the private record lifecycle probe, use the same exact loopback variables
and a fresh emulator with `lifecycle.local.test.ts`. It runs the actual
self-erasure inventory and worker and the actual administrative DELETE handler
with synthetic Auth methods and local Firestore. It installs no rules,
configures no external providers, invokes no production credentials, and does
not certify the production authorization or item lifecycle.

Run `reader.local.test.ts` with the same exact loopback environment and a fresh
emulator to exercise the default-off owner Inventory adapter. The fixture opts
in explicitly (no application route is connected), supplies fictional storage
references and generation metadata, and executes the application read through
one actual read-only Firestore transaction.

Run `purchase.local.test.ts` in a fresh identical demo emulator to exercise
the disabled first-Device writer against explicitly seeded test-only storage.
It checks quote/PP/NP, one atomic confirmation plus replay, abort on occupied
item record, retained receipt across a disjoint revision, and read projection
parity with the dormant reader. It does not call the application routes.
