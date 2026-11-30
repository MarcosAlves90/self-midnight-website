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
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { applySessionEvent } from "@/modules/session-state";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { EncounterAgencyPanel } from "./encounter-agency-panel";

afterEach(cleanup);

function scene() {
  const { encounter: state, session: start } = disarmFixture();
  const session = [["forced", "compulsao", "Compulsão"], ["shape", "transformado", "Transformado"]].reduce((before, [id, conditionId, label]) =>
    applySessionEvent(before, { type: "apply-condition", condition: {
      id, participantId: "actor", conditionId, label, source: "power:origin", components: ["condition"],
    } }).state, start);
  const encounter: EncounterDocument = { state, session, id: state.id, status: "active", version: 4,
    createdAt: new Date(0), updatedAt: new Date(0), title: "Ensaio", adminId: "gm", participantUserIds: ["actor", "holder"],
  };
  return encounter;
}

it("shows the constraint without giving participant or unrelated admin authority", () => {
  const encounter = scene();
  const apply = vi.fn();
  const tree = render(<EncounterAgencyPanel encounter={encounter} userId="actor" isAdministrator={false} disabled={false} apply={apply} />);
  expect(screen.getByText(/Compulsão: uma ação padrão/)).toBeTruthy();
  expect(screen.queryByLabelText("Controlador")).toBeNull();
  tree.rerender(<EncounterAgencyPanel encounter={encounter} userId="foreign" isAdministrator disabled={false} apply={apply} />);
  expect(screen.queryByRole("button", { name: "Confirmar ação imposta" })).toBeNull();
  expect(apply).not.toHaveBeenCalled();
});

it("uses the source instance and version for both GM commands", () => {
  const encounter = scene();
  const apply = vi.fn();
  render(<EncounterAgencyPanel encounter={encounter} userId="gm" isAdministrator disabled={false} apply={apply} />);
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar ação imposta" });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Controlador"), { target: { value: "holder" } });
  fireEvent.change(screen.getByLabelText("Ação deste turno"), { target: { value: "move" } });
  expect(screen.getByText(/sem mover o token/)).toBeTruthy();
  fireEvent.click(button);
  expect(apply).toHaveBeenCalledWith({ type: "confirm-imposed-scene-action", participantId: "actor",
    conditionInstanceId: "forced", expectedVersion: 4, controllerId: "holder", action: "move" });
  fireEvent.change(screen.getByLabelText("Aparência temporária"), { target: { value: "Estátua de pedra" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar aparência" }));
  expect(apply).toHaveBeenCalledWith({ type: "manage-scene-transformation", participantId: "actor",
    conditionInstanceId: "shape", expectedVersion: 4, operation: "show", appearance: "Estátua de pedra" });
});
