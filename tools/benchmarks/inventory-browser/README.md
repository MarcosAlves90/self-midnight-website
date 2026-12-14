# Inventory cover regression

## Real localhost route handoff

Use Node 20 and an installed Java version supported by the Firebase emulator.
Start a fresh demo project with Auth bound to `127.0.0.1:19555` and Firestore
bound to `127.0.0.1:18555`, using the repository's Firestore rules. Then run:

```sh
MIDNIGHT_INVENTORY_EMULATOR=1 FIREBASE_PROJECT_ID=demo-midnight-inventory-555 \
  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:19555 \
  FIRESTORE_EMULATOR_HOST=127.0.0.1:18555 \
  npx vitest run src/app/api/inventory/inventory-cover-emulator.test.ts
```

The case calls production upload and inventory route functions with real local
Auth tokens, reads the reservation and attachment from the real emulator,
and substitutes only the external image provider. It covers creation,
replacement, a revision conflict, a normal admin edit, rejection of a new
managed upload by an admin on another account, deliberate removal of an
unattached image, and preservation of a bound image.

## Ego visual fixture

Use a scratch directory with a disposable loopback TLS key/certificate and a
small synthetic JPEG; no customer files, cloud credentials or production
calls. Set `INVENTORY_FIXTURE_TLS_KEY`, `INVENTORY_FIXTURE_TLS_CERT`, and
`INVENTORY_FIXTURE_JPEG` to those paths, then run:

```sh
npx vite --config tools/benchmarks/inventory-browser/vite.config.mjs
```

In a disposable Ego space, pass the same fixture JPEG through:

```sh
{
  printf '%s\n' 'const coverOptions = {"space":21,"jpeg":"/tmp/fictional-cover.jpg","evidence":"/tmp/inventory-cover"};'
  cat tools/benchmarks/inventory-browser/cover-ego.mjs
} | ego-browser nodejs
```

The Vite page mounts the real Inventory component. The fixture stubs only
identity and transport, and serves the synthetic JPEG through loopback HTTPS
so a real image load can be verified after reload. The script restores the
disposable browser's certificate behavior after the check. It covers desktop
and mobile layouts, rejected attachment preserving the draft, retry, reload,
image display in table and cards, and zero administrative uploads. Browser
transport is separate from the real Auth/Firestore integration above.

## Scene equipment and Technology repair

Use the same TLS fixture on port 19759 and run
`ego-browser nodejs < tools/benchmarks/inventory-browser/gear-lifecycle-ego.mjs`.
The mounted production Inventory and GM lifecycle containers use a synthetic
encounter store and deterministic Technology roll. At 1440, 390 and 320 px it
checks the owner's optional Mesa status, a confirmed repair, the dialog fit and
reachable submit button, availability reconciliation and temporary expiry.
The fictional sheet receives zero writes. The separate opt-in
`scope-515-emulator.test.ts` validates production route transactions with two
actual local Auth tokens.

## Equipment catalog

Run the TLS Vite fixture on port 19760 and execute
`ego-browser nodejs < tools/benchmarks/inventory-browser/equipment-catalog-ego.mjs`.
At desktop and two mobile widths this uses the real Inventory editor:
search and combined filters, printed-page preview by keyboard, cost from the
shared engine, a customized copy with preserved source, no restricted
acquisition, and vehicle/base/alternate item editor handoffs with no writes.
The actual Inventory route and Auth/Firestore fixture separately verify
authorization, stale revisions, canonical replay and origin persistence.

## Structured vehicle construction

Run the same loopback TLS fixture on port 19761 and execute
`ego-browser nodejs < tools/benchmarks/inventory-browser/vehicle-construction-ego.mjs`.
The real Inventory form tests an amphibious model at 1 desktop and 2 touch
widths. It verifies both billing modes, printed-vs-effective Swimming ranks,
the optional Remote Control price, one canonical write, and reload. The
separate Auth/Firestore fixture exercises campaign registration and two
concurrent revision-matched funding requests from actual local Auth tokens.

## Headquarters editor and campaign

Run the loopback TLS Vite fixture on port 19762 and execute
`ego-browser nodejs < tools/benchmarks/inventory-browser/headquarters-construction-ego.mjs`.
Three widths exercise the mounted editor, a 7 EP team example, priced
installations and exactly one confirmed write. The mobile campaign fixture
checks the 4/3 EP split, bounded rebuild preview and cancel. It stubs the
campaign transport; the optional actual Auth/Firestore fixture separately
tests shared and personal-alternate persistence, access and concurrency.

## Invention workshop

Run the loopback TLS fixture on port 19763 and execute
`ego-browser nodejs < tools/benchmarks/inventory-browser/invention-workshop-ego.mjs`.
The production Inventory and shared power editor are mounted with a fictional
table-project response. It checks the explicit 8 PP confirmation at 1440,
390 and 320 px, the end of temporary availability, and a 10 PP recipe draft
with 10h/40h work and a 10-round rush, without purchase/library writes from
the draft. The local Auth/Firestore suite exercises the real GM/owner
workflow and concurrent exactly-once acquisition.

### Construct and companion navigation

Set `INVENTORY_ENTITY_FIXTURE=1` and run the same loopback TLS Vite fixture on
port 19764, then run
`ego-browser nodejs < tools/benchmarks/inventory-browser/construct-companion-ego.mjs`.
The fixture uses fictional sheets and a table; it asserts owner scope, exact
links, the absence of inventory writes, permission-loss clearing, and layout
at 1440, 390 and 320 CSS pixels. Also start the Mesa browser fixture with
`MESA_BENCH_PORT=19765`: the same script verifies that the actual Session
dialog opens and focuses the construct section on landing, as a player,
without making a write.

### Responsive inventory browsing and diagnostics

Start the loopback TLS fixture with `INVENTORY_ENTITY_FIXTURE=1` and
`--port 19766`. Run
`ego-browser nodejs < tools/benchmarks/inventory-browser/inventory-browse-ego.mjs`.
The fixture exercises item categories, normalized search, table/cards,
linked sheets, the existing scoped Mesa view, pending loading, broken images
and an intentionally rejected synthetic save.
An isolated Gecko BiDi browser on loopback port 19767 can run
`node tools/benchmarks/inventory-browser/inventory-browse-gecko.cjs`
for an independent browser-engine check (no profile or production data).
