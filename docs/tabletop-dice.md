# Optional tabletop dice presentation

The existing authorized roll is canonical. A presentation receives its
consumed d20 faces; it never draws dice or changes checks, modifiers, totals,
or combat state.

## Renderer evaluation

- The [Dice Box Three.js readme](https://github.com/3d-dice/dice-box-threejs#predetermined-outcomes)
  documents forced outcomes. [Its package](https://www.npmjs.com/package/@3d-dice/dice-box-threejs)
  declares MIT, Three.js and Cannon ES. The npm registry reported 3,387,872
  unpacked bytes, excluding dependencies. That is distributed package size,
  not a network or runtime bundle benchmark.
- The [Babylon-based Dice Box package](https://www.npmjs.com/package/@3d-dice/dice-box)
  reported 11,401,536 unpacked bytes, excluding dependencies. The upstream
  [deterministic outcomes request](https://github.com/3d-dice/dice-box/issues/47)
  is still open. Repeating a sequence is not equivalent to forcing a supplied face.
- The in-house prototype projects a triangulated icosahedron into a compact
  2D canvas. Each of the 20 requested faces is tested at rest. The prototype's
  esbuild-minified module plus mesh is 4,010 bytes, 2,143 gzipped, excluding
  React/runtime, which the app already uses. No textures, shaders, remote assets,
  native physics, WebGL or new dependencies. Size is a standalone prototype
  measurement; hosted incremental cost and rendering will be measured separately.
- Neither package was installed or executed. External asset licenses, runtime
  provenance and transitive supply-chain checks are not asserted as passed.
  Prefer the in-house prototype if desktop/mobile validation confirms legibility
  and cost; don't add a dependency without a measured advantage and full review.

## Roll source inventory (current wiring)

| Source | What is presented | Audience |
| --- | --- | --- |
| Stand-up Acrobatics, including a failed check with no new map version | The actual die returned with the regular check result | Only the requesting viewer |
| Damage attacks, including direct, split, multiattack, vehicle and object variants that produce an attack check | Each actual attack die in the resolved attack. Never a fixed/routine/automatic result or a defender's die | Only the requesting attacker; no private resistance or counter data |
| Vehicle maneuver and opposed pursuit | Exact published die faces already in the committed table state; pursuit includes actual opposed draws and any rolled tiebreak | Existing authorized table viewers, subject access, and independent GM broadcast |
| Initiative | Actual initial dice and real tiebreaks only for visible subjects with already-published initiative profiles and totals; skip fixed initiative and automatic Seize Initiative | Existing authorized table viewers and the starting GM’s broadcast choice |
| Wake hearing, resistance or countering not already in a classified result | No presentation yet: outcomes/totals don't establish permission to show raw dice | Not published |

Presentation delivery is optional and intentionally separate from ordinary
roll resolution and audit. Published receipts are written post-response only
while the matching encounter version is still current. Shared publication
requires all relevant subjects to be available to the table. A private result
returned by the ordinary action may animate locally even without changing
encounter state. Neither path reads a history upon first connection.
