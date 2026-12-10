import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-spatial-position.tsx", import.meta.url),
  "utf8",
);

describe("EncounterSpatialPosition", () => {
  it("exposes readable legacy and coordinate states", () => {
    expect(source).toContain("Área interativa do mapa");
    expect(source).toContain("pés · y");
    expect(source).toContain("posição não definida");
    expect(source).toContain("Salvar posição");
    expect(source).toContain("Limpar posição");
  });

  it("renders square cells and square tokens with hover details", () => {
    expect(source).toContain('aria-label="Controles do mapa"');
    expect(source).not.toContain("células\n            visíveis");
    expect(source).not.toContain("Crosshair");
    expect(source).not.toContain("border-primary/25 bg-slate-950/85 px-3 py-2");
    expect(source).toContain('data-map-grid="true"');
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

  it("keeps uncommon action families available outside the target menu", () => {
    const console = readFileSync(new URL("./encounter-live-console.tsx", import.meta.url), "utf8");
    expect(console).toContain("Ações avançadas");
    for (const name of ["nullify-area", "nullify-simultaneous", "team-damage", "team-affliction", "team-weaken"])
      expect(console).toContain(`"${name}"`);
  });

  it("offers vehicle movement through the action boundary", () => {
    expect(source).toContain('"vehicle-move"');
    expect(source).toContain("Mover veículo");
    expect(source).toContain('onOpenAction("vehicle-move")');
    expect(source).toContain("currentUserId");
  });

  it("lets the administrator drag a free token with smooth cell snapping", () => {
    expect(source).not.toContain('role="gridcell"');
    expect(source).toContain("onKeyDown={handleMapKeyDown}");
    expect(source).toContain("handleTokenPointerDown");
    expect(source).toContain(
      "canDrag && !isApplying && passengerCarrierLabel === undefined",
    );
    expect(source).toContain("setPointerCapture");
    expect(source).toContain("getPointerCell");
    expect(source).toContain("tokenDragPreview");
    expect(source).toContain('data-map-drag-preview="true"');
    expect(source).toContain("transition-[left,top]");
    expect(source).toContain("onPointerUp={handlePointerUp}");
    expect(source).toContain("onPointerCancel={handlePointerCancel}");
    expect(source).toContain(
      "onContextMenu={(event) => event.preventDefault()}",
    );
    expect(source).toContain("modal={false}");
    expect(source).toContain("dataTransfer.types.includes(TABLE_PIECE_MIME)");
    expect(source).not.toContain("draggable={canDrag");
    expect(source).toContain("onDrop=");
    expect(source).toContain("<TablePieceTray");
    expect(source).not.toContain("moveSelectedParticipant");
  });

  it("keeps embarked participants selectable for their own actions", () => {
    expect(source).toContain("indexPassengerOffsets(participants)");
