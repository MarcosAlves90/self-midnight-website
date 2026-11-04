import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type {
  EncounterActionType,
  EncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import { consumeEncounterAction } from "./consume-encounter-action";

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

function stunnedSession() {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "stunned-1",
      participantId: "hero-1",
      conditionId: "atordoado",
      label: "Atordoado",
      components: ["action"],
    },
  }).state;
}

function asleepSession() {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "asleep-1",
      participantId: "hero-1",
      conditionId: "adormecido",
      label: "Adormecido",
      components: ["condition"],
    },
  }).state;
}

function incapacitatedSession(conditionId = "incapacitado") {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `${conditionId}-1`,
      participantId: "hero-1",
      conditionId,
      label: conditionId,
      components: ["condition"],
    },
  }).state;
}

function immobileSession(conditionId = "imovel") {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `${conditionId}-1`,
      participantId: "hero-1",
      conditionId,
      label: conditionId,
      components: ["movement"],
    },
  }).state;
}

function immobileConstructSession() {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["FOR", "AGI"],
  }).state;
}

function recordReactionTrigger(
  encounter: EncounterState,
  trigger: { id: string; kind: string; participantId: string },
): EncounterState {
  return applyEncounterEvent(encounter, {
    type: "record-reaction-trigger",
    trigger,
  } as never).state;
}

describe("encounter action consumption", () => {
  const reactionTrigger = {
    id: "attack-1",
    kind: "targeted",
    participantId: "villain-1",
  };

  it("requires an explicit trigger without spending a slot", () => {
    const result = consumeEncounterAction(
      recordReactionTrigger(startedEncounter(), reactionTrigger),
      "villain-1",
      "reaction",
      undefined,
      reactionTrigger,
    );

    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "villain-1",
      actionType: "reaction",
      reactionTrigger,
    });
    expect(result.encounter.actionsByParticipant["villain-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("rejects a reaction whose trigger was not recorded", () => {
    expect(() =>
      consumeEncounterAction(
        startedEncounter(),
        "villain-1",
        "reaction",
        undefined,
        reactionTrigger,
      ),
    ).toThrow("reaction trigger was not recorded");
  });

  it.each([
    ["missing trigger", undefined],
    [
      "empty trigger id",
      { id: "", kind: "targeted", participantId: "villain-1" },
    ],
    [
      "empty trigger kind",
      { id: "attack-1", kind: "", participantId: "villain-1" },
    ],
  ] as const)("rejects reaction with %s", (_label, trigger) => {
    expect(() =>
      consumeEncounterAction(
        startedEncounter(),
        "villain-1",
        "reaction",
        undefined,
        trigger,
      ),
    ).toThrow();
  });

  it("rejects a trigger attached to a non-reaction action", () => {
    expect(() =>
      consumeEncounterAction(
        startedEncounter(),
        "hero-1",
        "standard",
        undefined,
        reactionTrigger,
      ),
    ).toThrow("reaction trigger is only valid for reaction actions");
  });

  it.each(["standard", "move", "full", "free", "reaction"] as const)(
    "rejects %s for an Atordoado participant before changing the encounter",
    (actionType: EncounterActionType) => {
      const encounter = startedEncounter();
      const before = structuredClone(encounter);

      expect(() =>
        consumeEncounterAction(
          encounter,
          "hero-1",
          actionType,
          stunnedSession(),
          actionType === "reaction"
            ? { ...reactionTrigger, participantId: "hero-1" }
            : undefined,
        ),
      ).toThrow("stunned participant cannot take any action");
      expect(encounter).toEqual(before);
    },
  );

  it.each(["standard", "move", "full", "free", "reaction"] as const)(
    "rejects %s for an Asleep participant before changing the encounter",
    (actionType: EncounterActionType) => {
      const encounter = startedEncounter();
      const before = structuredClone(encounter);

      expect(() =>
        consumeEncounterAction(
          encounter,
          "hero-1",
          actionType,
          asleepSession(),
          actionType === "reaction"
            ? { ...reactionTrigger, participantId: "hero-1" }
            : undefined,
        ),
      ).toThrow("stunned participant cannot take any action");
      expect(encounter).toEqual(before);
    },
  );

  it.each([
    ["Incapacitado", "incapacitado"],
    ["Moribundo", "moribundo"],
    ["Incapacitated", "incapacitated"],
    ["Dying", "dying"],
  ] as const)(
    "rejects every action for a %s participant before changing the encounter",
    (_label, conditionId) => {
      for (const actionType of [
        "standard",
        "move",
        "full",
        "free",
        "reaction",
      ] as const) {
        const encounter = startedEncounter();
        const before = structuredClone(encounter);

        expect(() =>
          consumeEncounterAction(
            encounter,
            "hero-1",
            actionType,
            incapacitatedSession(conditionId),
            actionType === "reaction"
              ? { ...reactionTrigger, participantId: "hero-1" }
              : undefined,
          ),
        ).toThrow("stunned participant cannot take any action");
        expect(encounter).toEqual(before);
      }
    },
  );

  it.each(["imovel", "immobile", "paralisado", "paralyzed", "bound"] as const)(
    "rejects a move action for an %s participant before changing the encounter",
    (conditionId) => {
      const encounter = startedEncounter();
      const before = structuredClone(encounter);

      expect(() =>
        consumeEncounterAction(
          encounter,
          "hero-1",
          "move",
          immobileSession(conditionId),
        ),
      ).toThrow("immobile participant cannot take move action");
      expect(encounter).toEqual(before);
    },
  );

  it("rejects a move action for a Construct without Strength and Agility", () => {
    const encounter = startedEncounter();
    const before = structuredClone(encounter);

    expect(() =>
      consumeEncounterAction(
        encounter,
        "hero-1",
        "move",
        immobileConstructSession(),
      ),
    ).toThrow("immobile participant cannot take move action");
    expect(encounter).toEqual(before);
  });

  it.each(["paralisado", "paralyzed"] as const)(
    "rejects an explicitly physical action for a %s participant before changing the encounter",
    (conditionId) => {
      const encounter = startedEncounter();
      const before = structuredClone(encounter);

      expect(() =>
        consumeEncounterAction(
          encounter,
          "hero-1",
          "standard",
          immobileSession(conditionId),
          undefined,
          "physical",
        ),
      ).toThrow("paralyzed participant cannot take physical action");
      expect(encounter).toEqual(before);
    },
  );

  it.each(["paralisado", "paralyzed"] as const)(
    "allows an explicitly mental action for a %s participant and records its nature",
    (conditionId) => {
      const result = consumeEncounterAction(
        startedEncounter(),
        "hero-1",
        "standard",
        immobileSession(conditionId),
        undefined,
        "mental",
      );

      expect(result.action).toEqual({
        type: "spend-action",
        participantId: "hero-1",
        actionType: "standard",
        actionNature: "mental",
      });
      expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    },
  );

  it("keeps legacy unclassified actions compatible for Paralyzed participants", () => {
    expect(() =>
      consumeEncounterAction(
        startedEncounter(),
        "hero-1",
        "standard",
        immobileSession("paralyzed"),
      ),
    ).not.toThrow();
  });

  it("does not overblock a physical non-movement action for an Immobile participant", () => {
    expect(() =>
      consumeEncounterAction(
        startedEncounter(),
        "hero-1",
        "standard",
        immobileSession(),
        undefined,
        "physical",
      ),
    ).not.toThrow();
  });

  it("rejects an invalid action nature before changing the encounter", () => {
    const encounter = startedEncounter();
    const before = structuredClone(encounter);

    expect(() =>
      consumeEncounterAction(
        encounter,
        "hero-1",
        "standard",
        undefined,
        undefined,
        "psychic" as never,
      ),
    ).toThrow("encounter action nature is invalid");
    expect(encounter).toEqual(before);
  });

  it.each(["standard", "full", "free", "reaction"] as const)(
    "allows a %s action for a participant that is only immobile",
    (actionType) => {
      const encounter = startedEncounter();
      const trigger =
        actionType === "reaction"
          ? { ...reactionTrigger, participantId: "hero-1" }
          : undefined;
      const encounterWithTrigger =
        trigger === undefined
          ? encounter
          : recordReactionTrigger(encounter, trigger);

      expect(() =>
        consumeEncounterAction(
          encounterWithTrigger,
          "hero-1",
          actionType,
          immobileSession(),
          trigger,
        ),
      ).not.toThrow();
    },
  );

  it("keeps Stunned as the stronger restriction over Immobile", () => {
    const session = applySessionEvent(immobileSession(), {
      type: "apply-condition",
      condition: {
        id: "stunned-1",
        participantId: "hero-1",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["action"],
      },
    }).state;

    expect(() =>
      consumeEncounterAction(startedEncounter(), "hero-1", "move", session),
    ).toThrow("stunned participant cannot take any action");
  });
});
