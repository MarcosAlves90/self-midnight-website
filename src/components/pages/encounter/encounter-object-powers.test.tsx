// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { placeCreatedObjectToken } from "@/modules/encounter-session-state/application/created-object-topology";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterObjectPowers } from "./encounter-object-powers";

vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...originalNavigator, userAgent: "Node.js/26", get locks() { return originalNavigator.locks; } },
    configurable: true,
  });
});
afterEach(cleanup);
function scene(): EncounterDocument {
  const { encounter, session } = disarmFixture();
  return { id: "objects", title: "Objetos", state: encounter, session, adminId: "gm",
    participantUserIds: ["actor", "holder"], status: "active", version: 8, createdAt: new Date(), updatedAt: new Date() };
}

it("lets the GM use a verified power without typing IDs and emits the exact version and chosen placement", async () => {
  const onApply = vi.fn(async () => {});
  const onLoad = vi.fn(async () => ({
    actorId: "actor", version: 8, powers: [{ powerId: "create", label: "Moldar pedra", effectId: "criar" as const, rank: 3 }],
  }));
  render(<EncounterObjectPowers encounter={scene()} userId="gm" isAdmin isApplying={false} onLoad={onLoad} onApply={onApply} />);
  fireEvent.click(screen.getByText("Atualizar poderes do turno"));
  fireEvent.change(await screen.findByLabelText("Poder da ficha ativa"), { target: { value: "create" } });
  fireEvent.change(screen.getByLabelText("Nome e forma simples"), { target: { value: "Bloco" } });
  fireEvent.change(screen.getByLabelText(/Graduação de volume/), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Material confirmado"), { target: { value: "stone" } });
  fireEvent.change(screen.getByLabelText("Destino X (pés)"), { target: { value: "10" } });
  fireEvent.change(screen.getByLabelText("Destino Y (pés)"), { target: { value: "-5" } });
  fireEvent.click(screen.getByText("Criar · ação padrão"));
  expect(onApply).toHaveBeenCalledOnce();
  expect(onApply).toHaveBeenCalledWith({ type: "basic-create-object", participantId: "actor", powerId: "create",
    expectedVersion: 8, label: "Bloco", material: "stone", volumeRank: 2, destination: { x: 10, y: -5 } });
});

it("only shows upkeep to the actor and does not fetch someone else's powers", () => {
  const base = scene();
  const withObject = placeCreatedObjectToken(base.state, base.session!, {
    kind: "created", actorId: "actor", powerId: "create", objectId: "created-object:ui", maintainedRound: 1,
    effectToughness: 3, volumeRank: 1,
  }, "Bloco", "stone", { x: 20, y: 10 });
  const view = { ...base, state: { ...withObject.encounter, round: 2 }, session: withObject.session };
  const onApply = vi.fn(async () => {});
  const props = { encounter: view, isAdmin: false, isApplying: false, onApply };
  const { rerender } = render(<EncounterObjectPowers {...props} userId="holder" />);
  expect(screen.queryByText("Poderes sobre objetos")).toBeNull();
  rerender(<EncounterObjectPowers {...props} userId="actor" />);
  expect(screen.queryByText("Atualizar poderes do turno")).toBeNull();
  fireEvent.click(screen.getByText("Manter"));
  expect(onApply).toHaveBeenCalledWith({
    type: "maintain-object-effect", participantId: "actor", powerId: "create", targetId: "created-object:ui", expectedVersion: 8,
  });
});
