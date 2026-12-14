# Mesas performance characterization (#502)

## Responsibility and update boundaries

| Boundary | Responsibility | Update cadence / observable |
| --- | --- | --- |
| `src/app/dashboard/mesas/page.tsx` → `EncounterPage` | Routes the optional initial Mesa identifier and owns repository-backed available-table state, selection and command handoff. | Mount or selected route; repository updates can publish an updated list/document. |
| `firebase-encounter-repo.ts` → `watchDiscoveredTables` | Authenticated discovery gates per-document listeners; permission loss/stale callbacks, ordering and publication are separate from Firestore decoding. | Discovery poll (default 6 s) plus eligible document snapshots; identical references in the same order are not published again. Repository also sorts published documents and handles active-trait projection. |
| `EncounterLiveConsole` | Composes controls, selection, settings, turn actions and permission-driven availability; hands accepted commands to its parent. | Local state/prop changes; selection or a panel is not itself a server write. The active document changes after a committed command. |
| `EncounterSpatialPosition` and map/tray components | Own camera, canvas hit-testing, token previews, pointer capture and visual overlays; emit position commands only on valid commits. | Pointer input can arrive faster than paint; pan uses a single scheduled frame for pending input. A drop commits once, while keyboard pan and zoom are local. |
| Encounter reducer, repository and authenticated routes | Apply authoritative state transitions/version checks and store or publish them to each authorized client. | Committed commands/state updates; must be tested separately from a single client fixture. |

The only product change in this slice is the discovery watcher's snapshot publication: one iteration replaces the readiness materialization and per-document temporary arrays. The focused tests cover identical publication behavior, incoming order, initial readiness, null values, permission removal and failure recovery. The map, live console, routes, permissions, layout, and reducer are unchanged; do not attribute a time difference in the browser matrix to this watcher because the fixture mounts the console directly.

## Verified watcher benchmark

Moto G6 Plus, Debian/Termux, Node 22.24.0. Baseline `a144a56`, candidate
`71a02e5`. The real watcher processed 4,000 callbacks per sample; seven
samples per condition with a warm-up and alternating variant order. The
benchmark asserts the same publication count and input-relative order before
and after. Values are median milliseconds per batch, not latency per action.

| Published documents | Same-reference snapshots, before → after | Changed snapshots, before → after |
| ---: | ---: | ---: |
| 8 | 19.71 → 4.57 | 20.51 → 5.44 |
| 32 | 43.12 → 9.40 | 44.20 → 9.31 |
| 128 | 154.99 → 34.34 | 151.73 → 32.75 |
| 512 | 575.92 → 139.35 | 568.70 → 141.76 |

The 512-document row is a stress case, not the number of pieces on one table.
These measurements do not include Firestore, the repository's sorting, React,
layout, or paint.

```sh
base_source="$(mktemp --suffix=.ts)"
git show a144a56:src/services/repository/discovered-tables-watch.ts > "$base_source"
node --experimental-strip-types tools/benchmarks/mesa-discovery.mjs \
  "$base_source" src/services/repository/discovered-tables-watch.ts
rm "$base_source"
```

## Reproduction

Run on the Moto G6 Plus, with Debian inside Termux, Firefox ESR, Python 3 and Node 22+. Use only fictional fixture data. The run does not need authentication or external services. One headless Firefox instance runs at a time; turn off any other local benchmark or build first. The source and fixture must have compatible versions. Run from the fixture checkout's root.

```sh
# Same browser/viewport and commands for each revision. This is a fixture-only build.
export MESA_DIST=/tmp/mesa-browser-dist
node node_modules/vite/bin/vite.js build --config tools/benchmarks/mesa-browser/vite.config.mjs
python3 -m http.server 19502 --bind 127.0.0.1 --directory "$MESA_DIST" &
server=$!
trap 'kill "$server"' EXIT
python3 tools/benchmarks/mesa-browser/run.py --sizes 8 64 --trials 3 --width 1024 --height 720
```

To use a separate baseline checkout while keeping identical fixture code, set `MIDNIGHT_SOURCE` to its absolute path before building; rebuild into a distinct `MESA_DIST`. To collect visual evidence (preferably in a separate run so screenshot work doesn't affect times), pass `--screenshots /tmp/mesa-browser-evidence`. Use distinct WebDriver ports when running other headless sessions. Profiles are disposable and not stored with evidence.

- Cold open uses a fresh Firefox profile. Warm open changes only a fixture query marker in the same profile, reusing the same assets. Report navigation time to the first console commit, not browser startup or a Next/Firebase route request.
- 8 or 64 fictional combat participants, fixed grid, no remote resources or credentials. Timing starts with the browser's action and stops when the expected observable state is first available. The move sample uses the actual pointer release timestamp and the React state commit, excluding the WebDriver round-trip. Other interaction samples can include the next animation frame. These are not rendering CPU or production latency measurements.
- 12 keyboard-pan events must change the camera and preserve focus; zoom changes grid size; a selected token exposes its selected state; a genuine Firefox pointer drag must write exactly once on release; map adjustments expose their open state; next turn must commit exactly once and make the expected participant active.
- Raw trial timings are printed in milliseconds, followed by median/min/max for each scene. `--trials 3` is the minimum comparison; use more trials if ranges overlap. Treat overlapping/noisy samples as a characterization, not a performance improvement.

### Paired comparison

Prefer paired runs for a change that could affect the browser interactions. Build the two revisions with the same fixture checkout into separate directories (for example, set `MIDNIGHT_SOURCE` and `MESA_DIST` for each build). Serve those directories on two loopback ports with the same static server and cache behavior; keep the browser binary, device, viewport, and fixture constant. Record both source SHAs with the raw output:

```sh
python3 tools/benchmarks/mesa-browser/run.py \
  --url http://127.0.0.1:19502/tools/benchmarks/mesa-browser/index.html \
  --compare-url http://127.0.0.1:19503/tools/benchmarks/mesa-browser/index.html \
  --sizes 8 64 --trials 5 --width 1024 --height 720 > paired.jsonl
```

Each pair uses two fresh Firefox profiles and the same scene and viewport, then reverses the start order for the next pair. Pairing reduces run-order bias, but does not remove all environmental noise. Summary rows contain the median and observed range for each build, the median of the same-pair candidate-minus-baseline differences, and a range overlap flag. Negative deltas indicate lower observed timings, not proof of a speedup. Overlapping ranges, small differences, or inconsistent pairs warrant more trials rather than a speed claim. The runner rejects fewer than three pairs and forbids screenshot capture during paired runs; collect visual evidence separately.

Runner test without Firefox: `python3 -m unittest discover -s tools/benchmarks/mesa-browser -p test_run.py`.

## Browser reference run

Moto G6 Plus, Firefox ESR 153.9.0 headless, 1024 × 720, three valid trials per scene. All eight checks passed in each trial, including exactly one write each for drag and turn, zero writes for local interactions, and no uncaught JavaScript errors. Raw output: [moto-g6-reference.jsonl](./moto-g6-reference.jsonl). Values are milliseconds (median and observed minimum–maximum).

| Interaction | 8 tokens | 64 tokens |
| --- | ---: | ---: |
| Cold console open | 3047 (2654–3186) | 2636 (2510–2825) |
| Warm console open | 2238 (1974–2674) | 2831 (2048–3238) |
| 12-event keyboard pan | 160 (89–192) | 180 (172–190) |
| Zoom | 119 (78–229) | 232 (222–232) |
| Select token | 200 (168–329) | 378 (332–468) |
| Pointer drag release | 105 (95–125) | 232 (221–270) |
| Open map adjustments panel | 464 (243–482) | 404 (401–413) |
| Advance turn | 133 (110–188) | 438 (396–460) |

This is a reference characterization, not a browser before/after claim. The reference build used the production console/domain code at `edde331` and the synthetic preview callbacks; the subsequent type-only completion of the fixture's unused actions does not affect an exercised path. Opening itself varies enough that the small and dense ranges overlap; individual timings are neither service-level targets nor production measures.

## Limits

The fixture uses the real console, spatial controls and reducer but an in-memory state adapter. It does not measure auth/routing, Firestore, multi-client propagation, production rendering, all mobile touch behaviors, or complex art/scene datasets. Actual two-account synchronization, server authorization, full-route open, and responsive visual equivalence require separate authenticated integration evidence before expanding the performance claim.

For interaction coverage in the mixed tabletop scene, see the separate [regression harness](REGRESSIONS.md).

### Explicit selection boundaries

Run the loopback regression fixture with `MESA_REGRESSION=1 MESA_BENCH_PORT=19768`.
`ego-browser nodejs < tools/benchmarks/mesa-browser/clear-selection-ego.mjs`
checks the absence of an initial selection, empty ground, menu/Escape priority,
remote, note, group, art removal and zero game writes across desktop, phone and
short landscape. Use `clear-selection-gecko.cjs` in a separate disposable Gecko
BiDi session on port 19769 for real pointer events in a second engine.

### Icon-only desktop tool rail (#612)

Start the loopback regression fixture with `MESA_REGRESSION=1 MESA_BENCH_PORT=19771`.
Run `ego-browser nodejs < tools/benchmarks/mesa-browser/icon-tool-rail-ego.mjs`
for desktop row targets, constrained vertical scrolling and brush clearance.
The same run validates actual hover/focus dismissal, wrapped touch controls,
a short image/layers tap versus hold, cancellation on movement and the existing
mobile command bar. Captures and event assertions use only the synthetic board.
