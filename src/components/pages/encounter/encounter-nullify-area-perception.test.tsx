// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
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
import { fireEvent, render, screen } from "@testing-library/react";
import { EncounterNullifyAreaAction } from "./encounter-nullify-area-action";
import type { EncounterNullifyAreaOptions } from "@/services/repository/encounter-repo";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { resistanceFixture } from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";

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
