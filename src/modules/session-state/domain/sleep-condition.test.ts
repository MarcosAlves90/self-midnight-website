import { describe, expect, it } from "vitest";

import type { ConditionInstance } from "./types";
import { applySessionEvent, createSessionState } from "./session-state";
import { wakeSessionParticipant } from "./sleep-condition";

function condition(id: string, conditionId: string): ConditionInstance {
  return {
    id,
    participantId: "hero-1",
    conditionId,
    label: conditionId,
    components: ["condition"],
  };
}

function sessionWithConditions(conditions: readonly ConditionInstance[]) {
  return conditions.reduce(
    (session, current) =>
      applySessionEvent(session, {
        type: "apply-condition",
        condition: current,
      }).state,
    createSessionState(),
  );
}

describe("wakeSessionParticipant", () => {
  it.each([
    ["hearing-perception", { hearingDegrees: 3 }],
    ["sudden-movement", {}],
    ["resistance-check", {}],
  ] as const)("wakes Asleep from %s evidence", (reason, evidence) => {
    const asleep = condition("asleep-1", "adormecido");
    const independent = condition("dazed-1", "tonto");
    const session = sessionWithConditions([asleep, independent]);

    const result = wakeSessionParticipant(session, {
      participantId: "hero-1",
      reason,
      ...evidence,
    });

    expect(result.woke).toBe(true);
    expect(result.session.participants["hero-1"].conditions).toEqual([
      independent,
    ]);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "hero-1",
        conditionInstanceId: "asleep-1",
      },
    ]);
    expect(session.participants["hero-1"].conditions).toEqual([
      asleep,
      independent,
    ]);
  });

  it("removes every sleep instance, including the compatibility id", () => {
    const session = sessionWithConditions([
      condition("sleep-1", "adormecido"),
      condition("sleep-2", "asleep"),
    ]);

    const result = wakeSessionParticipant(session, {
      participantId: "hero-1",
      reason: "sudden-movement",
    });

    expect(result.session.participants["hero-1"].conditions).toEqual([]);
    expect(result.events).toHaveLength(2);
  });

  it("requires three hearing degrees before changing state", () => {
    const session = sessionWithConditions([condition("sleep-1", "adormecido")]);
    const before = structuredClone(session);

    expect(() =>
      wakeSessionParticipant(session, {
        participantId: "hero-1",
        reason: "hearing-perception",
        hearingDegrees: 2,
      }),
    ).toThrow("sleep wake hearing perception requires at least three degrees");
    expect(session).toEqual(before);
  });

  it("is idempotent when the participant is already awake", () => {
    const session = sessionWithConditions([condition("sleep-1", "adormecido")]);
    const first = wakeSessionParticipant(session, {
      participantId: "hero-1",
      reason: "resistance-check",
    });
    const second = wakeSessionParticipant(first.session, {
      participantId: "hero-1",
      reason: "resistance-check",
    });

    expect(second.woke).toBe(false);
    expect(second.events).toEqual([]);
    expect(second.session).toBe(first.session);
  });

  it("rejects hearing degrees on non-hearing evidence", () => {
    const session = sessionWithConditions([condition("sleep-1", "adormecido")]);

    expect(() =>
      wakeSessionParticipant(session, {
        participantId: "hero-1",
        reason: "sudden-movement",
        hearingDegrees: 3,
      }),
    ).toThrow(
      "sleep wake hearing degrees are only valid for hearing perception",
    );
  });
});
