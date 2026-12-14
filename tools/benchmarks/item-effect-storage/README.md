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
