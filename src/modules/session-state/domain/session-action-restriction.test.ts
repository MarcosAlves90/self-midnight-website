import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "./session-state";
import { getSessionActionRestriction } from "./session-action-restriction";

function sessionWithCondition(
  conditionId: string,
  label: string,
): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "dazed-1",
      participantId: "hero-1",
      conditionId,
      label,
      components: ["action"],
    },
  }).state;
}

function sessionWithDazed(): ReturnType<typeof createSessionState> {
  return sessionWithCondition("tonto", "Tonto");
}

function sessionWithAsleep(): ReturnType<typeof createSessionState> {
  return sessionWithCondition("adormecido", "Adormecido");
}

describe("session action restriction", () => {
  it("identifies Tonto as a dazed restriction", () => {
    expect(getSessionActionRestriction(sessionWithDazed(), "hero-1")).toBe(
      "dazed",
    );
  });

  it.each(["abatido", "staggered"] as const)(
    "projects %s as Dazed",
    (conditionId) => {
      expect(
        getSessionActionRestriction(
          sessionWithCondition(conditionId, conditionId),
          "hero-1",
        ),
      ).toBe("dazed");
    },
  );

  it("keeps Stunned as the stronger restriction over Abatido", () => {
    const session = sessionWithCondition("abatido", "Abatido");
    const sessionWithStunned = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "stunned-1",
        participantId: "hero-1",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["action"],
      },
    }).state;

    expect(getSessionActionRestriction(sessionWithStunned, "hero-1")).toBe(
      "stunned",
    );
  });

  it("returns no restriction for missing or unaffected participants", () => {
    expect(getSessionActionRestriction(createSessionState(), "hero-1")).toBe(
      "none",
    );
  });

  it("identifies Atordoado and gives it priority over Tonto", () => {
    const session = sessionWithCondition("atordoado", "Atordoado");

    expect(getSessionActionRestriction(session, "hero-1")).toBe("stunned");
  });

  it("accepts the legacy stunned condition id", () => {
    const session = sessionWithCondition("stunned", "Atordoado");

    expect(getSessionActionRestriction(session, "hero-1")).toBe("stunned");
  });

  it("keeps Stunned as the stronger restriction when both conditions exist", () => {
    const dazed = sessionWithDazed();
    const session = applySessionEvent(dazed, {
      type: "apply-condition",
      condition: {
        id: "stunned-1",
        participantId: "hero-1",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["action"],
      },
    }).state;

    expect(getSessionActionRestriction(session, "hero-1")).toBe("stunned");
  });

  it("projects Asleep as the existing stunned action restriction", () => {
    expect(getSessionActionRestriction(sessionWithAsleep(), "hero-1")).toBe(
      "stunned",
    );
  });

  it("accepts the English asleep compatibility identifier", () => {
    expect(
      getSessionActionRestriction(
        sessionWithCondition("asleep", "Asleep"),
        "hero-1",
      ),
    ).toBe("stunned");
  });

  it.each([
    ["incapacitado", "Incapacitado"],
    ["moribundo", "Moribundo"],
    ["incapacitated", "Incapacitated"],
    ["dying", "Dying"],
  ] as const)(
    "projects %s as the existing stunned action restriction",
    (conditionId, label) => {
      expect(
        getSessionActionRestriction(
          sessionWithCondition(conditionId, label),
          "hero-1",
        ),
      ).toBe("stunned");
    },
  );

  it.each(["surpreso", "surprised"] as const)(
    "projects %s as the existing stunned action restriction",
    (conditionId) => {
      expect(
        getSessionActionRestriction(
          sessionWithCondition(conditionId, conditionId),
          "hero-1",
        ),
      ).toBe("stunned");
    },
  );

  it("keeps Surprised as the stronger restriction over Dazed", () => {
    const dazed = sessionWithDazed();
    const session = applySessionEvent(dazed, {
      type: "apply-condition",
      condition: {
        id: "surprised-1",
        participantId: "hero-1",
        conditionId: "surprised",
        label: "Surprised",
        components: ["condition"],
      },
    }).state;

    expect(getSessionActionRestriction(session, "hero-1")).toBe("stunned");
  });

  it.each([
    "debilitated-strength",
    "debilitated-agility",
    "debilitated-dexterity",
    "debilitated-stamina",
  ] as const)("projects %s as Stunned", (conditionId) => {
    expect(
      getSessionActionRestriction(
        sessionWithCondition(conditionId, conditionId),
        "hero-1",
      ),
    ).toBe("stunned");
  });

  it("projects Debilitated Fighting as Dazed", () => {
    expect(
      getSessionActionRestriction(
        sessionWithCondition("debilitated-fighting", "debilitated-fighting"),
        "hero-1",
      ),
    ).toBe("dazed");
  });

  it.each([
    "debilitated-intellect",
    "debilitated-awareness",
    "debilitated-presence",
  ] as const)("does not infer an action restriction from %s", (conditionId) => {
    expect(
      getSessionActionRestriction(
        sessionWithCondition(conditionId, conditionId),
        "hero-1",
      ),
    ).toBe("none");
  });
});
