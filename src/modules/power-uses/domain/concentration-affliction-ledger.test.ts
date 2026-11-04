import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { Power } from "../../powers";
import { createPowerConcentrationAffliction } from "./execute-concentration-power-affliction";
import { getDuePowerConcentrationAfflictions } from "./concentration-affliction-ledger";

const power: Power = {
  id: "concentration-affliction-power",
  name: "Laço persistente",
  effects: [
    {
      id: "aflicao",
      name: "Aflição",
      baseCost: 1,
      description: "Mantém a condição com concentração.",
      category: "controle",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["mental"],
  modifiers: [
    {
      id: "concentracao-aflicao-1",
      modifierId: "concentracao-aflicao",
      modifier: {
        id: "concentracao-aflicao",
        name: "Concentração",
        type: "extra",
        costPerRank: 1,
        description: "Mantém a Aflição com uma ação padrão.",
      },
      appliesTo: ["aflicao"],
    },
  ],
};

function startedEncounter(): EncounterState {
  let state = createEncounterState("scene-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "alice", label: "Alice", initiative: 12 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "bob", label: "Bob", initiative: 10 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function concentration(
  encounter: EncounterState,
  prefix: string,
  nextMaintenanceTurnKey: string,
) {
  return {
    ...createPowerConcentrationAffliction(
      encounter,
      {
        actorId: "alice",
        targetId: "bob",
        power,
        effectId: "aflicao",
        effectRank: 5,
        conditionInstanceIdPrefix: prefix,
        resistanceModifiers: [],
      },
      "1:alice",
    ),
    nextMaintenanceTurnKey,
  };
}

describe("concentration affliction ledger due selection", () => {
  it("selects only the exact turn and returns isolated clones in source order", () => {
    const encounter = startedEncounter();
    const due = concentration(
      encounter,
      "concentration-affliction:due",
      "2:alice",
    );
    const later = concentration(
      encounter,
      "concentration-affliction:later",
      "3:alice",
    );
    const source = [due, later] as const;

    const selected = getDuePowerConcentrationAfflictions(source, "2:alice");

    expect(selected).toEqual([due]);
    expect(selected).not.toBe(source);
    expect(selected[0]).not.toBe(due);
    selected[0]!.conditionInstanceIdPrefix = "mutated";
    expect(source[0].conditionInstanceIdPrefix).toBe(
      "concentration-affliction:due",
    );
  });

  it("rejects an empty turn key without mutating the ledger", () => {
    const source = [
      concentration(
        startedEncounter(),
        "concentration-affliction:due",
        "2:alice",
      ),
    ];

    expect(() => getDuePowerConcentrationAfflictions(source, " ")).toThrow(
      "concentration affliction due turn key must not be empty",
    );
    expect(source).toHaveLength(1);
  });
});
