// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...navigator,
      userAgent: "Node.js/26",
      get locks() {
        return navigator.locks;
      },
    },
    configurable: true,
  });
});
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EncounterNullifyAreaAction } from "./encounter-nullify-area-action";
import type { EncounterNullifyAreaOptions } from "@/services/repository/encounter-repo";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { resistanceFixture } from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";

afterEach(cleanup);

it("requires fresh Perception answers after the live encounter advances before sending a versioned request", async () => {
  const initial = resistanceFixture(false, false);
  const positioned = {
    ...initial,
    state: applyEncounterEvent(initial.state, {
      type: "set-position",
      participantId: "target",
      position: { x: 0, y: 0 },
    }).state,
  };
  const options: EncounterNullifyAreaOptions = {
    actorId: "target",
    attacks: [
      {
        powerId: "nulificar",
        effectId: "nulificar",
        label: "Dissipar",
        rank: 5,
        range: "ranged",
        resistance: "vontade",
        descriptors: ["energia"],
        areaShape: "perception",
        perceptionSense: "visual",
        rangeFeet: 125,
      },
    ],
    targets: [
      {
        participantId: "caster",
        label: "Rouxinol",
        effects: [
          {
            powerId: "barreira",
            effectId: "protecao",
            label: "Barreira",
            rank: 2,
            descriptors: ["energia"],
            innate: false,
            compatiblePowerIds: ["nulificar"],
          },
        ],
      },
    ],
  };
  const onLoadOptions = vi.fn().mockResolvedValue(options);
  const onExecute = vi.fn(() => new Promise<never>(() => {}));
  const view = (version: number) => (
    <EncounterNullifyAreaAction
      encounter={{ ...positioned, version }}
      currentUserId="owner-1"
      onLoadOptions={onLoadOptions}
      onExecute={onExecute}
    />
  );
  const { rerender } = render(view(3));
  async function pickShape() {
    fireEvent.click(
      await screen.findByRole("button", { name: "Área de Percepção" }),
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Rouxinol" }), {
      target: { value: "barreira:protecao" },
    });
  }
  const launch = () =>
    screen.getByRole("button", {
      name: "Usar Nulificar em Área",
    }) as HTMLButtonElement;
  const witness = () =>
    screen.getByRole("combobox", {
      name: "Percepção de Rouxinol",
    }) as HTMLSelectElement;
  fireEvent.change(await screen.findByRole("combobox", { name: "Rouxinol" }), {
    target: { value: "barreira:protecao" },
  });
  expect(launch().disabled).toBe(true);
  fireEvent.click(launch());
  expect(onExecute).not.toHaveBeenCalled();
  await pickShape();
  fireEvent.change(witness(), { target: { value: "yes" } });
  expect(launch().disabled).toBe(false);
  rerender(view(4));
  await pickShape();
  expect(witness().value).toBe("");
  expect(launch().disabled).toBe(true);
  fireEvent.click(launch());
  expect(onExecute).not.toHaveBeenCalled();
  fireEvent.change(witness(), { target: { value: "no" } });
  fireEvent.click(launch());
  expect(onExecute).toHaveBeenCalledOnce();
  expect(onExecute).toHaveBeenCalledWith(
    expect.objectContaining({
      geometry: expect.objectContaining({
        shape: "perception",
        expectedVersion: 4,
        evidence: [
          { targetId: "caster", sense: "visual", targetPointPerceived: false },
        ],
      }),
    }),
  );
});


it.each(["burst", "cylinder", "cloud"] as const)("chooses planar %s from the map and refuses a stale origin", async (areaShape) => {
  const initial = resistanceFixture(false, false);
  const state = applyEncounterEvent(initial.state, {
    type: "set-position", participantId: "target", position: { x: 0, y: 0 },
  }).state;
  const positioned = applyEncounterEvent(state, {
    type: "set-position", participantId: "caster", position: { x: 10, y: 0 },
  }).state;
  const options: EncounterNullifyAreaOptions = {
    actorId: "target",
    attacks: [{ powerId: "n", effectId: "nulificar", label: "Dissipar", rank: 1,
      range: "ranged", resistance: "vontade", descriptors: ["energia"],
      areaShape, areaRadiusFeet: 15, rangeFeet: 25 }],
    targets: [{ participantId: "caster", label: "Rouxinol", effects: [
      { powerId: "p", effectId: "protecao", label: "Barreira", rank: 2,
        descriptors: ["energia"], innate: false, compatiblePowerIds: ["n"] },
    ] }],
  };
  const onLoadOptions = vi.fn().mockResolvedValue(options);
  const onExecute = vi.fn(() => new Promise<never>(() => {}));
  const view = (version: number) => <EncounterNullifyAreaAction
    encounter={{ ...initial, state: positioned, version }} currentUserId="owner-1"
    onLoadOptions={onLoadOptions} onExecute={onExecute} />;
  const { rerender } = render(view(3));
  const launch = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Usar Nulificar/ });
  await screen.findByRole("button", { name: "Casa 5, 0" });
  expect(screen.queryByRole("spinbutton", { name: /Origem X/ })).toBeNull();
  expect(launch().disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Mapa para a direita" }));
  const outside = screen.getByRole("button", { name: "Casa 30, 0" });
  expect(outside.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(outside);
  expect(launch().disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Casa 25, 0" }));
  expect(launch().disabled).toBe(false);
  rerender(view(4));
  await waitFor(() => expect(onLoadOptions).toHaveBeenCalledTimes(2));
  fireEvent.click(await screen.findByRole("button", { name: /^Usar Nulificar/ }));
  expect(onExecute).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Casa 5, 0" }));
  await waitFor(() => expect(launch().disabled).toBe(false));
  fireEvent.click(launch());
  expect(onExecute).toHaveBeenCalledOnce();
  expect(onExecute).toHaveBeenCalledWith(expect.objectContaining({
    expectedVersion: 4, geometry: { shape: areaShape, origin: { x: 5, y: 0 } },
  }));
});
