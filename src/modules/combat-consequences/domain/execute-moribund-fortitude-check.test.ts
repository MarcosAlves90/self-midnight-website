import { describe, expect, it, vi } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  type ConditionInstance,
  type SessionState,
} from "../../session-state";
import {
  executeMoribundFortitudeCheck,
  type MoribundFortitudeCheckRequest,
} from "./execute-moribund-fortitude-check";

const request: MoribundFortitudeCheckRequest = {
  participantId: "hero-1",
  modifiers: [{ label: "Fortitude", value: 0 }],
};

function moribund(failureDegrees?: number): ConditionInstance {
  return {
    id: "moribund-1",
    participantId: "hero-1",
    conditionId: "moribundo",
    label: "Moribundo",
    components: ["condition"],
    source: "damage-resistance",
    duration: { kind: "until-recovery" },
    ...(failureDegrees === undefined ? {} : { failureDegrees }),
  };
}

function sessionWithMoribund(failureDegrees?: number): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: moribund(failureDegrees),
  }).state;
}

describe("executeMoribundFortitudeCheck", () => {
  it("keeps Moribundo after one degree of success", () => {
    const session = sessionWithMoribund();

    const result = executeMoribundFortitudeCheck(session, request, () => 15);

    expect(result.status).toBe("continues");
    expect(result.resolution.check.degree).toBe(1);
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
  });

  it("adds the Debilitated Stamina penalty only to the death check", () => {
    const session = applySessionEvent(sessionWithMoribund(), {
      type: "apply-condition",
      condition: {
        id: "debilitated-stamina-1",
        participantId: "hero-1",
        conditionId: "debilitated-stamina",
        label: "Debilitated Stamina",
        components: ["condition"],
      },
    }).state;

    const result = executeMoribundFortitudeCheck(session, request, () => 15);

    expect(result.resolution.check.request.modifiers).toEqual([
      { label: "Fortitude", value: 0 },
      { label: "Vigor debilitado: evitar a morte", value: -5 },
    ]);
  });

  it("stabilizes with two degrees of success", () => {
    const result = executeMoribundFortitudeCheck(
      sessionWithMoribund(),
      { ...request, modifiers: [{ label: "Fortitude", value: 5 }] },
      () => 15,
    );

    expect(result.status).toBe("stabilized");
    expect(result.resolution.check.degree).toBe(2);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "hero-1",
        conditionInstanceId: "moribund-1",
      },
    ]);
    expect(result.session.participants["hero-1"].conditions).toEqual([]);
  });

  it("accumulates failure degrees on the same Moribundo instance", () => {
    const result = executeMoribundFortitudeCheck(
      sessionWithMoribund(),
      request,
      () => 14,
    );

    expect(result.status).toBe("continues");
    expect(result.resolution.check.degree).toBe(-1);
    expect(result.events.map((event) => event.type)).toEqual([
      "remove-condition",
      "apply-condition",
    ]);
    expect(result.session.participants["hero-1"].conditions).toEqual([
      { ...moribund(), failureDegrees: 1 },
    ]);
  });

  it("becomes Morto when accumulated failure degrees reach three", () => {
    const result = executeMoribundFortitudeCheck(
      sessionWithMoribund(2),
      request,
      () => 14,
    );

    expect(result.status).toBe("dead");
    expect(result.session.participants["hero-1"].conditions).toEqual([
      {
        id: "moribund-1",
        participantId: "hero-1",
        conditionId: "morto",
        label: "Morto",
        components: ["condition"],
        source: "damage-resistance",
        duration: { kind: "permanent" },
      },
    ]);
  });

  it("rejects a participant without Moribundo before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeMoribundFortitudeCheck(createSessionState(), request, rollD20),
    ).toThrow("participant must have moribundo condition");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("does not mutate the request, condition or session", () => {
    const session = sessionWithMoribund();
    const beforeSession = structuredClone(session);
    const beforeRequest = structuredClone(request);

    executeMoribundFortitudeCheck(session, request, () => 14);

    expect(session).toEqual(beforeSession);
    expect(request).toEqual(beforeRequest);
    expect(session.participants["hero-1"].conditions[0]).toEqual(moribund());
  });
});
