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
| Linked attacks, Affliction, Weaken and Nullify attack checks | The actual attack faces; no automatic/routine outcome or target/opposed saves | Only the requesting attacker |
| Healing, including its actual touch check at distance | Exact consumed healer dice; modes without a check have no presentation | Only the requesting healer |
| Active resistance via Recover or Extra Effort | The single raw face consumed by the server, if the requester owns the resisting sheet | Only the requester |
| Wake Hearing | The single face consumed by the authoritative check, when one was needed | Only the adjudicating GM |
| Luck and standalone adventure checks | Exact newly drawn initial or raw reroll (not its adjusted result); no replay or refresh animation | Only the requesting viewer |
| GM approval of a pending Countering check | Exact first and second draws and any real tiebreak, only on a fresh decision | Only the approving GM with access to the subjects |
| Aid, first Trip attack, Feint and Demoralize | Only the supporting, attacking or acting character's classified d20; no automatic outcomes, defender dice or opposed tiebreaks | Only the requesting actor |
| Team Damage, Affliction, and Weaken | Only the initiating member's actual attack die; no ally dice, fixed checks or target resistance | Only the requesting actor |
| Area and simultaneous Nullify | Caster's area power check or simultaneous attack check, never target rolls | Only the requesting caster |
| A private information opportunity | Its single actual skill-check face, not the result, topic or any private narrative | Only the adjudicating GM |
| Inventions | An actual newly drawn completion check, not a fixed routine result or a later status refresh | Only the owning GM already authorized to see the ruling |
| Environmental hazard resolution | Only actual draws from this resolution, including a real second chance and dependent saves, never a repeated receipt | Only the adjudicating GM |
| Hero Point instant counter | Both actual opposed dice and an actual tiebreak, only on newly approved adjudication | Only the adjudicating GM |
| Interpose continuation | Actual resistance draws of the resolving target, not the original attack or any pre-generated value | Only its owner or the adjudicating GM |
| Concealed sensory checks | Intentionally keep underlying dice and action metadata inside the existing private adjudication, without adding a presentation channel | Never |
| Secret Assessment | Deliberately excluded: its existing flow does not disclose the underlying secret dice | Never |
| Slam, finishing attacks and attacks with scene objects | Actual initiating attack check and, on Slam, any actual recoil save of that same attacker; a routine finishing attack produces no synthetic face | Only the requesting actor |
| Takedown, Grab, Fast Grab, Escape, Disarm, counter-disarm and weapon reactions | The explicit acting character’s real checks only; no Defender, resistance, weapon damage save or opposed tiebreak from a different actor | Only the requesting actor |
| Redirect a missed attack | The repeated check belongs to the original attacker, not the redirecting character. Ambient damage and drag resistance from a different actor are likewise not treated as initiator rolls | Not published to the requester |
| Revive treatment, contextual Daze, social interaction, favor and Fascinate adjudication, vehicle collision | Only current, genuinely consumed raw dice; no duplicate ledger outcome, ambient roll, or concealed observation | Only the adjudicating GM, with access to the involved subjects |
| Veiled Hide in Plain Sight / meditation observation, autonomous turn maintenance (recovery, clouds, secondary and homing damage), and derived defenses/resistance belonging to a different actor | These can include concealed or third-party checks. Neither an outcome/total nor advancing the turn establishes that the requester is allowed to see the underlying faces | No additional broadcast or presentation to the requester |

Presentation delivery is optional and intentionally separate from ordinary
roll resolution and audit. Published receipts are written post-response only
while the matching encounter version is still current. Shared publication
requires all relevant subjects to be available to the table. A private result
returned by the ordinary action may animate locally even without changing
encounter state. Neither path reads a history upon first connection. The connection anchors
its cursor to the authoritative encounter version for that first poll, so
even a later write of a pre-connection roll is skipped. The commit captures
the originating GM's sharing permission; delivery still checks that the GM
is sharing now. An old private roll cannot become shared through a delayed
write. At most six dice animate; every additional face is shown as an
individual compact tile, with no per-tile animation loop.
