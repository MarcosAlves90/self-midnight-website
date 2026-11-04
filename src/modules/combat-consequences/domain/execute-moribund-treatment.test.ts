import { describe, expect, it, vi } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../../session-state";
import {
  executeMoribundTreatment,
  type MoribundTreatmentRequest,
} from "./execute-moribund-treatment";

const treatmentSkill = {
  id: "TRATAMENTO",
  name: "Tratamento",
  attribute: "INT",
  value: 4,
  onlyTrained: true,
};

const treatmentAttribute = {
  id: "INT",
  name: "Intelecto",
  abbreviation: "INT",
  color: "blue",
  value: 3,
  type: "attribute" as const,
};

const request: MoribundTreatmentRequest = {
  actorId: "hero-1",
  targetId: "hero-2",
  skills: [treatmentSkill],
  attributes: [treatmentAttribute],
};

function sessionWithMoribund(): SessionState {
  let session = createSessionState();
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "moribund-1",
      participantId: "hero-2",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "actor-condition-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
  return session;
}

function sessionWithMoribundAndAbsentIntellect(): SessionState {
  let session = createSessionState();
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["INT"],
  }).state;
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "hero-2",
    kind: "character",
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "moribund-1",
      participantId: "hero-2",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
    },
  }).state;
  return session;
}

describe("executeMoribundTreatment", () => {
  it("stabilizes another moribund participant after a successful Treatment check", () => {
    const result = executeMoribundTreatment(
      sessionWithMoribund(),
      request,
      () => 15,
    );

    expect(result.status).toBe("stabilized");
    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Treatment check");
    }
    expect(result.resolution.result.skill.check.outcome).toBe("success");
    expect(result.resolution.result.skill.check.request.target).toEqual({
      label: "CD de Tratamento",
      value: 15,
      kind: "cd",
    });
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "hero-2",
        conditionInstanceId: "moribund-1",
      },
    ]);
    expect(result.session.participants["hero-2"].conditions).toEqual([]);
  });

  it("leaves Moribundo unchanged after a failed Treatment check", () => {
    const session = sessionWithMoribund();

    const result = executeMoribundTreatment(session, request, () => 1);

    expect(result.status).toBe("continues");
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
  });

  it("returns automatic failure without rolling when Intellect is absent", () => {
    const session = sessionWithMoribundAndAbsentIntellect();
    const before = structuredClone(session);
    const rollD20 = vi.fn(() => 20);

    const result = executeMoribundTreatment(session, request, rollD20);

    expect(result.status).toBe("continues");
    expect(result.resolution.kind).toBe("automatic-failure");
    if (result.resolution.kind === "automatic-failure") {
      expect(result.resolution.requiredAbilityId).toBe("INT");
    }
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
    expect(session).toEqual(before);
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects self-treatment before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeMoribundTreatment(
        sessionWithMoribund(),
        { ...request, actorId: "hero-2" },
        rollD20,
      ),
    ).toThrow("cannot stabilize self");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects an untrained Treatment skill before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeMoribundTreatment(
        sessionWithMoribund(),
        {
          ...request,
          skills: [{ ...treatmentSkill, value: 0 }],
        },
        rollD20,
      ),
    ).toThrow("skill requires training");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("passes explicit circumstance modifiers to Treatment", () => {
    const result = executeMoribundTreatment(
      sessionWithMoribund(),
      { ...request, modifiers: [{ label: "Sem ferramentas", value: -5 }] },
      () => 15,
    );

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Treatment check");
    }
    expect(
      result.resolution.result.skill.check.request.modifiers,
    ).toContainEqual({
      label: "Sem ferramentas",
      value: -5,
    });
  });

  it("keeps non-Moribundo state and inputs immutable", () => {
    const session = sessionWithMoribund();
    const beforeSession = structuredClone(session);
    const beforeRequest = structuredClone(request);

    executeMoribundTreatment(session, request, () => 15);

    expect(session).toEqual(beforeSession);
    expect(request).toEqual(beforeRequest);
    expect(session.participants["hero-1"].conditions).toHaveLength(1);
  });
});
