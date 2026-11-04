import { describe, expect, it } from "vitest";

import {
  HINDERED_CONDITION_IDS,
  IMMOBILE_CONDITION_IDS,
  RESTRAINED_CONDITION_IDS,
  isHinderedCondition,
  isImmobileCondition,
} from "./condition-implications";
import { getSessionMovementRestriction } from "./session-movement-restriction";
import { applySessionEvent, createSessionState } from "./session-state";

function sessionWithConditions(
  conditionIds: readonly string[],
  participantId = "hero-1",
): ReturnType<typeof createSessionState> {
  return conditionIds.reduce((session, conditionId, index) => {
    return applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: `condition-${index + 1}`,
        participantId,
        conditionId,
        label: conditionId,
        components: ["movement"],
      },
    }).state;
  }, createSessionState());
}

function sessionWithAbsentAbilities(
  absentAbilities: readonly ("FOR" | "AGI" | "DES")[],
  participantId = "hero-1",
): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
    absentAbilities,
  }).state;
}

describe("session movement restriction", () => {
  it.each(HINDERED_CONDITION_IDS)("recognizes Hindered source %s", (id) => {
    expect(isHinderedCondition(id)).toBe(true);
    expect(
      getSessionMovementRestriction(sessionWithConditions([id]), "hero-1"),
    ).toBe("hindered");
  });

  it.each(IMMOBILE_CONDITION_IDS)("recognizes Immobile source %s", (id) => {
    expect(isImmobileCondition(id)).toBe(true);
    expect(
      getSessionMovementRestriction(sessionWithConditions([id]), "hero-1"),
    ).toBe("immobile");
  });

  it.each(RESTRAINED_CONDITION_IDS)(
    "projects Restrained source %s as Hindered",
    (id) => {
      expect(
        getSessionMovementRestriction(sessionWithConditions([id]), "hero-1"),
      ).toBe("hindered");
    },
  );

  it("lets an explicit Immobile implication supersede Restrained", () => {
    expect(
      getSessionMovementRestriction(
        sessionWithConditions(["restrained", "immobile"]),
        "hero-1",
      ),
    ).toBe("immobile");
  });

  it("projects Bound through its Immobile implication", () => {
    expect(isImmobileCondition("bound")).toBe(true);
    expect(
      getSessionMovementRestriction(sessionWithConditions(["bound"]), "hero-1"),
    ).toBe("immobile");
  });

  it("lets Immobile supersede Hindered regardless of ledger order", () => {
    expect(
      getSessionMovementRestriction(
        sessionWithConditions(["impedido", "imovel"]),
        "hero-1",
      ),
    ).toBe("immobile");
    expect(
      getSessionMovementRestriction(
        sessionWithConditions(["imovel", "impedido"]),
        "hero-1",
      ),
    ).toBe("immobile");
  });

  it("returns normal for missing participants and unrelated conditions", () => {
    expect(getSessionMovementRestriction(createSessionState(), "hero-1")).toBe(
      "normal",
    );
    expect(
      getSessionMovementRestriction(
        sessionWithConditions(["vulneravel"]),
        "hero-1",
      ),
    ).toBe("normal");
    expect(isHinderedCondition("restrito")).toBe(false);
    expect(isImmobileCondition("restrito")).toBe(false);
  });

  it("is participant-scoped and does not mutate the session", () => {
    const session = sessionWithConditions(["impedido"]);
    const sessionWithOtherParticipant = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "condition-villain-1",
        participantId: "villain-1",
        conditionId: "imovel",
        label: "imovel",
        components: ["movement"],
      },
    }).state;
    const beforeQuery = structuredClone(sessionWithOtherParticipant);

    expect(
      getSessionMovementRestriction(sessionWithOtherParticipant, "hero-1"),
    ).toBe("hindered");
    expect(
      getSessionMovementRestriction(sessionWithOtherParticipant, "villain-1"),
    ).toBe("immobile");
    expect(sessionWithOtherParticipant).toEqual(beforeQuery);
  });

  it.each([
    "debilitated-strength",
    "debilitated-agility",
    "debilitated-dexterity",
  ] as const)("projects %s as Immobile", (conditionId) => {
    expect(
      getSessionMovementRestriction(
        sessionWithConditions([conditionId]),
        "hero-1",
      ),
    ).toBe("immobile");
  });

  it.each([
    "debilitated-stamina",
    "debilitated-fighting",
    "debilitated-intellect",
    "debilitated-awareness",
    "debilitated-presence",
  ] as const)("does not infer movement restriction from %s", (conditionId) => {
    expect(
      getSessionMovementRestriction(
        sessionWithConditions([conditionId]),
        "hero-1",
      ),
    ).toBe("normal");
  });

  it("projects the complete absent Strength and Agility pair as Immobile", () => {
    expect(
      getSessionMovementRestriction(
        sessionWithAbsentAbilities(["FOR", "AGI"]),
        "hero-1",
      ),
    ).toBe("immobile");
  });

  it.each([["FOR"], ["AGI"]] as const)(
    "does not infer Immobile from only absent %s",
    (abilityId) => {
      expect(
        getSessionMovementRestriction(
          sessionWithAbsentAbilities([abilityId]),
          "hero-1",
        ),
      ).toBe("normal");
    },
  );
});
