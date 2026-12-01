// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { EncounterTurnSidebar } from "./encounter-console";

function makeEncounter() {
  let state = createEncounterState("turn-toolbar");
  for (const [id, label, initiative] of [
    ["one", "Um", 10],
    ["two", "Dois", 5],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label, initiative },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

afterEach(cleanup);

describe("map turn toolbar", () => {
  it("opens panels without unmounting the canvas and restores keyboard focus", async () => {
    const user = userEvent.setup();
    const advance = vi.fn();
    render(
      <>
        <EncounterTurnSidebar
          encounter={makeEncounter()}
          currentUserId="one"
          isAdministrator
          onAdvance={advance}
          onDelay={vi.fn()}
          onSpendAction={vi.fn()}
          extraActions={<button type="button">Ação extra de teste</button>}
        />
        <section aria-label="Mapa do encontro">Mapa</section>
      </>,
    );

    const map = screen.getByRole("region", { name: "Mapa do encontro" });
    const initiative = screen.getByRole("button", { name: "Mostrar ordem de iniciativa" });
    const actions = screen.getByRole("button", { name: "Mostrar ações do turno" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Ação extra de teste")).toBeNull();

    await user.click(initiative);
    const initiativeDialog = screen.getByRole("dialog", { name: "Ordem de iniciativa" });
    expect(within(initiativeDialog).getAllByRole("listitem")).toHaveLength(2);
    expect(map.isConnected).toBe(true);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(initiative));

    await user.click(actions);
    const actionDialog = screen.getByRole("dialog", { name: "Ações do turno" });
    expect(within(actionDialog).getByRole("button", { name: "Ação extra de teste" })).toBeDefined();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(actions));
    await user.click(screen.getByRole("button", { name: "Próximo turno" }));
    expect(advance).toHaveBeenCalledOnce();
  });

  it("leaves turn advancement disabled for spectators", () => {
    render(
      <EncounterTurnSidebar
        encounter={makeEncounter()}
        currentUserId="spectator"
        isAdministrator={false}
        onAdvance={vi.fn()}
        onDelay={vi.fn()}
        onSpendAction={vi.fn()}
      />,
    );
    const advance = screen.getByRole("button", { name: "Próximo turno" });
    expect(advance.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Mostrar ordem de iniciativa" }).hasAttribute("disabled")).toBe(false);
  });
});
