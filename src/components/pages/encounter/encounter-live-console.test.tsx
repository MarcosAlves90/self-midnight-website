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
    expect(source).toContain("h-[calc(100svh-4rem)]");
    expect(source).toContain("EncounterSpatialPosition");
    expect(source).toContain("EncounterTurnSidebar");
    expect(source).toContain("Mapas e sessão");
    expect(source).toContain(
      "absolute left-3 top-3 z-40 w-[min(24rem,calc(100vw-1.5rem))]",
    );
    expect(source).toContain("encounterVersion");
    expect(source).toContain("justify-center");
    expect(source).toContain("sessão compartilhada · tempo real");
    expect(source).toContain("pointer-events-none");
    expect(source).toContain("<details");
    expect(source).toContain("key={encounter.id}");
    expect(source).not.toContain("Ações contextuais");
    expect(source).not.toContain("xl:grid-cols");
    expect(source).not.toContain(
      "Mapa compartilhado · atualização em tempo real",
    );
    expect(source).not.toContain("bottom-3 right-3 z-40 w-[min(26rem");
    expect(source).toContain("Sheet");
    expect(source).toContain("renderActionPanel");
    expect(source).toContain("EncounterDamageAction");
    expect(source).toContain("EncounterTeamWeakenAction");
    expect(source).toContain("EncounterVehicleMoveAction");
    expect(source).toContain("EncounterVehiclePassengerAction");
    expect(source).toContain("EncounterVehiclePursuitAction");
    expect(source).toContain("EncounterVehicleDeployment");
    expect(source).toContain("hasAlternateVehicleDeployments");
    expect(source).toContain("hasEncounterVehicleParticipants");
    expect(source).toContain('onClick={() => setOpenAction("vehicle-move")}');
    expect(source).toContain('case "vehicle-move"');
    expect(source).toContain("selectedParticipantId");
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
    expect(source).toContain("if (!isAdministrator) return null");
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

  it("submits a gm-adjudicate-skill-check event through onApplyEvent", async () => {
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
    const onApplyEvent = vi.fn();
    const element = Form({
      encounter: {
        state: {
          participants: { p1: { id: "p1", label: "Test" } },
          initiativeOrder: ["p1"],
        },
      },
      selectedParticipantId: "p1",
      onApplyEvent,
    }) as unknown as {
      type: string;
      props?: {
        children?: unknown;
        onSubmit?: (e: unknown) => Promise<unknown> | void;
        [key: string]: unknown;
      };
    };
    const form =
      element.type === "form"
        ? element
        : (
            element.props?.children as unknown as
              | Array<{ type: unknown; props?: Record<string, unknown> }>
              | undefined
          )?.find(
            (c) =>
              c && typeof c === "object" && "type" in c && c.type === "form",
          );
    if (!form || !form.props || !("onSubmit" in form.props)) {
      throw new Error("No form or onSubmit handler found");
    }
    const handler = form.props.onSubmit as unknown as (
      e: unknown,
    ) => Promise<unknown> | void;

    const fakeEvent = {
      preventDefault: vi.fn(),
      currentTarget: {
        elements: {
          namedItem: (name: string) => {
            if (name === "gm-adjudication-gm-approved")
              return { checked: true, value: "true" };
            if (name === "gm-adjudication-participant") return { value: "p1" };
            if (name === "gm-adjudication-skill")
              return { value: "ESPECIALIDADE" };
            if (name === "gm-adjudication-specialization")
              return { value: "Direito" };
            if (name === "gm-adjudication-task-context")
              return { value: "taskContext" };
            if (name === "gm-adjudication-result-summary")
              return { value: "resultSummary" };
            if (name === "gm-adjudication-gm-decision")
              return { value: "gmDecision" };
            return { value: "" };
          },
        },
      },
    } as unknown as Event;

    const handlerResult = handler(fakeEvent);
    if (
      handlerResult &&
      typeof (handlerResult as Promise<unknown>).then === "function"
    ) {
      await handlerResult;
    }

    expect(onApplyEvent).toHaveBeenCalledWith({
      type: "gm-adjudicate-skill-check",
      participantId: "p1",
      skillId: "ESPECIALIDADE",
      specialization: "Direito",
      taskContext: "taskContext",
      gmApproved: true,
      resultSummary: "resultSummary",
      gmDecision: "gmDecision",
    });
  });
});
