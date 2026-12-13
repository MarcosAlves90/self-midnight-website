import { createCharacterDefenseTarget } from "@/modules/combat-resolution/domain/create-character-defense-target";
import { projectCharacterDefenses } from "./project-character-defenses";
import { executeProtectionCommand } from "@/modules/power-uses/domain/maintained-protection";
import { SESSION_EQUIPMENT_PRESETS } from "@/modules/character-assets/domain/session-equipment";
import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import { projectCharacterToughness } from "./project-character-toughness";

const protectionEffect: Effect = {
  id: "protecao",
  name: "Proteção",
  baseCost: 1,
  description: "Bônus de Toughness",
  category: "defesa",
  action: "nenhuma",
  range: "pessoal",
  duration: "permanente",
};

const protectionPower: Power = {
  id: "protection-1",
  name: "Armadura",
  effects: [protectionEffect],
  rank: 2,
  descriptors: [],
  modifiers: [],
  effectOptions: { protecao: { rank: 4 } },
};

const sustainedProtectionPower: Power = {
  ...protectionPower,
  id: "protection-sustained-1",
  effectOptions: { protecao: { rank: 6, duration: "sustentado" } },
};

const imperviousProtectionPower: Power = {
  ...protectionPower,
  id: "protection-impervious-1",
  modifiers: [
    {
      id: "impervious-1",
      modifierId: "impenetravel",
      modifier: {
        id: "impenetravel",
        name: "Impenetrável",
        type: "extra",
        costPerRank: 1,
        description: "Ignora efeitos de baixa graduação.",
      },
      options: { rank: 9 },
    },
  ],
};

function createSessionWithCondition(conditionId: string) {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `${conditionId}:villain-1`,
      participantId: "villain-1",
      conditionId,
      label: conditionId,
      components: ["condition"],
    },
  }).state;
}

const baseInput = {
  attributes: [{ id: "VIG", value: 3 }],
  defenses: {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 1,
    vontade: 0,
  },
};

describe("projectCharacterToughness", () => {
  it("adds permanent Protection using the effective effect rank", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      powers: [protectionPower],
    });

    expect(projection.base.total).toBe(4);
    expect(projection.protection).toBe(4);
    expect(projection.defensiveRoll).toBe(0);
    expect(projection.total).toBe(8);
  });

  it("names exactly the effects already counted in the Status projection", () => {
    const secondPower = {
      ...protectionPower,
      id: "group",
      name: "Escudo solar",
      primaryArrangementName: "Forma principal",
      effectOptions: { protecao: { rank: 2, customName: "Escudo" } },
      alternatives: [{ ...protectionPower, id: "alternate", name: "Alternativo" }],
    };
    const projection = projectCharacterToughness({
      ...baseInput,
      powers: [
        protectionPower,
        secondPower,
        sustainedProtectionPower,
        { ...protectionPower, id: "zero", effectOptions: { protecao: { rank: 0 } } },
      ],
      includePermanentProtectionSources: true,
    });
    expect(projection.permanentProtectionSources).toEqual([
      { id: "protection-1:protecao:0", effect: "Proteção", power: "Armadura", delta: 4 },
      { id: "group:protecao:0", effect: "Escudo (Proteção)", power: "Escudo solar",
        arrangement: "Forma principal", delta: 2 },
    ]);
    expect(projection.total).toBe(projection.base.total + 6);
    expect(projectCharacterToughness({ ...baseInput, powers: [protectionPower] })
      .permanentProtectionSources).toBeUndefined();
  });

  it("projects Impervious ranks from permanent Protection", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      powers: [imperviousProtectionPower],
    });

    expect(projection.impervious).toBe(9);
  });

  it("adds active Defensive Roll ranks", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
    });

    expect(projection.defensiveRoll).toBe(2);
    expect(projection.defensiveRollActive).toBe(true);
    expect(projection.total).toBe(6);
  });

  it.each([
    "vulneravel",
    "vulnerable",
    "surpreso",
    "surprised",
    "indefeso",
    "defenseless",
    "incapacitado",
    "moribundo",
    "incapacitated",
    "dying",
    "bound",
    "restrained",
  ])("suppresses Defensive Roll while %s", (conditionId) => {
    const projection = projectCharacterToughness({
      ...baseInput,
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
      session: createSessionWithCondition(conditionId),
      participantId: "villain-1",
    });

    expect(projection.defensiveRoll).toBe(0);
    expect(projection.defensiveRollActive).toBe(false);
    expect(projection.total).toBe(4);
  });

  it("projects weakened VIG into the base without mutating the input", () => {
    const input = {
      ...baseInput,
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
      session: createSessionWithCondition("vulneravel"),
      participantId: "villain-1",
    };
    const before = structuredClone(input);
    const weakenedSession = applySessionEvent(input.session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-vigor",
        participantId: "villain-1",
        traitId: "VIG",
        points: 2,
        maximum: 5,
      },
    }).state;

    const projection = projectCharacterToughness({
      ...input,
      session: weakenedSession,
    });

    expect(projection.base.total).toBe(3);
    expect(projection.total).toBe(3);
    expect(input).toEqual(before);
  });

  it("does not presume sustained Protection is active", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      powers: [sustainedProtectionPower],
    });

    expect(projection.protection).toBe(0);
    expect(projection.total).toBe(4);
  });
  it.each([
    { rank: 2, powerLevel: 10, protection: 3, impervious: 0 },
    { rank: 4, powerLevel: 10, protection: 4, impervious: 2 },
    { rank: 2, powerLevel: 3, protection: 2, impervious: 2 },
  ])(
    "selects legal armor or maintained Protection without stacking ($rank / PL $powerLevel)",
    ({ rank, powerLevel, protection, impervious }) => {
      const participantId = "hero";
      let session = applySessionEvent(createSessionState(), {
        type: "register-participant",
        participantId,
        kind: "character",
        equipmentAssets: [
          {
            id: "armor",
            name: "Cota",
            kind: "equipment",
            pointCost: 3,
            profile: SESSION_EQUIPMENT_PRESETS["chain-mail"].profile,
          },
        ],
        protectionEffects: [
          {
            powerId: sustainedProtectionPower.id,
            label: "Campo",
            rank,
            impervious: 2,
            duration: "sustentado",
            status: "inactive",
          },
        ],
      }).state;
      const participant = session.participants[participantId];
      session = {
        ...session,
        participants: {
          ...session.participants,
          [participantId]: {
            ...participant,
            sessionEquipment: { equippedArmorId: "armor" },
          },
        },
      };
      session = executeProtectionCommand(
        session,
        { started: true, round: 1, activeParticipantId: participantId },
        {
          type: "manage-protection",
          participantId,
          powerId: sustainedProtectionPower.id,
          operation: "activate",
          round: 1,
          requestId: "start",
        },
      );
      const result = projectCharacterToughness({
        ...baseInput,
        powers: [sustainedProtectionPower],
        session,
        participantId,
        powerLevel,
      });
      expect(result).toMatchObject({
        protection,
        impervious,
        total: 4 + protection,
      });
    },
  );
});


describe("custom protection and active defense equipment", () => {
  it("uses the stronger Protection pair and independently gates a live shield against PL", () => {
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "hero", kind: "character", equipmentBudgetVerified: true, equipmentAssets: [
        { id: "armor", kind: "equipment", name: "Proteção sintética", pointCost: 10,
          profile: { kind: "armor", category: "archaic", protectionRank: 5, impervious: true } },
        { id: "shield", kind: "equipment", name: "Escudo sintético", pointCost: 4,
          profile: { kind: "armor", category: "shield", activeDefenseBonus: 2 } },
      ],
    }).state;
    for (const assetId of ["armor", "shield"]) {
      session = applySessionEvent(session, { type: "adjudicate-session-equipment",
        participantId: "hero", assetId, mode: "ready" }).state;
    }
    const req = { ...baseInput, attributes: [...baseInput.attributes, { id: "LUT", value: 4 }],
      powers: [protectionPower], session, participantId: "hero" };
    expect(projectCharacterToughness({ ...req, powerLevel: 10 })).toMatchObject({
      protection: 5, impervious: 5, total: 9, defenses: { aparar: { total: 6 } },
      equipment: { shield: { applied: true, assetId: "shield" }, protection: { applied: true, assetId: "armor" } },
    });
    expect(projectCharacterToughness({ ...req, powerLevel: 7 })).toMatchObject({
      protection: 5, total: 9, defenses: { aparar: { total: 4 } },
      equipment: { shield: { applied: false, reason: "power-level" } },
    });
    const target = { character: { ...req, status: { powerLevel: 10, extraPoints: 0 } },
      session, participantId: "hero" };
    expect(createCharacterDefenseTarget({ ...target, defense: "esquiva" }).value).toBe(12);
    expect(createCharacterDefenseTarget({ ...target, defense: "esquiva", encounterVulnerable: true }).value).toBe(11);
    // Area Dodge resistance uses the ordinary projection, not the attack target.
    expect(projectCharacterDefenses(req).esquiva.total).toBe(0);
    const damaged = applySessionEvent(session, { type: "damage-equipment",
      participantId: "hero", assetId: "armor", mode: "feature-loss", source: "gm-adjudication" }).state;
    expect(projectCharacterToughness({ ...req, session: damaged, powerLevel: 10 })).toMatchObject({
      protection: 4, impervious: 0, total: 8, equipment: { shield: { applied: true } },
    });
  });
});
