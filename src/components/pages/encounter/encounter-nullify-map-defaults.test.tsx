// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterNullifyAreaOptions, EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterNullifyAreaAction } from "./encounter-nullify-area-action";

afterEach(cleanup);

function fixture(positioned = true, ambiguous = false) {
  const { encounter: state, session } = disarmFixture();
  if (!positioned) delete state.participants.holder.position;
  const encounter: EncounterDocument = {
    id: "nullify", state, session, version: 2, title: "Table", adminId: "gm",
    participantUserIds: ["actor", "holder"], status: "active", createdAt: new Date(0), updatedAt: new Date(0),
  };
  const options: EncounterNullifyAreaOptions = {
    actorId: "actor",
    attacks: [{ powerId: "pulse", effectId: "nulificar", label: "Pulso", rank: 8,
      range: "ranged", resistance: "vontade", descriptors: ["magic"], areaShape: "burst",
      areaRadiusFeet: 30, areaDistanceRank: 5, areaDistanceFeet: 100, rangeFeet: 200 }],
    targets: [{ participantId: "holder", label: "Holder", effects: [
      { powerId: "shield", effectId: "protecao", label: "Escudo", rank: 4, descriptors: ["magic"],
        innate: false, compatiblePowerIds: ["pulse"] },
      ...(ambiguous ? [{ powerId: "cloak", effectId: "ocultacao", label: "Manto", rank: 4,
        descriptors: ["magic"], innate: false as const, compatiblePowerIds: ["pulse"] }] : []),
      { powerId: "innocent", effectId: "dano", label: "Incompatível", rank: 4, descriptors: ["tech"],
        innate: false, compatiblePowerIds: ["other"] },
    ] }],
  };
  const execute = vi.fn(() => new Promise<never>(() => {}));
  render(<EncounterNullifyAreaAction encounter={encounter} currentUserId="actor"
    onLoadOptions={async () => options} onExecute={execute} />);
  return execute;
}

it("derives the geometry and the only compatible effect from the board and available powers", async () => {
  const execute = fixture();
  const geometry = await screen.findByRole("button", { name: /Explosão/ });
  expect(geometry.getAttribute("aria-pressed")).toBe("true");
  const submit = await screen.findByRole<HTMLButtonElement>("button", { name: "Usar Nulificar em Área" });
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Casa 0, 0" }));
  await waitFor(() => expect(submit.disabled).toBe(false));
  fireEvent.click(submit);
  expect(execute).toHaveBeenCalledWith(expect.objectContaining({
    expectedVersion: 2,
    geometry: { shape: "burst", origin: { x: 0, y: 0 } },
    targets: [{ targetId: "holder", targetPowerId: "shield", targetEffectId: "protecao" }],
  }));
});

it("respects choosing manual selection instead of the derived geometry", async () => {
  fixture();
  const manual = await screen.findByRole("button", { name: "Seleção manual" });
  fireEvent.click(manual);
  expect(manual.getAttribute("aria-pressed")).toBe("true");
});

it("does not invent a position or choose between two compatible effects", async () => {
  const execute = fixture(false, true);
  const manual = await screen.findByRole("button", { name: "Seleção manual" });
  expect(manual.getAttribute("aria-pressed")).toBe("true");
  const submit = await screen.findByRole<HTMLButtonElement>("button", { name: "Usar Nulificar em Área" });
  expect(submit.disabled).toBe(true);
  fireEvent.click(submit);
  expect(execute).not.toHaveBeenCalled();
});
