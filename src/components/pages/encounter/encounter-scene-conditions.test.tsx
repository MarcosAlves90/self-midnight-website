// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } }, configurable: true,
  });
});
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { sceneEnvironmentFixture } from "@/modules/encounter-session-state/application/scene-environment.fixture";
import { EncounterSceneConditions } from "./encounter-scene-conditions";
import { EncounterScenePowerOption } from "./encounter-scene-power-options";

afterEach(cleanup);

it("previews only confirmed natural darkness without changing encounter data", () => {
  const { actor, record } = sceneEnvironmentFixture();
  const state = { ...record.state, activeSceneEnvironment: [
    { participantId: "actor", ownerId: actor.userId, sheetId: actor.id, powerId: "light", rank: 1,
      mode: "light", tier: 1, startedVersion: 1, maintainedRound: 1 },
    { participantId: "actor", ownerId: actor.userId, sheetId: actor.id, powerId: "fog", rank: 1,
      mode: "visibility", tier: 2, startedVersion: 1, maintainedRound: 1 },
  ] as const };
  const wrapped = { ...record, state };
  const view = render(<EncounterSceneConditions encounter={wrapped} actorId="actor" isGM />);
  expect(screen.getByText(/Percepção: -5/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Escuridão natural antes da Luz"), { target: { value: "total" } });
  expect(screen.getByRole("status").textContent).toMatch(/ocultação parcial/);
  expect(state.activeSceneEnvironment).toHaveLength(2);
  view.rerender(<EncounterSceneConditions encounter={wrapped} actorId="actor" isGM={false} />);
  expect(screen.queryByLabelText("Escuridão natural antes da Luz")).toBeNull();
  view.rerender(<EncounterSceneConditions encounter={{ ...wrapped, state: { ...state, round: 3 } }} actorId="actor" isGM />);
  expect(screen.queryByLabelText("Ambiente na posição atual")).toBeNull();
});

it("sends only bounded Variable choices with their version and disables overspending", () => {
  const apply = vi.fn();
  render(<EncounterScenePowerOption actorId="actor" version={4} disabled={false} onApply={apply}
    option={{ kind: "variable", powerId: "adapt", name: "Adaptação", rank: 1, pool: 5, current: false,
      choices: [{ id: "FOR:2", name: "Força +2", cost: 4 }, { id: "AGI:1", name: "Agilidade +1", cost: 2 }] }} />);
  fireEvent.click(screen.getByLabelText(/Força/));
  fireEvent.click(screen.getByLabelText(/Agilidade/));
  const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Aplicar configuração" });
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText(/Agilidade/));
  fireEvent.click(submit);
  expect(apply).toHaveBeenCalledWith({ type: "manage-scene-variable", participantId: "actor", powerId: "adapt",
    expectedVersion: 4, operation: "configure", choices: ["FOR:2"] });
});

it("models recovery of a bound Summon as a separate GM confirmation", () => {
  const apply = vi.fn();
  render(<EncounterScenePowerOption actorId="actor" version={5} disabled={false} onApply={apply}
    option={{ kind: "summon", powerId: "summon", name: "Capanga", rank: 2, current: false, canConfirmRecovery: true }} />);
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar recuperação" });
  expect(button.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(button);
  expect(apply).toHaveBeenCalledWith({ type: "manage-scene-summon", participantId: "actor", powerId: "summon",
    expectedVersion: 5, operation: "confirm-recovery", confirmed: true });
});
