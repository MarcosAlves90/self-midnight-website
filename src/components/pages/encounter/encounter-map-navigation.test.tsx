// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { resistanceFixture } from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { EncounterLiveConsole } from "./encounter-live-console";
import { useState, type ComponentProps } from "react";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { EncounterSpatialPosition } from "./encounter-spatial-position";

// Match the JSDOM React initialization used by the other encounter suites.
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
});
afterEach(cleanup);

const encounter: EncounterDocument = {
  id: "map-test",
  adminId: "gm",
  title: "Mapa de teste",
  participantUserIds: [],
  state: createEncounterState("map-test"),
  status: "active",
  version: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe("map navigation", () => {
  it("has one keyboard entry instead of focusable cells, pans and resets locally", () => {
    const apply = vi.fn(async () => {});
    const { container } = render(
      <EncounterSpatialPosition
        encounter={encounter}
        currentUserId="gm"
        isAdministrator
        onApplyEvent={apply}
      />,
    );

    const viewport = screen.getByRole("group", {
      name: "Área interativa do mapa",
    });
    const grid = container.querySelector<HTMLElement>("[data-map-grid]")!;
    const initialPosition = grid.style.backgroundPosition;
    expect(viewport.tabIndex).toBe(0);
    expect(within(viewport).queryAllByRole("gridcell")).toHaveLength(0);
    expect(grid.querySelectorAll("button")).toHaveLength(0);

    expect(fireEvent.keyDown(viewport, { key: "ArrowRight" })).toBe(false);
    expect(grid.style.backgroundPosition).not.toBe(initialPosition);
    expect(fireEvent.keyDown(viewport, { key: "Home" })).toBe(false);
    expect(grid.style.backgroundPosition).toBe(initialPosition);
    expect(
      fireEvent.keyDown(viewport, { key: "ArrowDown", ctrlKey: true }),
    ).toBe(true);
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not intercept browser scrolling for an ordinary mouse wheel", () => {
    render(
      <EncounterSpatialPosition
        encounter={encounter}
        currentUserId="player"
        isAdministrator={false}
        onApplyEvent={vi.fn(async () => {})}
      />,
    );
    const viewport = screen.getByRole("group", {
      name: "Área interativa do mapa",
    });
    expect(fireEvent.wheel(viewport, { deltaY: 60, cancelable: true })).toBe(
      true,
    );
    expect(
      fireEvent.wheel(viewport, {
        deltaY: -60,
        ctrlKey: true,
        cancelable: true,
      }),
    ).toBe(false);
  });
});

function consoleProps(): ComponentProps<typeof EncounterLiveConsole> {
  // The unrelated combat handlers are not called by map management.
  const unexpectedCombat = async (): Promise<never> => {
    throw new Error("Unexpected combat action");
  };
  return {
    encounter,
    availableMaps: [encounter],
    currentUserId: "gm",
    isAdministrator: true,
    isApplying: false,
    onApplyEvent: vi.fn(),
    onApplyEventWithResult: vi.fn(),
    onLoadDamageAttackOptions: unexpectedCombat,
    onExecuteDamageAttack: unexpectedCombat,
    onLoadCureOptions: unexpectedCombat,
    onExecuteCure: unexpectedCombat,
    onLoadComplicationOptions: unexpectedCombat,
    onExecuteComplication: unexpectedCombat,
    onExecuteHeroPointGrant: unexpectedCombat,
    onLoadNullifyAttackOptions: unexpectedCombat,
    onExecuteNullifyAttack: unexpectedCombat,
    onLoadNullifyAreaOptions: unexpectedCombat,
    onExecuteNullifyArea: unexpectedCombat,
    onLoadNullifySimultaneousOptions: unexpectedCombat,
    onExecuteNullifySimultaneous: unexpectedCombat,
    onLoadAfflictionAttackOptions: unexpectedCombat,
    onExecuteAfflictionAttack: unexpectedCombat,
    onLoadWeakenAttackOptions: unexpectedCombat,
    onExecuteWeakenAttack: unexpectedCombat,
    onLoadTeamDamageAttackOptions: unexpectedCombat,
    onExecuteTeamDamageAttack: unexpectedCombat,
    onLoadTeamAfflictionAttackOptions: unexpectedCombat,
    onExecuteTeamAfflictionAttack: unexpectedCombat,
    onLoadTeamWeakenAttackOptions: unexpectedCombat,
    onExecuteTeamWeakenAttack: unexpectedCombat,
  };
}

describe("maps and session", () => {
  it("shows a failed duplicate inside the open dialog and preserves the input", async () => {
    const duplicate = vi.fn(async () => {
      throw new Error("Não foi possível salvar a cópia.");
    });
    const props = { ...consoleProps(), onDuplicateMap: duplicate };
    render(<EncounterLiveConsole {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Mapas e sessão" }));
    const dialog = screen.getByRole("dialog", { name: "Mapas e sessão" });
    const input = within(dialog).getByLabelText<HTMLInputElement>(
      "Nome do mapa duplicado",
    );
    fireEvent.change(input, { target: { value: "Cópia do cais" } });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Duplicar mapa" }),
    );
    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "Não foi possível salvar a cópia.",
    );
    expect(input.value).toBe("Cópia do cais");
    expect(duplicate).toHaveBeenCalledWith("Cópia do cais");
  });

  it("keeps a rejected equipment action visible inside the session dialog", async () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
      equipmentAssets: [
        { id: "kit", name: "Kit de campo", kind: "equipment", pointCost: 2 },
      ],
    }).state;
    const repository = vi.fn(async (_event: unknown) => {
      void _event;
      throw new Error("Não foi possível atualizar o equipamento.");
    });
    function ConsoleWithRepositoryError() {
      const [error, setError] = useState<string>();
      return (
        <EncounterLiveConsole
          {...consoleProps()}
          encounter={{ ...encounter, session }}
          error={error}
          onApplyEvent={async (event) => {
            try {
              await repository(event);
            } catch (cause) {
              if (cause instanceof Error) setError(cause.message);
            }
          }}
        />
      );
    }
    render(<ConsoleWithRepositoryError />);
    fireEvent.click(screen.getByRole("button", { name: "Mapas e sessão" }));
    const dialog = screen.getByRole("dialog", { name: "Mapas e sessão" });
    fireEvent.click(within(dialog).getByText("Regras e ajustes da sessão"));
    fireEvent.click(within(dialog).getByRole("button", { name: "− Feature" }));
    expect(repository).toHaveBeenCalledWith(
      expect.objectContaining({ type: "damage-equipment", assetId: "kit" }),
    );
    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("Não foi possível atualizar o equipamento.");
    expect(screen.getAllByRole("alert", { hidden: true })).toEqual([alert]);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Fechar mapas e sessão" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(alert.textContent);
  });
});

describe("tabletop preparation and response visibility", () => {
  it("keeps a local surprise draft after the sheet is dismissed and reopened", () => {
    const props = consoleProps();
    let state = createEncounterState("surprise-preparation");
    for (const [id, label] of [["hero", "herói"], ["rival", "rival"]]) {
      state = applyEncounterEvent(state, { type: "add-participant", participant: { id, label, initiative: 10 } }).state;
    }
    render(<EncounterLiveConsole {...props} encounter={{ ...props.encounter, state }} />);
    const trigger = screen.getByRole("button", { name: "Preparar combate" });
    fireEvent.click(trigger);
    let sheet = within(screen.getByRole("dialog", { name: "Antes do primeiro turno" }));
    fireEvent.click(sheet.getByRole("checkbox", { name: /Verificar surpresa/ }));
    const select = sheet.getByRole<HTMLSelectElement>("combobox", { name: "Sentido: herói" });
    fireEvent.change(select, { target: { value: "hearing" } });
    fireEvent.click(sheet.getByRole("button", { name: "Fechar preparação" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(trigger);
    sheet = within(screen.getByRole("dialog", { name: "Antes do primeiro turno" }));
    expect(sheet.getByRole("checkbox", { name: /Verificar surpresa/ }).getAttribute("aria-checked")).toBe("true");
    expect(sheet.getByRole<HTMLSelectElement>("combobox", { name: "Sentido: herói" }).value).toBe("hearing");
  });

  it("makes the active owner's resistance immediately discoverable, without notifying other players", () => {
    const props = { ...consoleProps(), encounter: resistanceFixture(), isAdministrator: false };
    const { rerender } = render(<EncounterLiveConsole {...props} currentUserId="owner-1" />);
    const summary = screen.getByText("Resistência disponível", { selector: "summary span" }).closest("summary");
    expect(summary?.closest("details")?.open).toBe(false);
    fireEvent.click(summary!);
    expect(summary?.closest("details")?.open).toBe(true);
    expect(screen.getByRole("region", { name: "Resistência por Esforço Extra" })).toBeDefined();

    rerender(<EncounterLiveConsole {...props} currentUserId="caster-1" />);
    expect(screen.queryByText("Resistência disponível", { selector: "summary span" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Resistência por Esforço Extra" })).toBeNull();
  });
});
