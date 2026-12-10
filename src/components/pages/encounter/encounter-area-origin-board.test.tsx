// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterAfflictionAttackOptions, EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterAfflictionAction } from "./encounter-affliction-action";
import { EncounterAreaOriginBoard } from "./encounter-area-origin-board";

afterEach(cleanup);

it("selects the clicked grid cell and shows which pieces are in the actual radius", () => {
  const onSelect = vi.fn();
  function Fixture() {
    const [origin, setOrigin] = useState<EncounterPosition>();
    return <EncounterAreaOriginBoard center={{ x: 0, y: 0 }} origin={origin}
      radiusFeet={10}
      pieces={[
        { id: "inside", label: "Perto", position: { x: 10, y: 0 } },
        { id: "outside", label: "Longe", position: { x: 15, y: 10 } },
        { id: "off-grid", label: "Na borda", position: { x: 12, y: 0 } },
      ]}
      onSelect={(point) => { onSelect(point); setOrigin(point); }} />;
  }
  render(<Fixture />);
  const group = screen.getByRole("group", { name: "Casas do mapa para a origem" });
  expect(within(group).getAllByRole("button").filter((el) => el.tabIndex === 0)).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toContain("Nenhuma origem");
  fireEvent.click(within(group).getByRole("button", { name: "Casa 0, 0" }));
  expect(onSelect).toHaveBeenCalledWith({ x: 0, y: 0 });
  expect(screen.getByRole("status").textContent).toContain("No raio: Perto.");
  expect(screen.getByRole("status").textContent).not.toContain("Longe");
  expect(screen.getByRole("status").textContent).not.toContain("Na borda");
  expect(within(group).getByRole("button", { name: "Casa 10, 0: Perto no raio, Na borda fora do raio" }).textContent).toContain("●○");
  expect(screen.getByRole("status").textContent).toContain("percepção e barreiras");
});

it("browses origin cells with arrow keys without choosing a cell by accident", async () => {
  const onSelect = vi.fn();
  render(<EncounterAreaOriginBoard center={{ x: 50, y: -50 }} radiusFeet={30}
    pieces={[]} onSelect={onSelect} />);
  const here = screen.getByRole("button", { name: "Casa 50, -50" });
  here.focus();
  fireEvent.keyDown(here, { key: "ArrowRight" });
  const next = screen.getByRole("button", { name: "Casa 55, -50" });
  await waitFor(() => expect(document.activeElement).toBe(next));
  expect(onSelect).not.toHaveBeenCalled();
  fireEvent.click(next);
  expect(onSelect).toHaveBeenCalledWith({ x: 55, y: -50 });
  fireEvent.click(screen.getByRole("button", { name: "Mapa para a direita" }));
  expect(screen.getByRole("button", { name: "Casa 80, -50" })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Voltar à ficha" }));
  expect(screen.queryByRole("button", { name: "Casa 80, -50" })).toBeNull();
});

it("does not move the viewport or choose an origin during an execution", () => {
  const onSelect = vi.fn();
  render(<EncounterAreaOriginBoard center={{ x: 0, y: 0 }} radiusFeet={30}
    pieces={[]} onSelect={onSelect} disabled />);
  fireEvent.click(screen.getByRole("button", { name: "Casa 0, 0" }));
  fireEvent.click(screen.getByRole("button", { name: "Mapa para a direita" }));
  expect(onSelect).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Casa 30, 0" })).toBeNull();
});


it("requires a fresh origin after a map update and sends the clicked position with that version", async () => {
  const { encounter: state, session } = disarmFixture();
  state.participants.actor.position = { x: 0, y: 0 };
  state.participants.holder.position = { x: 10, y: 0 };
  const model: EncounterDocument = {
    id: "form-map", version: 3, state, session, title: "Mesa de teste",
    adminId: "gm", participantUserIds: ["actor", "holder"], status: "active",
    createdAt: new Date(0), updatedAt: new Date(0),
  };
  const onLoadOptions = vi.fn<() => Promise<EncounterAfflictionAttackOptions>>().mockResolvedValue({
    actorId: "actor", attacks: [], secondaries: [], multiattacks: [], splits: [], targets: [],
    areaPerceptions: [{ powerId: "stun", effectId: "aflicao", label: "Névoa", rank: 4,
      range: "perception", areaShape: "burst", radiusFeet: 30, perceptionSense: "vision",
      perceptionBlockMode: "cover", resistance: "fortitude" }],
    areaTargets: [{ participantId: "actor", label: "Actor" }, { participantId: "holder", label: "Holder" }],
  });
  const onExecute = vi.fn().mockResolvedValue({
    mode: "area-perception", actorId: "actor", powerId: "stun", effectId: "aflicao",
    origin: { x: 5, y: 0 }, radiusFeet: 30, targets: [],
  });
  const props = { currentUserId: "actor", onLoadOptions, onExecute };
  const view = render(<EncounterAfflictionAction {...props} encounter={model} />);
  const action = await screen.findByRole<HTMLButtonElement>("button", { name: "Usar Aflição em Área" });
  expect(action.disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Casa 5, 0" }));
  expect(action.disabled).toBe(false);
  view.rerender(<EncounterAfflictionAction {...props} encounter={{ ...model, version: 4 }} />);
  await waitFor(() => expect(onLoadOptions).toHaveBeenCalledTimes(2));
  const updatedAction = await screen.findByRole<HTMLButtonElement>("button", { name: "Usar Aflição em Área" });
  expect(updatedAction.disabled).toBe(true);
  fireEvent.click(updatedAction);
  expect(onExecute).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Casa 5, 0" }));
  await waitFor(() => expect(updatedAction.disabled).toBe(false));
  fireEvent.click(updatedAction);
  expect(onExecute).toHaveBeenCalledWith(expect.objectContaining({
    mode: "area-perception", expectedVersion: 4, powerId: "stun",
    geometry: { shape: "burst", origin: { x: 5, y: 0 } },
  }));
});
