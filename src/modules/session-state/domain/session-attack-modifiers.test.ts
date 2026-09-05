import { describe, expect, it } from "vitest";

import type { ConditionInstance } from "./types";
import { applySessionEvent, createSessionState } from "./session-state";
import {
  collectSessionAttackConditionModifiers,
  type SessionAttackModifierRequest,
} from "./session-attack-modifiers";

function condition(
  participantId: string,
  conditionId: "caido" | "prone",
): ConditionInstance {
  return {
    id: `${participantId}-${conditionId}`,
    participantId,
    conditionId,
    label: conditionId === "caido" ? "Caído" : "Prone",
    components: ["movement", "attack"],
  };
}

function proneSession(): ReturnType<typeof createSessionState> {
  let state = createSessionState();
  for (const participantId of ["hero-1", "villain-1"]) {
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: condition(
        participantId,
        participantId === "hero-1" ? "caido" : "prone",
      ),
    }).state;
  }
  return state;
}

function applyCondition(
  state: ReturnType<typeof createSessionState>,
  participantId: string,
  conditionId: string,
  label = conditionId,
): ReturnType<typeof createSessionState> {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: `${participantId}-${conditionId}`,
      participantId,
      conditionId,
      label,
      components: ["check"],
    },
  }).state;
}

function request(
  overrides: Partial<SessionAttackModifierRequest> = {},
): SessionAttackModifierRequest {
  return {
    attackerId: "hero-1",
    targetId: "villain-1",
    range: "close",
    ...overrides,
  };
}

describe("session prone attack modifiers", () => {
  it("penalizes a prone attacker and benefits a close attacker against a prone target", () => {
    expect(
      collectSessionAttackConditionModifiers(proneSession(), request()),
    ).toEqual([
      { label: "Caído: ataque corpo a corpo", value: -5 },
      { label: "Alvo caído: ataque corpo a corpo", value: 5 },
    ]);
  });

  it("penalizes a ranged attack against a prone target without penalizing the prone attacker", () => {
    expect(
      collectSessionAttackConditionModifiers(
        proneSession(),
        request({ range: "ranged" }),
      ),
    ).toEqual([{ label: "Alvo caído: ataque à distância", value: -5 }]);
  });

  it.each(["other"] as const)(
    "does not infer attack modifiers for an unclassified range (%s)",
    (range) => {
      expect(
        collectSessionAttackConditionModifiers(
          proneSession(),
          request({ range }),
        ),
      ).toEqual([]);
    },
  );

  it("does not mutate the session or stack duplicate prone instances", () => {
    let session = proneSession();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        ...condition("villain-1", "prone"),
        id: "villain-1-prone-duplicate",
      },
    }).state;
    const before = structuredClone(session);

    expect(
      collectSessionAttackConditionModifiers(
        session,
        request({ range: "ranged" }),
      ),
    ).toEqual([{ label: "Alvo caído: ataque à distância", value: -5 }]);
    expect(session).toEqual(before);
  });

  it("projects only the attacker's Attack Impaired condition", () => {
    let session = createSessionState();
    session = applyCondition(
      session,
      "hero-1",
      "attack-impaired",
      "Attack Impaired",
    );
    session = applyCondition(
      session,
      "villain-1",
      "attack-disabled",
      "Attack Disabled",
    );

    expect(collectSessionAttackConditionModifiers(session, request())).toEqual([
      { label: "Attack Impaired", value: -2 },
    ]);
  });

  it("uses Attack Disabled precedence over Attack Impaired", () => {
    let session = createSessionState();
    session = applyCondition(
      session,
      "hero-1",
      "attack-impaired",
      "Attack Impaired",
    );
    session = applyCondition(
      session,
      "hero-1",
      "attack-disabled",
      "Attack Disabled",
    );

    expect(collectSessionAttackConditionModifiers(session, request())).toEqual([
      { label: "Attack Disabled", value: -5 },
    ]);
  });
});
