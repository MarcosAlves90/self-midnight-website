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

  it("groups uncommon action variants without hiding the action families", () => {
    expect(source).toContain('id: "nullify-group"');
    expect(source).toContain('id: "team-attack-group"');
    expect(source).toContain("submenu: nullifyActions");
    expect(source).toContain("submenu: teamAttackActions");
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
    expect(source).not.toContain("dataTransfer");
    expect(source).not.toContain("draggable={canDrag");
    expect(source).not.toContain("onDrop=");
    expect(source).toContain("Arraste um personagem para outra casa.");
    expect(source).not.toContain("moveSelectedParticipant");
  });

  it("keeps embarked participants selectable for their own actions", () => {
    expect(source).toContain("getVehiclePassengerParticipantIds");
    expect(source).toContain("passengerCarrierLabel");
    expect(source).toContain("A bordo de");
    expect(source).toContain("abrir ações disponíveis");
    expect(source).toContain("passengerOffsetX");
    expect(source).toContain("passengerOffsetY");
  });

  it("windows the infinite canvas and keeps navigation local to the camera", () => {
    expect(source).toContain("getVisibleSquareMap");
    expect(source).not.toContain("visibleMap.cells.map");
    expect(source).toContain("onPointerMove={handlePointerMove}");
    expect(source).toContain(
      'addEventListener("wheel", handleWheel, { passive: false })',
    );
    expect(source).toContain("ResizeObserver");
    expect(source).toContain("MIN_ZOOM");
    expect(source).toContain("MAX_ZOOM");
    expect(source).toContain("!event.ctrlKey && !event.metaKey");
    expect(source).not.toContain("MAP_ROWS");
  });

  it("keeps ordinary administrator position changes", () => {
    expect(source).toContain('type: "set-position"');
    expect(source).toContain("position: { x, y }");
    expect(source).toContain("position: null");
    expect(source).toContain("isAdministrator");
    expect(source).toContain("disabled={isApplying}");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("geometry");
    expect(source).not.toContain("radius");
  });

  it("submits a separate GM-confirmed versioned Teleport command", () => {
    expect(source).toContain("Usar Teleporte simples");
    expect(source).toContain('type: "teleport"');
    expect(source).toContain("gmConfirmedTeleportDestination: true");
    expect(source).toContain("expectedVersion: encounter.version");
    expect(source).toContain("currentUserId === encounter.adminId");
  });

  it("shows remote vehicles separately and configures them through the encounter event boundary", () => {
    expect(source).toContain("remoteVehicleParticipants");
    expect(source).toContain("participant.vehiclePosition");
    expect(source).toContain('key={participant.id + ":remote-vehicle"}');
    expect(source).toContain('type: "set-vehicle-position"');
    expect(source).toContain("Definir posição remota");
    expect(source).toContain("Anexar ao personagem");
    expect(source).toContain("vehiclePosition?.x");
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

  it("exposes complication adjudication only to the administrator action menu", () => {
    expect(source).toContain('"complication"');
    expect(source).toContain("Complicação / lesão duradoura");
    expect(source).toContain("allowComplication");
    expect(source).toContain("allowComplication: isAdministrator");
  });

  it("exposes narrative Hero Point grants only in administrator token menus", () => {
    expect(source).toContain('id: "hero-point-grant"');
    expect(source).toContain('onOpenAction("hero-point-grant")');
    expect(source).toContain(
      'label: ENCOUNTER_ACTION_PANEL_LABELS["hero-point-grant"]',
    );
    expect(source).toContain("allowComplication: isAdministrator");
  });

  it("offers Hero Point recovery only for the owning character with an eligible condition", () => {
    expect(source).toContain('"hero-point-recovery"');
    expect(source).toContain("getEncounterParticipantUserId(participant)");
    expect(source).toContain("isHeroPointRecoverableConditionId");
    expect(source).toContain("allowHeroPointRecovery,");
  });

  it("asserts ENCOUNTER_ACTION_PANEL_LABELS['gm-adjudication'] exists and equals 'Adjudicação GM'", async () => {
    const mod = await import("./encounter-spatial-position");
    expect(mod.ENCOUNTER_ACTION_PANEL_LABELS).toBeDefined();
    const labels = mod.ENCOUNTER_ACTION_PANEL_LABELS as unknown as Record<
      string,
      string
    >;
    expect(labels["gm-adjudication"]).toBe("Adjudicação GM");
  });
});

describe("fitParticipantCamera", () => {
  it("keeps clustered off-origin tokens on a phone-sized viewport", async () => {
    const { fitParticipantCamera, getVisibleSquareMap } = await import("./encounter-spatial-position");
    const viewport = { width: 280, height: 360 };
    const camera = fitParticipantCamera(viewport, [
      { position: { x: 25, y: 20 }, occupiedCells: 1 },
      { position: { x: 45, y: 30 }, occupiedCells: 1 },
    ]);
    const grid = getVisibleSquareMap(viewport, camera);
    expect(grid.originX + 5 * grid.cellSize).toBeGreaterThan(0);
    expect(grid.originX + 10 * grid.cellSize).toBeLessThan(viewport.width);
    expect(grid.originY + 4 * grid.cellSize).toBeGreaterThan(0);
    expect(grid.originY + 7 * grid.cellSize).toBeLessThan(viewport.height);
  });

  it("centers a real token rather than empty space for a very scattered scene", async () => {
    const { fitParticipantCamera } = await import("./encounter-spatial-position");
    const viewport = { width: 280, height: 360 };
    const first = { position: { x: 50, y: 20 }, occupiedCells: 1 };
    expect(fitParticipantCamera(viewport, [
      first,
      { position: { x: -500, y: 700 }, occupiedCells: 1 },
    ])).toEqual(fitParticipantCamera(viewport, [first]));
  });
});
