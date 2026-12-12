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
          rail
          initiativeTools={<button type="button">Encerrar combate</button>}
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
    expect(screen.queryByRole("button", { name: "Adiar turno" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Encerrar combate" })).toBeNull();

    await user.click(initiative);
    const initiativeDialog = screen.getByRole("dialog", { name: "Ordem de iniciativa" });
    expect(within(initiativeDialog).getAllByRole("listitem")).toHaveLength(2);
    expect(initiativeDialog.classList.contains("left-0")).toBe(true);
    expect(within(initiativeDialog).getByRole("button", { name: "Encerrar combate" })).toBeTruthy();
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

  it("shows one set of spend controls when the scoped sheet owns the actions pane", async () => {
    const user = userEvent.setup();
    render(
      <EncounterTurnSidebar
        encounter={makeEncounter()}
        currentUserId="gm"
        rail
        isAdministrator
        onAdvance={vi.fn()}
        onDelay={vi.fn()}
        onSpendAction={vi.fn()}
        scopedGmActions={<button type="button">Ação padrão</button>}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Mostrar ações do turno" }));
    const dialog = screen.getByRole("dialog", { name: "Ações do turno" });
    const spend = within(dialog).getAllByRole("button", { name: /^Ação padrão$/ });
    expect(spend).toHaveLength(1);
    expect(spend[0].hasAttribute("disabled")).toBe(false);
  });

  it("leaves turn advancement and delayed turns unavailable to spectators", async () => {
    const user = userEvent.setup();
    render(
      <EncounterTurnSidebar
        encounter={makeEncounter()}
        currentUserId="spectator"
        rail
        isAdministrator={false}
        onAdvance={vi.fn()}
        onDelay={vi.fn()}
        onSpendAction={vi.fn()}
      />,
    );
    const advance = screen.getByRole("button", { name: "Próximo turno" });
    expect(advance.hasAttribute("disabled")).toBe(true);
    const initiative = screen.getByRole("button", { name: "Mostrar ordem de iniciativa" });
    expect(initiative.hasAttribute("disabled")).toBe(false);
    await user.click(initiative);
    const dialog = screen.getByRole("dialog", { name: "Ordem de iniciativa" });
    expect(within(dialog).queryByRole("button", { name: "Adiar turno" })).toBeNull();
  });
});
