import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "./session-state";
import { getSessionAwareness } from "./session-awareness";

function sessionWithCondition(conditionId: string) {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "condition-1",
      participantId: "hero-1",
      conditionId,
      label: conditionId,
      components: ["condition"],
    },
  }).state;
}

describe("session awareness", () => {
  it("projects Asleep as unaware", () => {
    expect(
      getSessionAwareness(sessionWithCondition("adormecido"), "hero-1"),
    ).toBe("unaware");
  });

  it("accepts the English asleep compatibility identifier", () => {
    expect(getSessionAwareness(sessionWithCondition("asleep"), "hero-1")).toBe(
      "unaware",
    );
  });

  it.each(["incapacitado", "moribundo", "incapacitated", "dying"] as const)(
    "projects %s as unaware",
    (conditionId) => {
      expect(
        getSessionAwareness(sessionWithCondition(conditionId), "hero-1"),
      ).toBe("unaware");
    },
  );

  it("projects an explicit Unaware condition", () => {
    expect(getSessionAwareness(sessionWithCondition("unaware"), "hero-1")).toBe(
      "unaware",
    );
  });

  it("keeps missing and unaffected participants aware", () => {
    expect(getSessionAwareness(createSessionState(), "hero-1")).toBe("aware");
    expect(getSessionAwareness(sessionWithCondition("tonto"), "hero-1")).toBe(
      "aware",
    );
  });
});
