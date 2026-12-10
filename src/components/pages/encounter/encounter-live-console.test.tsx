import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(
  new URL("./encounter-live-console.tsx", import.meta.url),
  "utf8",
);

// No-DOM / hook-free test seam: testing React static render output and component functions directly without a browser DOM.

type FormComponent = (props: Record<string, unknown>) => unknown;

describe("EncounterLiveConsole", () => {
  it("keeps persisted encounters available as independently selectable maps", () => {
    expect(source).toContain("availableMaps");
    expect(source).toContain("Mapas salvos");
    expect(source).toContain("onSelectMap");
    expect(source).toContain("map.id");
  });

  it("exposes an administrator map snapshot duplication surface", () => {
    expect(source).toContain("onDuplicateMap");
    expect(source).toContain("duplicate-map-title");
    expect(source).toContain("Duplicar mapa");
    expect(source).toContain("Duplicando…");
  });

  it("keeps the map primary and mounts action surfaces on demand", () => {
    expect(source).toContain('data-encounter-canvas="true"');
    expect(source).toContain('aria-label="Mapa do encontro"');
    expect(source).toContain("EncounterSpatialPosition");
    expect(source).toContain("EncounterTurnSidebar");
    expect(source).toContain('data-encounter-controls="true"');
    expect(source).toContain("<SheetTrigger");
    expect(source).toContain("Mapas e sessão");
    expect(source).toContain("aria-pressed={isCurrent}");
    expect(source).toContain("key={encounter.id}");
    expect(source).not.toContain("sessão compartilhada · tempo real");
    expect(source).toContain("renderActionPanel");
    expect(source).toContain("EncounterDamageAction");
    expect(source).toContain("EncounterTeamWeakenAction");
    expect(source).toContain("EncounterVehicleMoveAction");
    expect(source).toContain("EncounterVehiclePassengerAction");
    expect(source).toContain("EncounterVehiclePursuitAction");
    expect(source).toContain("EncounterVehicleDeployment");
    expect(source).toContain("hasAlternateVehicleDeployments");
    expect(source).toContain("hasEncounterVehicleParticipants");
    expect(source).toContain('setOpenAction("vehicle-tools")');
    const pilotAction = source.indexOf('case "vehicle-move":');
    const tooling = source.indexOf('case "vehicle-tools":');
    expect(pilotAction).toBeGreaterThan(-1);
    expect(tooling).toBeGreaterThan(pilotAction);
    expect(source.slice(pilotAction, tooling)).toContain("<EncounterVehicleMoveAction");
    expect(source.slice(tooling)).not.toContain("<EncounterVehicleMoveAction");
    expect(source).toContain('case "vehicle-move"');
    expect(source).toContain("selectedParticipantId");
  });

  it("keeps the canvas before live updates and groups secondary tools off the map", () => {
    const canvas = source.indexOf('data-encounter-canvas="true"');
    const updates = source.indexOf('aria-label="Atualizações da mesa"');
    expect(canvas).toBeGreaterThan(source.indexOf("<EncounterTurnSidebar"));
    expect(updates).toBeGreaterThan(canvas);
    expect(source.slice(updates)).toContain("<EncounterInterposePanel");
    expect(source.slice(updates)).toContain("<EncounterExtraEffortResistance");
    const tools = source.slice(source.indexOf('closeLabel="Fechar ferramentas"'), canvas);
    expect(tools).toContain('title="Condições e recursos"');
    expect(tools).toContain('title="Planos e complicações"');
    expect(tools).toContain('title="Pontos Heroicos"');
    expect(tools).toContain("regenerationStatuses");
    expect(tools).not.toContain("<EncounterSpatialPosition");
  });

  it("exposes persisted Regeneration progress without moving rule calculation into the client", () => {
    expect(source).toContain("encounter.session?.participants");
    expect(source).toContain("regeneration");
    expect(source).toContain("Regeneração automática");
    expect(source).toContain("10 rodadas de ação");
    expect(source).toContain("persistent");
    expect(source).toContain("Incurável");
  });

  it("exposes the persisted Source and administrator access toggle", () => {
    expect(source).toContain("sourceAvailable");
    expect(source).toContain("Fonte:");
    expect(source).toContain("Liberar fonte");
    expect(source).toContain("Bloquear fonte");
    expect(source).toContain('type: "set-regeneration-source"');
    expect(source).toContain("isAdministrator");
  });

  it("mounts the administrator Equipment lifecycle adjudication surface", () => {
    expect(source).toContain("EncounterEquipmentLifecycle");
    expect(source).toContain("onApplyEvent={onApplyEvent}");
    expect(source).toContain("isAdministrator &&");
  });

  it("mounts the administrator Construct repair surface", () => {
    expect(source).toContain("EncounterConstructLifecycle");
    expect(source).toContain("isAdministrator &&");
  });

  it("mounts the administrator inanimate object lifecycle surface", () => {
    expect(source).toContain("EncounterInanimateObjectLifecycle");
    expect(source).toContain("onApplyEvent={onApplyEvent}");
    expect(source).toContain("isAdministrator &&");
  });

  it("mounts the administrator complication adjudication surface", () => {
    expect(source).toContain("EncounterComplicationAction");
    expect(source).toContain("onLoadComplicationOptions");
    expect(source).toContain("onExecuteComplication");
    expect(source).toContain('case "complication"');
    expect(source).toContain("isAdministrator");
  });

  it("mounts narrative Hero Point adjudication only for the administrator", () => {
    expect(source).toContain("EncounterHeroPointGrantAction");
    expect(source).toContain('case "hero-point-grant"');
    expect(source).toContain("onExecuteHeroPointGrant");
    expect(source).toMatch(/case "hero-point-grant":\s*if \(!isEncounterGm\) return null/);
  });

  it("mounts Hero Point recovery for the selected encounter participant", () => {
    expect(source).toContain("EncounterHeroPointRecoveryAction");
    expect(source).toContain('case "hero-point-recovery"');
    expect(source).toContain("participantId={targetParticipantId}");
    expect(source).toContain("currentUserId={currentUserId}");
    expect(source).toContain("onApplyEvent={onApplyEvent}");
  });

  it("mounts Seize Initiative setup before combat and reports automatic first action", () => {
    expect(source).toContain("EncounterInitiativeSetup");
    expect(source).toContain("!encounter.state.started");
    expect(source).toContain("encounter.state.started && (");
    expect(source).toContain("initiativeCheckSkipped");
    expect(source).toContain("sem rolagem");
  });

  it("offers legal stand-up options from the active character snapshot and reports Acrobatics", () => {
    expect(source).toContain("EncounterStandUpAction");
    expect(source).toContain("getEncounterParticipantUserId(participant)");
    expect(source).toContain("isProneCondition(condition.conditionId)");
    expect(source).toContain('type: "stand-up"');
    expect(source).toContain('stand("move")');
    expect(source).toContain("participant.standUpProfile");
    expect(source).toContain("participant.canStandUpInstantly === true");
    expect(source).toContain("updated?.standUpCheck");
    expect(source).toContain('aria-live="polite"');
  });

  it("exports EncounterGmAdjudicationAction from the module", async () => {
    const mod = (await import("./encounter-live-console")) as unknown as Record<
      string,
      unknown
    >;
    const Form = mod.EncounterGmAdjudicationAction as unknown as FormComponent;
    expect(Form).toBeDefined();
    expect(typeof Form).toBe("function");
  });

  it("renders the GM adjudication form with labeled fields", async () => {
    const mod = (await import("./encounter-live-console")) as unknown as Record<
      string,
      unknown
    >;
    const Form = mod.EncounterGmAdjudicationAction as unknown as FormComponent;
    expect(Form).toBeDefined();
    expect(typeof Form).toBe("function");
    if (typeof Form !== "function") {
      return;
    }
    const markup = renderToStaticMarkup(
      Form({
        encounter: {
          state: {
            participants: { p1: { id: "p1", label: "Test" } },
            initiativeOrder: ["p1"],
          },
        },
        selectedParticipantId: "p1",
        onApplyEvent: vi.fn(),
      }) as unknown as React.ReactNode,
    );
    expect(markup).toContain("gm-adjudication-participant");
    expect(markup).toContain("gm-adjudication-skill");
    expect(markup).toContain("gm-adjudication-specialization");
    expect(markup).toContain("gm-adjudication-task-context");
    expect(markup).toContain("gm-adjudication-gm-approved");
    expect(markup).toContain("gm-adjudication-result-summary");
    expect(markup).toContain("gm-adjudication-gm-decision");
    expect(markup).toContain('for="gm-adjudication-participant"');
    expect(markup).toContain('for="gm-adjudication-skill"');
    expect(markup).toContain('for="gm-adjudication-specialization"');
    expect(markup).toContain('for="gm-adjudication-task-context"');
    expect(markup).toContain('for="gm-adjudication-gm-approved"');
    expect(markup).toContain('for="gm-adjudication-result-summary"');
    expect(markup).toContain('for="gm-adjudication-gm-decision"');
  });

});
