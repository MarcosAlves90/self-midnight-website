import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { UserProfile } from "@/services/user-service";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  EncounterConsole,
  EncounterTurnSidebar,
  EncounterTurnView,
} from "./encounter-console";

function user(id: string, displayName: string): UserProfile {
  return {
    id,
    email: `${id}@example.com`,
    displayName,
    photoURL: null,
    updatedAt: new Date("2026-09-07T00:00:00.000Z"),
  };
}

function startedState() {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "one", label: "Um", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "two", label: "Dois", initiative: 5 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

describe("EncounterConsole", () => {
  it("offers a multiple character selection for one account", () => {
    const source = readFileSync(
      new URL("./encounter-console.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("<fieldset");
    expect(source).toContain(".includes(option.id)");
    expect(source).toContain("(id) => id !== option.id,");
    expect(source).toContain("Record<string, string[]>");
    expect(source).toContain("characterIds.map");
  });

  it("offers an optional vehicle attachment for each selected sheet", () => {
    const source = readFileSync(
      new URL("./encounter-console.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("selectedVehicleAssetIds");
    expect(source).toContain("vehicleAssetId");
    expect(source).toContain("option.vehicles");
    expect(source).toContain("Veículo operado por");
  });

  it("lets the encounter administrator switch between personal and campaign vehicles per operator", () => {
    const source = readFileSync(
      new URL("./encounter-console.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("vehicleCampaignId");
    expect(source).toContain("campaignId");
    expect(source).toContain("vehicleSelectionValue");
    expect(source).toContain("Operador");
  });

  it("offers accountless inanimate object creation under administrator control", () => {
    const source = readFileSync(
      new URL("./encounter-console.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("Adicionar objeto inanimado");
    expect(source).toContain('kind: "object"');
    expect(source).toContain("objectProfile");
    expect(source).toContain("INANIMATE_OBJECT_MATERIALS");
    expect(source).not.toContain("objectUserId");
  });

  it("allows a configured character-backed participant to hold or wear an object", () => {
    const source = readFileSync(
      new URL("./encounter-console.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("objectHeldByParticipantId");
    expect(source).toContain("heldByParticipantId");
    expect(source).toContain("createCharacterEncounterParticipantId");
    expect(source).toContain("Personagem que segura ou veste o objeto");
    expect(source).toContain("objectAttachment");
    expect(source).toContain('<option value="worn">Vestido</option>');
    expect(source).toContain("Objeto sem portador");
  });

  it("renders the administrative setup with users and participant selection", () => {
    const markup = renderToStaticMarkup(
      <EncounterConsole
        users={[user("one", "Um"), user("two", "Dois")]}
        currentUserId="admin-1"
        onCreate={vi.fn(async () => {})}
      />,
    );

    expect(markup).toContain("Configurar e publicar encontro");
    expect(markup).toContain("Um");
    expect(markup).toContain("Participantes");
    expect(markup).toContain("Publicar encontro");
  });

  it("renders the active turn with the engine action budget", () => {
    const markup = renderToStaticMarkup(
      <EncounterTurnView
        encounter={startedState()}
        currentUserId="one"
        isAdministrator={false}
        onAdvance={vi.fn()}
        onDelay={vi.fn()}
        onReset={vi.fn()}
        onSpendAction={vi.fn()}
      />,
    );

    expect(markup).toContain("Rodada 1");
    expect(markup).toContain("Turno de ");
    expect(markup).toContain(">Um</span>");
    expect(markup).toContain("Ação padrão");
    expect(markup).toContain("Adiar turno");
    expect(markup).toContain("Próximo turno");
  });

  it("renders a deployed vehicle declarative summary without adding a turn", () => {
    let state = createEncounterState("encounter-vehicle");
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: "driver",
        userId: "one",
        characterId: "character-one",
        label: "Piloto",
        initiative: 10,
        vehicleAssetId: "vehicle-1",
        vehicleLabel: "Carro de fuga",
        vehicleProfile: {
          kind: "vehicle",
          size: "large",
          strength: 4,
          speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
          defense: -1,
          toughness: 7,
        },
      },
    }).state;
    state = applyEncounterEvent(state, {
      type: "start-encounter",
    }).state;

    const markup = renderToStaticMarkup(
      <EncounterTurnView
        encounter={state}
        currentUserId="one"
        isAdministrator={false}
        onAdvance={vi.fn()}
        onDelay={vi.fn()}
        onSpendAction={vi.fn()}
      />,
    );

    expect(markup).toContain("Carro de fuga");
    expect(markup).toContain("large");
    expect(markup).toContain("ground");
    expect(markup).toContain("Defense -1");
    expect(markup).toContain("Toughness 7");
    expect(state.initiativeOrder).toEqual(["driver"]);
  });

  it("renders the turn sidebar with named controls and responsive panels", () => {
    const source = readFileSync(
      new URL("./encounter-console.tsx", import.meta.url),
      "utf8",
    );
    const markup = renderToStaticMarkup(
      <EncounterTurnSidebar
        encounter={startedState()}
        currentUserId="one"
        isAdministrator={false}
        onAdvance={vi.fn()}
        onDelay={vi.fn()}
        onReset={vi.fn()}
        onSpendAction={vi.fn()}
      />,
    );

    expect(markup).toContain('aria-label="Controles do turno"');
    expect(markup).toContain('aria-label="Mostrar ordem de iniciativa"');
    expect(markup).toContain('aria-label="Mostrar ações do turno"');
    expect(markup).toContain('aria-label="Adiar turno"');
    expect(markup).toContain('aria-label="Próximo turno"');
    expect(markup).toContain("grid-cols-2");
    expect(markup).toContain("sm:flex-wrap");
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(source).toContain('closeLabel="Fechar painel do turno"');
    expect(source).toContain("if (panelTrigger.current?.isConnected) panelTrigger.current.focus();");
    expect(source).toContain("else onFocusFallback?.();");
    expect(markup).not.toContain("Versão");
    expect(markup).toMatch(/>\s*Iniciativa<\/button>/);
    expect(markup).toMatch(/>\s*Ações<\/button>/);
    expect(source).not.toContain("absolute left-full top-1/2");
    expect(source).not.toContain("flex max-h-[calc(100%-6rem)]");
  });

  it("collapses turn actions behind an accessible control", () => {
    const source = readFileSync(
      new URL("./encounter-console.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("actionsExpanded");
    expect(source).toContain("aria-expanded={actionsExpanded}");
    expect(source).toContain('aria-controls="encounter-turn-actions"');
    expect(source).toContain('id="encounter-turn-actions"');
    expect(source).toContain("hidden={!actionsExpanded}");
  });
});
