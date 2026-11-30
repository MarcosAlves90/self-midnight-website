import { describe, expect, it } from "vitest";

import type { ConditionInstance } from "./types";
import { applySessionEvent, createSessionState } from "./session-state";
import {
  collectSessionAttackAbilityModifiers,
  collectSessionAttackConditionModifiers,
  collectSessionAttackModifiers,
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

function applyWeakened(
  state: ReturnType<typeof createSessionState>,
  id: string,
  participantId: string,
  traitId: string,
  points: number,
): ReturnType<typeof createSessionState> {
  return applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id,
      participantId,
      traitId,
      points,
      maximum: 5,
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
  it("projects weakened Fighting into close attack checks", () => {
    const session = applyWeakened(
      createSessionState(),
      "weak-lut-1",
      "hero-1",
      "LUT",
      2,
    );

    expect(
      collectSessionAttackAbilityModifiers(
        session,
        request({ range: "close" }),
      ),
    ).toEqual([{ label: "Luta enfraquecida", value: -1 }]);
  });

  it("projects weakened Dexterity into ranged attack checks", () => {
    const session = applyWeakened(
      createSessionState(),
      "weak-des-1",
      "hero-1",
      "DES",
      3,
    );

    expect(
      collectSessionAttackAbilityModifiers(
        session,
        request({ range: "ranged" }),
      ),
    ).toEqual([{ label: "Destreza enfraquecida", value: -2 }]);
  });

  it("keeps weakened attack abilities isolated by participant and range", () => {
    let session = createSessionState();
    session = applyWeakened(session, "weak-lut-1", "hero-1", "LUT", 2);
    session = applyWeakened(session, "weak-lut-2", "hero-1", "LUT", 1);
    session = applyWeakened(
      session,
      "weak-lut-villain-1",
      "villain-1",
      "LUT",
      4,
    );
    session = applyWeakened(session, "weak-des-1", "hero-1", "DES", 3);
    const before = structuredClone(session);

    expect(
      collectSessionAttackAbilityModifiers(
        session,
        request({ range: "close" }),
      ),
    ).toEqual([{ label: "Luta enfraquecida", value: -2 }]);
    expect(
      collectSessionAttackAbilityModifiers(
        session,
        request({ range: "ranged" }),
      ),
    ).toEqual([{ label: "Destreza enfraquecida", value: -2 }]);
    expect(
      collectSessionAttackAbilityModifiers(
        session,
        request({ range: "other" }),
      ),
    ).toEqual([]);
    expect(session).toEqual(before);
  });

  it("prepends ability loss while preserving condition and prone ordering", () => {
    let session = applyWeakened(
      createSessionState(),
      "weak-lut-1",
      "hero-1",
      "LUT",
      2,
    );
    session = applyCondition(
      session,
      "hero-1",
      "attack-impaired",
      "Attack Impaired",
    );
    session = applyCondition(session, "villain-1", "prone", "Prone");

    expect(collectSessionAttackModifiers(session, request())).toEqual([
      { label: "Luta enfraquecida", value: -1 },
      { label: "Attack Impaired", value: -2 },
      { label: "Alvo caído: ataque corpo a corpo", value: 5 },
    ]);
  });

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

  it("removes only the trained prone attacker's close penalty", () => {
    let session = applySessionEvent(proneSession(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      proneFighting: true,
    }).state;
    session = applyCondition(session, "hero-1", "attack-impaired", "Attack Impaired");

    expect(collectSessionAttackConditionModifiers(session, request())).toEqual([
      { label: "Attack Impaired", value: -2 },
      { label: "Alvo caído: ataque corpo a corpo", value: 5 },
    ]);
    expect(session.participants["hero-1"].conditions.some((item) => item.participantId === "hero-1" && item.conditionId === "caido")).toBe(true);
  });

  it("protects a trained prone target only from a confirmed adjacent close attack", () => {
    const session = applySessionEvent(proneSession(), {
      type: "register-participant",
      participantId: "villain-1",
      kind: "character",
      proneFighting: true,
    }).state;

    expect(collectSessionAttackConditionModifiers(session, request({ adjacent: true }))).toEqual([
      { label: "Caído: ataque corpo a corpo", value: -5 },
    ]);
    for (const adjacent of [undefined, false]) {
      expect(
        collectSessionAttackConditionModifiers(session, request(
          adjacent === undefined ? {} : { adjacent },
        )),
      ).toContainEqual({ label: "Alvo caído: ataque corpo a corpo", value: 5 });
    }
    expect(collectSessionAttackConditionModifiers(session, request({ range: "ranged", adjacent: true }))).toEqual([
      { label: "Alvo caído: ataque à distância", value: -5 },
    ]);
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
