# PR #483 — canvas management (draft, desktop evidence)

RedSprite Windows / Edge, 1440 × 900. The fixture mounts the actual `EncounterLiveConsole` from `60e88d2666efdf3af8cf1cc93af285fe599da07e` with synthetic tabletop state, in-memory encounter and marker handlers, and a stubbed map-art transport. It is not a live account or Firebase proof.

- **Note:** right-click → Mestre → Mover → Confirmar moves only after confirmation. Drag → Escape → release reverts the preview without a position change; a separate intended drag commits.
- **Token:** the standard context groups Move and Remove under Mestre.
- **Image:** context shows the same management group. Canceling a proposed move sends no art write.
- **Overlap:** Ajustes do mapa → Selecionar peça sobreposta lists the currently mounted kinds; selecting an image exposes its existing controls and does not write.
- **Limits:** opening image actions immediately after Escape from nested token actions can leave both menu trees visible; explicitly clicking outside before changing context closed the previous menu in this run. Hosted role/race/reload and physical mobile are not represented. Published code and issue remain draft/open.

Additional cases on the same code:
- **Remote vehicle, 1440 × 900:** the shared menu and pointer drag changed the vehicle position, with the controller token unchanged.
- **Touch, 390 × 844:** a GM opened a visual mount's management actions; a guest opened the note read-only, without the Mestre menu or an editable field.
- **Synthetic crowded-board selector:** 60 extra synthetic notes, three open-to-visible trials (437, 398, 415 ms; median 415 ms). A smoke measurement of this selector on RedSprite, not an application-wide or production latency benchmark.
- **Local concurrency:** two independent local repository clients issuing a move with the same encountered version produced exactly one committed move and one stale refusal.

## Menu transition and cross-client reload, exact cabef30565f59602eefb63581f662e8df8e1ebe5

- **Previous two-menu observation resolved:** nested token submenu → Escape → right-click image → right-click token → right-click image. Each target has the only accessible Mestre entry; no outside dismissal between swaps. The application unmounts the displaced tree immediately rather than retaining a closing Radix submenu.
- **Independent browser contexts, 1440 × 900 GM and 390 × 844 guest:** the GM moved one note one square. A separate guest context saw the result and retained it after reload. An older version received an HTTP 409 and the fixture state did not advance again. This was a synthetic same-origin HTTP compare-and-set, not the deployed Firebase project.
- **Turn and rider reducer:** position change moves the existing linked passenger with the independent remote vehicle, leaves the pilot token still, and leaves active participant, round, initiative and action budgets unchanged. Reattaching while separated remains rejected.

## Placement matrix and isolated Firebase verification

| Placed kind | Placement authority and management | Coverage / restriction |
|---|---|---|
| PC and NPC token; vehicle linked to a sheet | Encounter event position and tabletop instance removal, managed by the GM | Stable participant ID; authorized owner action remains separate. A current combatant cannot be removed before ending their turn. |
| Separate remote vehicle proxy | Existing remote vehicle position and reattachment via its controller participant ID | Independent canvas identity; moving carries existing riders without moving the controller. Reattachment only where vehicle and controller meet. Whole vehicle removal is blocked while passengers are aboard, requiring the existing disembark action. |
| Regular inanimate props | Scene library object becomes an encounter participant; remove parks that instance rather than deleting its source | Generic token menu / drag; existing object mechanics retained. |
| Notes and simple visual mounts | Versioned scene-marker command; assets remain in scene library | Independent marker identity, shared menu and drag. Same-name notes verified independently. |
| Drawings and placed map images | Existing revisioned map-art documents / image attachments | Shared selection/menu/explicit move, art-level drag/resize and named delete. A transient pointer or draft stroke is not a placed object. |
| Sustained objects from Criar | Rules entity owned by the sustained effect and active sheet | Token/menu identifies fixed status. Generic reposition/removal is blocked; existing eligible **Mover Objeto** power can move it (Deluxe p.154), and normal damage/sustain lifecycle determines destruction or expiry. No voluntary end-effect command exists in this flow. |
| Terrain/coverage settings, derived cloud/area indicators, grid, placement/selection previews | Dedicated scene/ability settings or derived overlays | Not independently selectable placed instances; no canvas-object delete/move added. |

At exact `cabef305`, two separate Firebase client app instances with synthetic accounts connected to local Auth + Firestore using the real Next route handlers. The guest was denied writes; a live subscription observed the GM move independently identified notes. Concurrent move/delete submitted using one version produced one committed change and one HTTP 409. The resulting removal survived a fresh guest sign-in and read. The independent remote vehicle carried the rider without moving the controller or taking the rider's active turn. Outdated position, current-turn removal and a vehicle with a passenger aboard were rejected. The emulator run deliberately did not bypass disembark or engine restrictions. No production access or writes were used.

Full issue acceptance still requires documenting and checking any remaining authorized management UX, additional hosted-equivalent kind coverage and the before/after busy-scene comparison; a green PR alone does not close #480.

### Full local Auth + Firestore run

The later run completed with exit code 0. After verifying that neither the current combatant nor an occupied vehicle could be removed, the fixture advanced two legal turns, used the guest's existing **Desembarcar** action, and then removed the unoccupied vehicle as GM. The guest's live subscription and subsequent store read agreed. The rider stayed on its existing turn and table membership did not change.

Reproduce from the source checkout using [canvas-emulator.cjs](./canvas-emulator.cjs) and a Firebase config binding Auth and Firestore to loopback, with the checkout's Firestore rules and indexes:
```text
firebase --config <loopback-config> --project demo-midnight emulators:exec --only auth,firestore "node <canvas-emulator.cjs>"
```
Recorded on RedSprite with Firebase CLI 14.22, Java 17 (`-Xms64m -Xmx320m`); CLI 15 requires Java 21. The script asserts loopback emulator hosts, creates only random synthetic addresses and local fixtures, and loads exact source route handlers. No production services or real accounts are needed.

## Offscreen management and legal Create movement — exact 97e7d3dbaa7a5bf48c90dc6bcb75e06adeeb2ffb

- **Locate:** Ajustes do mapa → Localizar peça na mesa. Mounted Edge verified a note far outside the initial viewport is listed, brought onscreen with a camera-only pan, and selected. Zoom and the note’s persisted coordinates were unchanged, and no position or art request was sent. The catalog indexes token/mount/marker positions and the existing image/stroke metadata streams rather than introducing per-object subscriptions.
- **Fixed Create token:** right-click → Mestre → Mover com Mover Objeto. Mounted Edge opened the existing power panel on the exact created token; only applicable Move Object options remained, and submitting sent the existing rule event for that token. This does not authorize free movement or direct deletion, and there is no new voluntary-dismiss rule. Existing effect expiration, damage and active-sheet rules still apply.
- **Comparable picker smoke:** RedSprite Edge at 1440 × 900, same 60 visible synthetic notes plus the same offscreen sample, one discarded warm-up and seven elapsed browser-action-to-visible trials, no network writes. Baseline `cabef30565f59602eefb63581f662e8df8e1ebe5`: 360/337/424/366/380/355/357 ms, median 360 ms. Candidate `97e7d3dbaa7a5bf48c90dc6bcb75e06adeeb2ffb`: 366/402/333/357/316/294/336 ms, median 336 ms. The ranges overlap; this is a selector regression smoke check, not evidence of faster network or whole-table responsiveness.

### Full authenticated artwork persistence

On the exact candidate `97e7d3dbaa7a5bf48c90dc6bcb75e06adeeb2ffb`, the extended [loopback harness](./canvas-emulator-art.cjs) exited successfully. Through the real route handlers with separate GM and player Auth clients, the player’s Firestore subscription saw stroke creation, a revisioned move and deletion. A guest move and a stale delete were refused. The real PNG upload was normalized and readable as a member; an image move reached the live player and was present on a fresh client read. A stale delete was refused, then the current revision was removed and its private binary returned HTTP 404. Notes, concurrent writes, and remote vehicle/rider/turn scenarios passed again in the same run. Run it under the same local emulators:exec command above, substituting the extended harness filename. No production service was used.

## Captured drop and keyboard focus review — exact 2f2b45d582673ca13fbcf8d20fca305c39cbc3f9

Mounted Edge at 1440 × 900 dragged a persistent note across the board, then released on the mount’s actual three-dot action button inside the map viewport. The real release hit was that control; the note returned to its start and emitted no write. Releasing the same note on a bare grid cell next emitted exactly one marker-position command. The pure hit classification also verifies intentional token, note and backdrop body overlaps remain valid while neighboring menu and resize controls are excluded.

Keyboard Escape in the locator returned focus to its own trigger without panning. Selecting the distant note panned the camera and focused that exact newly mounted piece. Opening its Move dialog, proposing a direction and choosing Cancel again restored that note’s focus, and made no additional write. This is the actual mounted console with synthetic scene state; the earlier Auth/Firestore route evidence is separate.
