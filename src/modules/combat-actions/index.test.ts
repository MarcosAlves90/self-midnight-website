import { describe, expect, it } from "vitest";

import { applyEncounterEvent, createEncounterState } from "../encounter-state";
import type { EncounterState } from "../encounter-state";
import {
  convertEncounterAction,
  consumeEncounterAction,
  executeAid,
  executeAttack,
  recordContactOccurrence,
  type AttackExecutionRequest,
  executeSavingThrow,
  type SavingThrowExecutionRequest,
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
  it("exports the Aid action executor", () => {
    expect(executeAid).toBeTypeOf("function");
  });

  it("records a contact occurrence through the public API", () => {
    const result = recordContactOccurrence(startedEncounter(), {
      sourceId: "hero-1",
      targetId: "villain-1",
      reactionTriggerId: "touch-1",
    });

    expect(result.emittedReactionTrigger).toMatchObject({
      id: "touch-1",
      kind: "touched",
      participantId: "villain-1",
    });
  });

  it("consumes a full action through the public API", () => {
    const result = consumeEncounterAction(startedEncounter(), "hero-1", "full");

    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "full",
    });
    expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 0,
      move: 0,
      free: 1,
    });
  });

  it("emits a reaction for a non-active participant without spending a slot", () => {
    const encounter = applyEncounterEvent(startedEncounter(), {
      type: "record-reaction-trigger",
      trigger: {
        id: "attack-1",
        kind: "targeted",
        participantId: "villain-1",
      },
    } as never).state;
    const result = consumeEncounterAction(
      encounter,
      "villain-1",
      "reaction",
      undefined,
      { id: "attack-1", kind: "targeted", participantId: "villain-1" },
    );

    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "villain-1",
      actionType: "reaction",
      reactionTrigger: {
        id: "attack-1",
        kind: "targeted",
        participantId: "villain-1",
      },
    });
    expect(result.encounter.actionsByParticipant["villain-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("exposes standard-to-move conversion through the public API", () => {
    const result = convertEncounterAction(startedEncounter(), "hero-1");

    expect(result.action).toEqual({
      type: "convert-action",
      participantId: "hero-1",
      from: "standard",
      to: "move",
    });
    expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 0,
      move: 2,
      free: 1,
    });
  });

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

  it("exposes saving throw execution through the same public API", () => {
    const request: SavingThrowExecutionRequest = {
      actionType: "standard",
      savingThrow: {
        attackerId: "hero-1",
        targetId: "villain-1",
        effectId: "stun-1",
        save: "fortitude",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
    };

    const result = executeSavingThrow(startedEncounter(), request, () => 10);

    expect(result.resolution.outcome).toBe("failed");
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("exposes routine defenseless attacks through the public API", () => {
    const result = executeAttack(
      startedEncounter(),
      {
        actionType: "standard",
        defenselessMode: "routine",
        attack: {
          attackerId: "hero-1",
          targetId: "villain-1",
          effectId: "strike-1",
          modifiers: [{ label: "Ataque", value: 2 }],
          targetDefense: {
            label: "Esquiva",
            value: 0,
            kind: "defesa",
            defenseless: true,
          },
        },
      },
      () => 1,
    );

    expect(result.resolution.check.request.d20).toBe(10);
    expect(result.defenseless?.mode).toBe("routine");
  });
});
