import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "./session-state";
import { getSessionActionRestriction } from "./session-action-restriction";

function sessionWithDazed(): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "dazed-1",
      participantId: "hero-1",
      conditionId: "tonto",
      label: "Tonto",
      components: ["action"],
    },
  }).state;
}

describe("session action restriction", () => {
  it("identifies Tonto as a dazed restriction", () => {
    expect(getSessionActionRestriction(sessionWithDazed(), "hero-1")).toBe(
      "dazed",
    );
  });

  it("returns no restriction for missing or unaffected participants", () => {
    expect(getSessionActionRestriction(createSessionState(), "hero-1")).toBe(
      "none",
    );
  });
});
