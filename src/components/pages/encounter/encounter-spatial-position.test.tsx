import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-spatial-position.tsx", import.meta.url),
  "utf8",
);

describe("EncounterSpatialPosition", () => {
  it("exposes readable legacy and coordinate states", () => {
    expect(source).toContain("Coordenadas espaciais");
    expect(source).toContain("pés · y");
    expect(source).toContain("posição não definida");
    expect(source).toContain("Salvar posição");
    expect(source).toContain("Limpar posição");
  });

  it("renders square cells and square tokens with hover details", () => {
    expect(source).toContain("Grid quadrado infinito");
    expect(source).toContain('data-map-cell="true"');
    expect(source).toContain("aspect-square");
    expect(source).toContain("getTokenFootprint");
    expect(source).toContain("sizeRank");
    expect(source).toContain("visibleMap.cellSize");
    expect(source).toContain("rounded-md");
    expect(source).toContain("group-hover:opacity-100");
    expect(source).toContain("group-focus-within:opacity-100");
    expect(source).not.toContain("HEX_CLIP_PATH");
    expect(source).not.toContain("clipPath");
    expect(source).not.toContain("MAP_COLUMNS");
  });

  it("groups uncommon action variants without hiding the action families", () => {
    expect(source).toContain('id: "nullify-group"');
    expect(source).toContain('id: "team-attack-group"');
    expect(source).toContain("submenu: nullifyActions");
    expect(source).toContain("submenu: teamAttackActions");
  });

  it("allows the administrator to drag a token directly onto a cell", () => {
    expect(source).toContain('role="grid"');
    expect(source).toContain('role="gridcell"');
    expect(source).toContain("draggable={canDrag && !isApplying}");
    expect(source).toContain("handleDragStart");
    expect(source).toContain(
      "event.dataTransfer.setData(DRAG_DATA_KEY, participantId)",
    );
    expect(source).toContain("onDragOver={handleDragOver}");
    expect(source).toContain(
      "onDrop={(event) => handleDrop(event, cell.x, cell.y)}",
    );
    expect(source).toContain("Arraste qualquer token diretamente");
    expect(source).not.toContain("moveSelectedParticipant");
  });

  it("windows the infinite canvas and keeps navigation local to the camera", () => {
    expect(source).toContain("getVisibleSquareMap");
    expect(source).toContain("visibleMap.cells.map");
    expect(source).toContain("onPointerMove={handlePointerMove}");
    expect(source).toContain("onWheel={handleWheel}");
    expect(source).toContain("ResizeObserver");
    expect(source).toContain("MIN_ZOOM");
    expect(source).toContain("MAX_ZOOM");
    expect(source).toContain("event.ctrlKey || event.metaKey");
    expect(source).not.toContain("MAP_ROWS");
  });

  it("sends only administrator set-position events", () => {
    expect(source).toContain('type: "set-position"');
    expect(source).toContain("position: { x, y }");
    expect(source).toContain("position: null");
    expect(source).toContain("isAdministrator");
    expect(source).toContain("disabled={isApplying}");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("geometry");
    expect(source).not.toContain("radius");
  });

  it("keeps size changes in the canonical encounter event boundary", () => {
    expect(source).toContain('type: "set-size-rank"');
    expect(source).toContain("getEffectiveCharacterSizeRank");
    expect(source).toContain("Aumentar tamanho");
    expect(source).toContain("Reduzir tamanho");
    expect(source).not.toContain("setTokenScale");
  });

  it("exposes administrator line-of-effect blocker controls", () => {
    expect(source).toContain("Barreiras de linha de efeito");
    expect(source).toContain('type: "add-line-of-effect-blocker"');
    expect(source).toContain('type: "remove-line-of-effect-blocker"');
    expect(source).toContain("lineOfEffectBlockers");
    expect(source).toContain("Ponto inicial X (pés)");
    expect(source).toContain("Ponto final Y (pés)");
    expect(source).toContain("linha de efeito");
  });

  it("exposes administrator per-sense concealment controls", () => {
    expect(source).toContain("Ocultação por sentido");
    expect(source).toContain("perceptionBlockers");
    expect(source).toContain('type: "add-perception-blocker"');
    expect(source).toContain('type: "remove-perception-blocker"');
    expect(source).toContain("sentido");
    expect(source).toContain("participantId");
  });
});
