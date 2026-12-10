# PR #483 — canvas management (draft, desktop evidence)

RedSprite Windows / Edge, 1440 × 900. The fixture mounts the actual `EncounterLiveConsole` from `60e88d2666efdf3af8cf1cc93af285fe599da07e` with synthetic tabletop state, in-memory encounter and marker handlers, and a stubbed map-art transport. It is not a live account or Firebase proof.

- **Note:** right-click → Mestre → Mover → Confirmar moves only after confirmation. Drag → Escape → release reverts the preview without a position change; a separate intended drag commits.
- **Token:** the standard context groups Move and Remove under Mestre.
- **Image:** context shows the same management group. Canceling a proposed move sends no art write.
- **Overlap:** Ajustes do mapa → Selecionar peça sobreposta lists the currently mounted kinds; selecting an image exposes its existing controls and does not write.
- **Limits:** opening image actions immediately after Escape from nested token actions can leave both menu trees visible; explicitly clicking outside before changing context closed the previous menu in this run. Hosted role/race/reload and physical mobile are not represented. Published code and issue remain draft/open.
