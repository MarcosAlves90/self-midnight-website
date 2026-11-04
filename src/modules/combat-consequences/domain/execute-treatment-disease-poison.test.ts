import { describe, expect, it, vi } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../../session-state";
import {
  executeTreatmentDiseasePoison,
  type TreatmentDiseasePoisonRequest,
} from "./execute-treatment-disease-poison";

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

const baseRequest: TreatmentDiseasePoisonRequest = {
  actorId: "hero-1",
  targetId: "hero-2",
  descriptors: ["doença"],
  skills: [treatmentSkill],
  attributes: [treatmentAttribute],
  difficulty: { label: "CD da doença", value: 15, kind: "cd" },
};

function sessionWithParticipants(): SessionState {
  let session = createSessionState();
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
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "target-condition-1",
      participantId: "hero-2",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
  return session;
}

function sessionWithAbsentIntellect(): SessionState {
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
  return session;
}

describe("executeTreatmentDiseasePoison", () => {
  it("grants +2 after one degree of Treatment success", () => {
    const result = executeTreatmentDiseasePoison(
      sessionWithParticipants(),
      baseRequest,
      () => 15,
    );

    expect(result.bonus).toBe(2);
    expect(result.session.participants["hero-2"].temporaryModifiers).toEqual([
      expect.objectContaining({
        participantId: "hero-2",
        value: 2,
        appliesTo: ["salvamento"],
        appliesToDescriptors: ["doença"],
        consumption: "next-applicable-check",
        source: "treatment:disease-poison",
      }),
    ]);
    expect(result.events).toEqual([
      expect.objectContaining({ type: "apply-temporary-modifier" }),
    ]);
  });

  it("grants +5 after three or more degrees of Treatment success", () => {
    const result = executeTreatmentDiseasePoison(
      sessionWithParticipants(),
      baseRequest,
      () => 18,
    );

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Treatment check");
    }
    expect(result.resolution.result.skill.check.degree).toBeGreaterThanOrEqual(
      3,
    );
    expect(result.bonus).toBe(5);
    expect(
      result.session.participants["hero-2"].temporaryModifiers[0].value,
    ).toBe(5);
  });

  it("does not grant a bonus after a failed Treatment check", () => {
    const session = sessionWithParticipants();

    const result = executeTreatmentDiseasePoison(session, baseRequest, () => 1);

    expect(result.bonus).toBe(0);
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
  });

  it("returns automatic failure without rolling when Intellect is absent", () => {
    const session = sessionWithAbsentIntellect();
    const before = structuredClone(session);
    const rollD20 = vi.fn(() => 20);

    const result = executeTreatmentDiseasePoison(session, baseRequest, rollD20);

    expect(result.resolution.kind).toBe("automatic-failure");
    if (result.resolution.kind === "automatic-failure") {
      expect(result.resolution.requiredAbilityId).toBe("INT");
    }
    expect(result.bonus).toBe(0);
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
    expect(session).toEqual(before);
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("allows self-treatment with one explicit -5 circumstance penalty", () => {
    const request = { ...baseRequest, actorId: "hero-1", targetId: "hero-1" };

    const result = executeTreatmentDiseasePoison(
      sessionWithParticipants(),
      request,
      () => 15,
    );

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Treatment check");
    }
    expect(
      result.resolution.result.skill.check.request.modifiers,
    ).toContainEqual({
      label: "Tratamento de si mesmo",
      value: -5,
    });
    expect(result.bonus).toBe(2);
    expect(
      result.session.participants["hero-1"].temporaryModifiers,
    ).toHaveLength(1);
  });

  it("canonicalizes supported disease and poison descriptors", () => {
    const result = executeTreatmentDiseasePoison(
      sessionWithParticipants(),
      { ...baseRequest, descriptors: ["DOENCA", "veneno"] },
      () => 15,
    );

    expect(
      result.session.participants["hero-2"].temporaryModifiers[0]
        .appliesToDescriptors,
    ).toEqual(["doença", "veneno"]);
  });

  it("rejects unsupported descriptors before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeTreatmentDiseasePoison(
        sessionWithParticipants(),
        { ...baseRequest, descriptors: ["mental"] },
        rollD20,
      ),
    ).toThrow("descriptors must include disease or poison");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("does not mutate session, request or nested inputs", () => {
    const session = sessionWithParticipants();
    const request = structuredClone(baseRequest);
    const beforeSession = structuredClone(session);
    const beforeRequest = structuredClone(request);

    executeTreatmentDiseasePoison(session, request, () => 15);

    expect(session).toEqual(beforeSession);
    expect(request).toEqual(beforeRequest);
  });
});
