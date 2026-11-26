import { describe, expect, it } from "vitest";

import {
  advanceConditionDurations,
  advanceSessionDurations,
  advanceSessionTurnDurations,
  applySessionEvent,
  createSessionState,
  endSessionScene,
  recoverNaturalDamage,
  recoverSessionState,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../index";
import { createConstructParticipantRegistrationEvent } from "@/modules/constructs";
import type { CharacterConstructProfile } from "@/modules/constructs";

const constructProfile: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "intellect-presence",
  noStamina: true,
  fortitudeImmunity: true,
};

function damageCondition(
  participantId: string,
  conditionId: string,
  id: string,
): ConditionInstance {
  return {
    id,
    participantId,
    conditionId,
    label: conditionId,
    components: ["condition"],
    source: "damage-resistance",
  };
}

function apply(state: SessionState, event: SessionEvent): SessionState {
  return applySessionEvent(state, event).state;
}

function repairConstructEvent(
  overrides: Record<string, unknown> = {},
): SessionEvent {
  return {
    type: "repair-construct",
    participantId: "construct-1",
    check: { skillId: "TECNOLOGIA", outcome: "success" },
    source: "technology-check",
    ...overrides,
  } as unknown as SessionEvent;
}

function damagedConstruct(): SessionState {
  let state = apply(
    createSessionState(),
    createConstructParticipantRegistrationEvent({
      participantId: "construct-1",
      profile: constructProfile,
    }) as SessionEvent,
  );
  state = apply(state, {
    type: "record-damage",
    participantId: "construct-1",
    amount: 3,
  });
  state = apply(state, {
    type: "apply-condition",
    condition: damageCondition("construct-1", "abatido", "damage-1"),
  });
  state = apply(state, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "damage-penalty-1",
      participantId: "construct-1",
      label: "Dano: penalidade de Resistência",
      value: -1,
      appliesTo: ["salvamento"],
      source: "damage-resistance",
    },
  });
  state = apply(state, {
    type: "apply-condition",
    condition: {
      ...damageCondition("construct-1", "restrained", "unrelated-1"),
      source: "power:restrain",
    },
  });
  state = apply(state, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "unrelated-modifier-1",
      participantId: "construct-1",
      label: "Cobertura",
      value: 2,
      appliesTo: ["defesa"],
      source: "power:cover",
    },
  });
  return state;
}

describe("Construct damage and repair", () => {
  it.each([
    ["condition durations", advanceConditionDurations],
    ["round durations", advanceSessionDurations],
    [
      "turn durations",
      (state: SessionState) =>
        advanceSessionTurnDurations(state, "construct-1"),
    ],
    ["scene end", endSessionScene],
    ["session recovery", recoverSessionState],
    [
      "another participant's natural recovery",
      (state: SessionState) => {
        const injured = apply(state, {
          type: "apply-condition",
          condition: damageCondition("hero-1", "tonto", "hero-damage"),
        });
        const recovered = recoverNaturalDamage(injured, "hero-1");
        expect(recovered.changed).toBe(true);
        return recovered.state;
      },
    ],
  ] as const)("keeps Construct history through %s", (_name, transition) => {
    const damaged = damagedConstruct();
    const history = damaged.constructDamageHistory;
    expect(history).toHaveLength(3);
    expect(transition(damaged).constructDamageHistory).toEqual(history);
  });

  it("keeps damage and repair milestones visible after reload and unrelated events", () => {
    const damaged = damagedConstruct();
    expect(damaged.constructDamageHistory?.at(-1)).toMatchObject({
      kind: "damage",
      participantId: "construct-1",
      toughnessPenalty: -1,
    });
    const restored: SessionState = JSON.parse(JSON.stringify(damaged));
    const repaired = applySessionEvent(restored, repairConstructEvent()).state;
    const later = applySessionEvent(repaired, {
      type: "register-participant",
      participantId: "other",
      kind: "character",
    }).state;
    expect(later.constructDamageHistory?.at(-1)).toMatchObject({
      kind: "repair",
      participantId: "construct-1",
      conditions: [],
      toughnessPenalty: 0,
    });
    expect(later.constructDamageHistory?.slice(0, -1)).toEqual(
      damaged.constructDamageHistory,
    );
  });

  it("persists noStamina in the Construct session registration", () => {
    const event = createConstructParticipantRegistrationEvent({
      participantId: "construct-1",
      profile: constructProfile,
    });

    expect(event).toMatchObject({
      kind: "character",
      noStamina: true,
    });
    expect(
      apply(createSessionState(), event as SessionEvent).participants[
        "construct-1"
      ],
    ).toMatchObject({ kind: "character", noStamina: true });
  });

  it("does not offer natural character recovery to a Construct", () => {
    const state = damagedConstruct();

    const recovered = applySessionEvent(state, {
      type: "recover-natural-damage",
      participantId: "construct-1",
    });

    expect(recovered).toMatchObject({
      changed: false,
      state,
    });
  });

  it("repairs damage-resistance consequences while preserving unrelated state and history", () => {
    const state = damagedConstruct();
    const before = structuredClone(state);

    const repaired = applySessionEvent(state, repairConstructEvent());

    expect(repaired.changed).toBe(true);
    expect(repaired.state.participants["construct-1"]).toMatchObject({
      damage: 3,
      conditions: [
        expect.objectContaining({
          id: "unrelated-1",
          conditionId: "restrained",
        }),
      ],
      temporaryModifiers: [
        expect.objectContaining({
          id: "unrelated-modifier-1",
          value: 2,
        }),
      ],
    });
    expect(repaired.state.participants["construct-1"].conditions).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "damage-1" })]),
    );
    expect(
      repaired.state.participants["construct-1"].temporaryModifiers,
    ).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "damage-penalty-1" }),
      ]),
    );
    expect(state).toEqual(before);
  });

  it.each([
    ["a normal character", { kind: "character" }],
    ["an inanimate object", { kind: "object" }],
  ])("rejects repair of %s", (_label, registration) => {
    const state = apply(createSessionState(), {
      type: "register-participant",
      participantId: "construct-1",
      ...registration,
    } as SessionEvent);

    expect(() => applySessionEvent(state, repairConstructEvent())).toThrow(
      /Construct|reparo/i,
    );
  });

  it("rejects repair without damage and rejects failed Technology evidence", () => {
    const registered = apply(
      createSessionState(),
      createConstructParticipantRegistrationEvent({
        participantId: "construct-1",
        profile: constructProfile,
      }) as SessionEvent,
    );

    expect(() => applySessionEvent(registered, repairConstructEvent())).toThrow(
      /dano|reparo/i,
    );

    const state = damagedConstruct();
    expect(() =>
      applySessionEvent(
        state,
        repairConstructEvent({
          check: { skillId: "TECNOLOGIA", outcome: "failure" },
        }),
      ),
    ).toThrow(/Technology|sucesso|check/i);
    expect(state.participants["construct-1"].conditions).toHaveLength(2);
  });
});
