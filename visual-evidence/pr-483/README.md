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
