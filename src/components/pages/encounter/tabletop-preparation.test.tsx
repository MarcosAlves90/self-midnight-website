// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/22", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EMPTY_INITIATIVE_DRAFT, EncounterInitiativeSetup } from "./encounter-initiative-setup";
import { TabletopSceneControls } from "./tabletop-setup";

vi.mock("./tabletop-participant-manager", () => ({
  TabletopParticipantManager: () => null,
  TabletopSheetLookup: () => <p>Consulta de fichas</p>,
}));


function fixture() {
  let state = createEncounterState("tabletop");
  for (const [id, label, initiative] of [
    ["hero", "Farol", 15],
    ["rival", "Sombra", 9],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label, initiative, userId: id },
    }).state;
  }
  return { state, adminId: "gm" } as EncounterDocument;
}

afterEach(cleanup);

describe("tabletop combat preparation", () => {
  it("keeps sheet consultation and vehicle preparation without a second object form", async () => {
    const loadCharacters = vi.fn().mockResolvedValue([
      { id: "pilot", label: "Piloto", vehicles: [{ id: "bike", label: "Moto" }] },
    ]);
    render(<TabletopSceneControls encounter={{ ...fixture(), id: "tabletop", version: 1 }} uid="gm" host canInvite
      loadCharacters={loadCharacters} loadOffers={vi.fn().mockResolvedValue([])} update={vi.fn()} />);
    const tools = within(screen.getByRole("region", { name: "Fichas e veículos da cena" }));
    expect(tools.getByText("Consultar fichas")).toBeTruthy();
    expect(await tools.findByLabelText("Sua ficha com veículo")).toBeTruthy();
    expect(tools.queryByText("Adicionar objeto à cena")).toBeNull();
    expect(tools.queryByLabelText("Nome do objeto")).toBeNull();
  });


  it("shows the existing initiative order and starts without an extra roll", async () => {
    const user = userEvent.setup();
    const onApplyEvent = vi.fn().mockResolvedValue(undefined);
    render(<EncounterInitiativeSetup draft={EMPTY_INITIATIVE_DRAFT} setDraft={vi.fn()} encounter={fixture()} currentUserId="gm"
      isAdministrator isApplying={false} onApplyEvent={onApplyEvent} />);
    const order = within(screen.getByRole("list", { name: "Ordem de iniciativa" }));
    expect(order.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      expect.stringContaining("FarolIniciativa 15"),
      expect.stringContaining("SombraIniciativa 9"),
    ]);
    await user.click(screen.getByRole("button", { name: "Iniciar combate" }));
    expect(onApplyEvent).toHaveBeenCalledOnce();
    expect(onApplyEvent).toHaveBeenCalledWith({ type: "start-encounter" });
  });

  it("lets a player check the order without exposing GM start actions", () => {
    render(<EncounterInitiativeSetup draft={EMPTY_INITIATIVE_DRAFT} setDraft={vi.fn()} encounter={fixture()} currentUserId="hero"
      isAdministrator={false} isApplying={false} onApplyEvent={vi.fn()} />);
    expect(screen.getByRole("list", { name: "Ordem de iniciativa" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Iniciar combate" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /surpresa/i })).toBeNull();
  });
});
