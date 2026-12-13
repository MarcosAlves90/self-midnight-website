# Chapter 7 baseline: reproduce the evidence

Run from the repository root with the lockfile installed under Node 20. The
runtime baseline is e6b908de49ef10b76d75fe1411f6906ba7090a79. The audit adds
documentation, four asset characterization tests and one whole-power test; no deployed accounts,
real data, or production endpoints are needed.

## Unit and route assertions

The `caseIndex` in the [matrix](chapter-7-capability-baseline.json) names the tests, inputs, expected results and limits for 16 bounded, executed
cases. The other nine IDs explicitly have no dedicated baseline result.
Parameterized test names are the rendered names in Vitest output.
Run these tests together with the legacy sweep in the [baseline](chapter-7-baseline.md):

```sh
node -e '
const d=require("./docs/inventory/chapter-7-capability-baseline.json");
console.log([...new Set(d.caseIndex.flatMap(c =>
  (c.verification?.tests ?? []).map(t=>t.file)))].join("\n"));
' | xargs npx vitest run
```

The standalone Inventory cover Auth/Firestore emulator check was skipped when
those emulators were not enabled. The Inventory and Mesa browser fixtures below
use synthetic state/transport; a passing screenshot cannot establish route
authorization or live collaboration. Direct route and domain tests are
identified separately. Run the two attack test files below to reproduce the
broader 107-check PL and execution sample:

```sh
npx vitest run \
  src/modules/encounter-session-state/application/execute-character-damage-attack.test.ts \
  src/modules/encounter-session-state/application/execute-character-affliction-attack.test.ts
```

## Ego: synthetic Inventory and Mesa

Use a small synthetic JPEG, not a private image. Set `JPEG` to its absolute
path. Node/npm, OpenSSL and Ego Browser must already be installed. Two
terminals can run the fixtures separately; here `work` and `root` are absolute
paths. Keep the test browser space separate from any saved review space.

```sh
set -o pipefail
root="$PWD"
work="$(mktemp -d)"
: "${JPEG:?set JPEG to an absolute synthetic JPEG path}"
openssl req -x509 -nodes -newkey rsa:2048 -days 1 -subj /CN=localhost \
  -keyout "$work/tls.key" -out "$work/tls.crt"
INVENTORY_FIXTURE_TLS_KEY="$work/tls.key" \
INVENTORY_FIXTURE_TLS_CERT="$work/tls.crt" INVENTORY_FIXTURE_JPEG="$JPEG" \
INVENTORY_VITE_CACHE="$work/inventory-cache" \
  npx vite --config tools/benchmarks/inventory-browser/vite.config.mjs &
inventory_pid=$!
MESA_REGRESSION=1 MESA_BENCH_PORT=19742 MESA_VITE_CACHE="$work/mesa-cache" \
  npx vite --config tools/benchmarks/mesa-browser/vite.config.mjs &
mesa_pid=$!
# Wait until the respective loopback fixture URLs respond, then run:
(
  printf 'const coverOptions={space:(await taskSpace("Inventory audit fixture")).spaceId,jpeg:"%s",evidence:"%s/inventory"};\n' "$JPEG" "$work"
  cat "$root/tools/benchmarks/inventory-browser/cover-ego.mjs"
) | ego-browser nodejs 2>&1 | tee "$work/inventory.jsonl"
(
  printf 'const positionOptions={space:(await taskSpace("Mesa audit fixture")).spaceId,port:19742,evidence:"%s/mesa"};\n' "$work"
  cat "$root/tools/benchmarks/mesa-browser/position-control-ego.mjs"
) | ego-browser nodejs 2>&1 | tee "$work/mesa.jsonl"
kill "$inventory_pid" "$mesa_pid"
```

Ego's fixture temporarily bypasses the self-signed certificate just in the
isolated loopback test Page, re-enabling certificate verification in its `finally`
block. At 1440×900 and 390×844 the Inventory output records exactly two passing
rows: owner reload, failure preserves draft, retry works, table/cards agree,
admin managed uploads zero, admin can select link. Mesa reports twelve object
position confirmations across both viewports, two target-deletion focus/control
restoration checks with no writes, and one ordinary-player denial with zero
position controls. The browser uses desktop keyboard input and CDP-emulated
touch, not a physical phone.
