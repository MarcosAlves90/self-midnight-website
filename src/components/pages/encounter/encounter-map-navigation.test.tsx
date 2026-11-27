// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEncounterState } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterLiveConsole } from "./encounter-live-console";
import type { ComponentProps } from "react";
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

describe("maps and session", () => {
  it("shows a failed duplicate inside the open dialog and preserves the input", async () => {
    const duplicate = vi.fn(async () => {
      throw new Error("Não foi possível salvar a cópia.");
    });
    // The unrelated combat handlers are not called by map management.
    const unexpectedCombat = async (): Promise<never> => {
      throw new Error("Unexpected combat action");
    };
    const props: ComponentProps<typeof EncounterLiveConsole> = {
      encounter,
      availableMaps: [encounter],
      currentUserId: "gm",
      isAdministrator: true,
      isApplying: false,
      onApplyEvent: vi.fn(),
      onApplyEventWithResult: vi.fn(),
      onDuplicateMap: duplicate,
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
});
