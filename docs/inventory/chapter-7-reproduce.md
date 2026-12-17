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

## #635: catalog pricing regression follow-up

Runtime baseline: `5d6e680addc490ed534e85bcb5f4cb6c281f762a`.
The report that every row says “Sem cálculo automatizado” did **not** reproduce
in the loopback Inventory browser fixture (`authoring=1&gear=1&role=owner`,
initially no filters). Chromium in Ego measured all 18 rows at desktop and
390/320 px: 10 derived prices and eight non-derived labels. The fixture
exercised details, a customized shield quote from 2 to 4 PE, a single save
with catalog lineage after reload, three builder links without writes, and
no actions on the restricted reference. A temporary, headless Gecko
profile (Zen) independently reproduced the 18/10 census and one edited
4 PE synthetic save at each of the same widths. Neither browser reached
production. GitHub Deployment 8525750681 recorded a successful Production
deployment at 04:44:19 UTC on December 14, 2026, for the exact baseline
SHA above. This corroborates the release record, not the artifact the
reporter actually loaded. Affected build/account, actual incident
filters, network/cache state and live behavior remain unverified. No
speculative product change or manual price substitution.

The matrix's `catalogRegression635` census pins each ID, canonical price,
separate reference price, offer type, capability class and availability.
The historic 52 findings, 25 case IDs and printed-page evidence remain
separate; the census does not promote those cases. Definition profiles
enter `deriveCanonicalAssetPrice`; only a derived EP quote reaches
`auditedPoints`. The dialog displays it, while `createAssetFromCatalog`
rejects missing, restricted, builder and discrepant rows. The Inventory
screen opens a draft rather than acquires on selection. Hosted saves use
`inventory-item-write.ts` for lineage and canonical cost checks; local
writes use the local character repository. The browser substitutes save
transport, so retain that distinction even when the browser reload succeeds.
The separate hosted-path execution invoked the actual Inventory Route Handler
against loopback Auth/Firestore emulators (demo project, no browser or
network request to production). The catalog round trip passed: 2 PE owner
admission and idempotent retry, customized 4 PE with stored lineage and
unchanged source; rejected managed/admin admission, restricted reference,
missing quote, inadequate funding, stale revision and altered lineage.
The tested route case concerns the shield, not all ten stored variants.
The local repository suite also passed 13 tests including preserved legacy
catalog lineage during existing-sheet replacement.

For release, mechanical models need a verified derived price, shipped
automatic or explicitly contextual capability, and authorization. The
three existing standard assisted offers are declared narrative models
only, not certified mechanical benefits. A restricted reference may
have a Handbook cost without an acquisition. Builder budgets depend on
configuration; the utility example's reference is not a purchase.
Existing legacy lineage and stored charges remain pending explicit
review. Do not infer availability, grant a mechanical effect or reprice
an existing asset from an illustrative number.

| Family | Named baseline/pending boundary | Follow-up |
| --- | --- | --- |
| Funding and owned effects | Ten quotes measured; no item-owned conversion or migration proof | #636 |
| Weapons and protection (pp. 216–221) | Catalog quote and existing presets; no general attack/conditional defense certification | #637, #638 |
| General gear/senses (pp. 214–216) | Declared versus derived price distinction; assisted entries do not execute capabilities | #639 |
| Devices (pp. 209–213) | Not certified by equipment census; lifecycle/funding/visibility still scoped | #640 |
| Authoring and projection | One fixture save/reload; not a universal editor or modifier audit | #641, #642 |
| Broader catalog (pp. 213–231) | 18 existing rows only; 49 published diagnostics are not 49 ready offers | #643 |
| Specialized gear and release | Three builder routes, no purchases; no production/cross-user certificate | #644, #645 |

Run from the repo with the loopback Vite fixture started as above:

```sh
npx vitest run src/modules/character-assets/domain/{equipment-catalog,canonical-asset-pricing,operational-equipment-capability,chapter-7-baseline}.test.ts 'src/app/api/inventory/[characterId]/route.test.ts'
(
  printf 'const catalogOptions={port:19715,spaceName:"Inventory 635 isolated audit",evidence:"/tmp/inventory-635"};\n'
  cat tools/benchmarks/inventory-browser/equipment-catalog-ego.mjs
) | ego-browser nodejs
```

The browser outputs the full price census and timing for opening the
dialog and changing a quote. These include driver/polling overhead and
are not timing budgets. Focused Vitest: 32 tests passed in five files.

For the hosted-path case, start the dedicated demo emulators and run the
command in the [fixture README](../../tools/benchmarks/inventory-browser/README.md)
with `-t 'round-trips an owned catalog customization'`. One targeted test
passed (eight unrelated cases filtered).

### Follow-up traceability coverage

The versioned matrix also indexes each of INV-R01–R12 and A01–A25 under
`followUpTraceability635`. Requirement-to-ticket links in that index come
from the follow-up ticket bodies; they do not establish the wording or
acceptance outcome of each research ID. #635 mentions A01–A04 as a group.
Neither #635 nor the checked follow-ups identifies the individual
definitions of A05–A25; #645 owns reconciliation and final disposition.
No pages are attributed to undefined IDs. Keep the historical finding
and Q-case indexes separate rather than guessing an A-to-Q crosswalk.

### Current-main hosted route recheck for #635

At baseline `5e3d9ba6d7f92157202e884e3e22a4c8bbfa9e44`, the released catalog
registry and display component were unchanged from the original #635 audit.
The dedicated demo Auth/Firestore suite now saves each of the ten matched
models through the actual authenticated Inventory POST handler, with an
independent funded sheet per model. It checks the exact derived quote,
incremented version, and source lineage on hydration. The targeted suite
passed both the ten-model test and the previous shield customization
and rejection regression (eight unrelated cases filtered).

Use the same emulator command with Vitest filter
`-t 'admits all ten matched catalog models|round-trips an owned catalog customization'`.
This is readiness evidence for the current released registry, not a live
incident reproduction, a claim about unknown research definitions, or a
reason to change runtime pricing.
