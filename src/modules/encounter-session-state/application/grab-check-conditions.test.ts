import { describe, expect, it } from "vitest";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import {
  applySessionEvent,
  collectSessionAttackConditionModifiers,
} from "@/modules/session-state";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const request = {
  attackerId: "actor",
  targetId: "holder",
  range: "close",
  checkTrait: "fighting",
} as const;

describe("Bound check penalty", () => {
  it("is effective during checks without mutating or persisting the source", () => {
    const { encounter, session } = disarmFixture();
    const hold = changeEncounterGrabHold(encounter, "holder", {
      targetId: "actor",
      startedRound: 1,
      maintainedRound: 1,
      rank: 4,
      degree: 2,
      improvedGrab: false,
      improvedHold: false,
    });
    const projected = withGrabCheckConditions(
      hold,
      session,
      "actor",
      "ataque",
      "fighting",
    );
    expect(collectSessionAttackConditionModifiers(projected, request)).toEqual([
      { label: "Amarrado", value: -2 },
    ]);
    expect(session.participants.actor.conditions).toEqual([]);
    const after = changeEncounterGrabHold(hold, "holder", null);
    expect(withGrabCheckConditions(after, session, "actor")).toBe(session);
  });

  it("does not stack with stronger Disabled or erase the original condition", () => {
    const { encounter, session } = disarmFixture();
    const hold = changeEncounterGrabHold(encounter, "holder", {
      targetId: "actor",
      startedRound: 1,
      maintainedRound: 1,
      rank: 4,
      degree: 2,
      improvedGrab: false,
      improvedHold: false,
    });
    const disabled = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "disabled",
        participantId: "actor",
        conditionId: "disabled",
        label: "Debilitado",
        components: ["penalty"],
      },
    }).state;
    const projected = withGrabCheckConditions(
      hold,
      disabled,
      "actor",
      "ataque",
      "fighting",
    );
    expect(projected).toBe(disabled);
    expect(collectSessionAttackConditionModifiers(projected, request)).toEqual([
      { label: "Debilitado", value: -5 },
    ]);
  });
});
