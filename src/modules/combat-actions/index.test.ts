import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../encounter-state";
import type { EncounterState } from "../encounter-state";
import {
  executeAttack,
  type AttackExecutionRequest,
} from ".";

function startedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

describe("combat-actions public API", () => {
  it("exposes attack execution without importing domain internals", () => {
    const request: AttackExecutionRequest = {
      actionType: "standard",
      attack: {
        attackerId: "hero-1",
        targetId: "villain-1",
        effectId: "strike-1",
        modifiers: [{ label: "Ataque", value: 2 }],
        targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
      },
    };

    const result = executeAttack(startedEncounter(), request, () => 15);

    expect(result.resolution.outcome).toBe("hit");
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });
});
