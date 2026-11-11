import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import { projectCharacterDefenses } from "./project-character-defenses";

const attributes = [
  { id: "LUT", value: 4 },
  { id: "AGI", value: 5 },
  { id: "VIG", value: 3 },
  { id: "PRO", value: 2 },
];

const defenses = {
  aparar: 2,
  esquiva: 1,
  fortitude: 4,
  resistencia: 5,
  vontade: 3,
};

describe("projectCharacterDefenses", () => {
  it("projects each defense from its associated attribute and investment", () => {
    const result = projectCharacterDefenses({ attributes, defenses });

    expect(result.aparar).toMatchObject({
      id: "aparar",
      attributeId: "LUT",
      base: 4,
      invested: 2,
      weakened: 0,
      total: 6,
    });
    expect(result.esquiva).toMatchObject({
      attributeId: "AGI",
      base: 5,
      invested: 1,
      total: 6,
    });
    expect(result.fortitude).toMatchObject({
      attributeId: "VIG",
      base: 3,
      invested: 4,
      total: 7,
    });
    expect(result.resistencia).toMatchObject({
      attributeId: "VIG",
      base: 3,
      invested: 5,
      total: 8,
    });
    expect(result.vontade).toMatchObject({
      attributeId: "PRO",
      base: 2,
      invested: 3,
      total: 5,
    });
  });

  it("projects direct Weaken PP loss onto purchased defense ranks without reducing the ability base", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-esquiva",
        participantId: "hero-1",
        traitId: "esquiva",
        points: 2,
        maximum: 5,
      },
    }).state;
    const result = projectCharacterDefenses({
      attributes,
      defenses: { ...defenses, esquiva: 4 },
      session,
      participantId: "hero-1",
    });

    expect(result.esquiva).toMatchObject({
      base: 5,
      invested: 4,
      weakened: 0,
      total: 7,
    });
    expect(result.aparar.total).toBe(6);
    expect(defenses.esquiva).toBe(1);
  });

  it.each([
    ["aparar", 5],
    ["esquiva", 5],
    ["fortitude", 6],
    ["resistencia", 7],
    ["vontade", 4],
  ] as const)(
    "subtracts direct Weaken PP from purchased %s ranks",
    (defenseId, expectedTotal) => {
      const session = applySessionEvent(createSessionState(), {
        type: "apply-weakened-trait",
        weakenedTrait: {
          id: `weaken-${defenseId}`,
          participantId: "hero-1",
          traitId: defenseId,
          points: 1,
          maximum: 5,
        },
      }).state;
      const result = projectCharacterDefenses({
        attributes,
        defenses,
        session,
        participantId: "hero-1",
      });

      expect(result[defenseId].total).toBe(expectedTotal);
      expect(result[defenseId].weakened).toBe(0);
    },
  );

  it("sets defenses without explicit abilities to zero and preserves their evidence", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
      absentAbilities: ["AGI", "VIG", "PRO"],
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "object-1",
    });

    expect(result.esquiva).toMatchObject({
      base: 5,
      invested: 1,
      weakened: 0,
      absentAbilities: ["AGI"],
      total: 0,
    });
    expect(result.fortitude).toMatchObject({
      base: 3,
      invested: 4,
      absentAbilities: ["VIG"],
      total: 0,
    });
    expect(result.vontade).toMatchObject({
      base: 2,
      invested: 3,
      absentAbilities: ["PRO"],
      total: 0,
    });
    expect(result.aparar.total).toBe(6);
    expect(result.resistencia.total).toBe(8);
  });

  it("records every mental ability that removes Will and keeps participant scope", () => {
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["PRE", "INT"],
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: "villain-1",
      kind: "character",
    }).state;

    const hero = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });
    const villain = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "villain-1",
    });

    expect(hero.vontade).toMatchObject({
      absentAbilities: ["INT", "PRE"],
      total: 0,
    });
    expect(villain.vontade).toMatchObject({ total: 5 });
    expect(villain.vontade).not.toHaveProperty("absentAbilities");
  });

  it("projects weakened losses into every defense based on the affected attribute", () => {
    const before = createSessionState();
    const session = applySessionEvent(before, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-vigor",
        participantId: "hero-1",
        traitId: "vig",
        points: 2,
        maximum: 5,
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });

    expect(result.fortitude).toMatchObject({
      base: 3,
      invested: 4,
      weakened: 1,
      total: 6,
    });
    expect(result.resistencia).toMatchObject({
      base: 3,
      invested: 5,
      weakened: 1,
      total: 7,
    });
    expect(result.aparar.weakened).toBe(0);
    expect(result.vontade.total).toBe(5);
    expect(attributes[2].value).toBe(3);
    expect(defenses.fortitude).toBe(4);
    expect(session).not.toBe(before);
  });

  it("isolates losses by participant and trait and defaults missing data to zero", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-agility-other",
        participantId: "villain-1",
        traitId: "AGI",
        points: 4,
        maximum: 5,
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes: [{ id: "AGI", value: 1 }],
      session,
      participantId: "hero-1",
    });

    expect(result.esquiva).toMatchObject({
      base: 1,
      invested: 0,
      weakened: 0,
      total: 1,
    });
    expect(result.aparar).toMatchObject({
      base: 0,
      invested: 0,
      weakened: 0,
      total: 0,
    });
  });

  it.each([
    "vulneravel",
    "vulnerable",
    "surpreso",
    "surprised",
    "restrained",
  ] as const)(
    "halves active defenses for %s participants and rounds up",
    (conditionId) => {
      const session = applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          id: `${conditionId}-1`,
          participantId: "hero-1",
          conditionId,
          label: conditionId,
          components: ["defesa-ativa"],
        },
      }).state;

      const result = projectCharacterDefenses({
        attributes,
        defenses,
        session,
        participantId: "hero-1",
      });

      expect(result.aparar.total).toBe(3);
      expect(result.esquiva.total).toBe(3);
      expect(result.fortitude.total).toBe(7);
      expect(result.resistencia.total).toBe(8);
      expect(result.vontade.total).toBe(5);
    },
  );

  it.each(["indefeso", "defenseless"] as const)(
    "sets active defenses to zero while %s",
    (conditionId) => {
      const session = applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          id: "defenseless-1",
          participantId: "hero-1",
          conditionId,
          label: conditionId,
          components: ["defesa-ativa"],
        },
      }).state;

      const result = projectCharacterDefenses({
        attributes,
        defenses,
        session,
        participantId: "hero-1",
      });

      expect(result.aparar.total).toBe(0);
      expect(result.esquiva.total).toBe(0);
      expect(result.fortitude.total).toBe(7);
      expect(result.resistencia.total).toBe(8);
      expect(result.vontade.total).toBe(5);
    },
  );

  it("gives defenseless precedence over vulnerable regardless of condition order", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "vulnerable-1",
        participantId: "hero-1",
        conditionId: "vulneravel",
        label: "Vulnerável",
        components: ["defesa-ativa"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "defenseless-1",
        participantId: "hero-1",
        conditionId: "indefeso",
        label: "Indefeso",
        components: ["defesa-ativa"],
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });

    expect(result.aparar.total).toBe(0);
    expect(result.esquiva.total).toBe(0);
  });

  it.each(["surpreso", "surprised"] as const)(
    "gives defenseless precedence over %s",
    (conditionId) => {
      let session = createSessionState();
      session = applySessionEvent(session, {
        type: "apply-condition",
        condition: {
          id: `${conditionId}-1`,
          participantId: "hero-1",
          conditionId,
          label: conditionId,
          components: ["condition"],
        },
      }).state;
      session = applySessionEvent(session, {
        type: "apply-condition",
        condition: {
          id: "defenseless-1",
          participantId: "hero-1",
          conditionId: "indefeso",
          label: "Indefeso",
          components: ["defesa-ativa"],
        },
      }).state;

      const result = projectCharacterDefenses({
        attributes,
        defenses,
        session,
        participantId: "hero-1",
      });

      expect(result.aparar.total).toBe(0);
      expect(result.esquiva.total).toBe(0);
    },
  );

  it("isolates Surprised defense consequences by participant", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "surprised-1",
        participantId: "villain-1",
        conditionId: "surprised",
        label: "Surprised",
        components: ["condition"],
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });

    expect(result.aparar.total).toBe(6);
    expect(result.esquiva.total).toBe(6);
    expect(result.fortitude.total).toBe(7);
    expect(result.resistencia.total).toBe(8);
    expect(result.vontade.total).toBe(5);
  });

  it("derives defenseless active defenses while Asleep", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "asleep-1",
        participantId: "hero-1",
        conditionId: "adormecido",
        label: "Adormecido",
        components: ["condition"],
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });

    expect(result.aparar.total).toBe(0);
    expect(result.esquiva.total).toBe(0);
    expect(result.fortitude.total).toBe(7);
  });

  it.each([
    "debilitated-strength",
    "debilitated-stamina",
    "debilitated-agility",
    "debilitated-dexterity",
    "debilitated-fighting",
  ] as const)("projects %s as defenseless", (conditionId) => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: `${conditionId}-1`,
        participantId: "hero-1",
        conditionId,
        label: conditionId,
        components: ["condition"],
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });

    expect(result.aparar.total).toBe(0);
    expect(result.esquiva.total).toBe(0);
    expect(result.fortitude.total).toBe(7);
    expect(result.resistencia.total).toBe(8);
    expect(result.vontade.total).toBe(5);
  });

  it.each([
    "debilitated-intellect",
    "debilitated-awareness",
    "debilitated-presence",
  ] as const)("keeps active defenses for %s", (conditionId) => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: `${conditionId}-1`,
        participantId: "hero-1",
        conditionId,
        label: conditionId,
        components: ["condition"],
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });

    expect(result.aparar.total).toBe(6);
    expect(result.esquiva.total).toBe(6);
  });

  it.each([
    "incapacitado",
    "moribundo",
    "incapacitated",
    "dying",
    "bound",
  ] as const)("derives defenseless active defenses while %s", (conditionId) => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: `${conditionId}-1`,
        participantId: "hero-1",
        conditionId,
        label: conditionId,
        components: ["condition"],
      },
    }).state;

    const result = projectCharacterDefenses({
      attributes,
      defenses,
      session,
      participantId: "hero-1",
    });

    expect(result.aparar.total).toBe(0);
    expect(result.esquiva.total).toBe(0);
    expect(result.fortitude.total).toBe(7);
  });

  it("requires session and participant id as a pair", () => {
    expect(() =>
      projectCharacterDefenses({
        attributes,
        session: createSessionState(),
      }),
    ).toThrow("session and participant id");

    expect(() =>
      projectCharacterDefenses({
        attributes,
        participantId: "hero-1",
      }),
    ).toThrow("session and participant id");
  });
});
