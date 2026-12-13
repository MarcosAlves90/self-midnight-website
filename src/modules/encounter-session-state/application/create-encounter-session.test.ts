import { planAlternateEquipmentChange } from "@/modules/character-assets/domain/alternate-equipment";
import { getSessionEquipmentCapability } from "@/modules/character-assets/domain/session-equipment";
import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { CharacterAsset } from "@/modules/character-assets";
import type { Power } from "@/modules/powers";
import {
  createCharacterEncounterSessionRegistration,
  createInanimateObjectEncounterSessionRegistration,
  createEncounterSession,
} from "./create-encounter-session";

function character(
  overrides: Partial<
    Pick<CharacterDocument, "attributes" | "constructProfile" | "assets">
  > = {},
): Pick<CharacterDocument, "attributes" | "constructProfile" | "assets"> {
  return {
    attributes: [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "",
        value: 1,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "",
        value: 2,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "",
        value: 3,
        type: "attribute",
      },
      {
        id: "DES",
        name: "Destreza",
        abbreviation: "DES",
        color: "",
        value: 4,
        type: "attribute",
      },
      {
        id: "LUT",
        name: "Luta",
        abbreviation: "LUT",
        color: "",
        value: 5,
        type: "attribute",
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "",
        value: 6,
        type: "attribute",
      },
      {
        id: "PRO",
        name: "Prontidão",
        abbreviation: "PRO",
        color: "",
        value: 7,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "",
        value: 8,
        type: "attribute",
      },
    ],
    ...overrides,
  };
}

describe("createEncounterSession", () => {
  it("snapshots common Equipment assets into the character registration", () => {
    const equipment: CharacterAsset = {
      id: "field-kit",
      name: "Kit de campo",
      kind: "equipment",
      pointCost: 2,
    };
    const device: CharacterAsset = {
      id: "energy-device",
      name: "Dispositivo de energia",
      kind: "device",
      pointCost: 4,
      linkedPowerIds: ["power-1"],
    };
    const registration = createCharacterEncounterSessionRegistration(
      "hero",
      character({ assets: [equipment, device] }),
    );

    expect(registration.equipmentAssets).toEqual([equipment]);
    expect(
      createEncounterSession([{ participantId: "hero", registration }])
        .participants.hero.equipmentAssets,
    ).toEqual([equipment]);
  });

  it("snapshots Prone Fighting only from a positive sheet selection", () => {
    const trained = createCharacterEncounterSessionRegistration("trained", {
      ...character(),
      advantages: [{ id: "adv", advantageId: "lutar_caido", ranks: 1 }],
    });
    const zero = createCharacterEncounterSessionRegistration("zero", {
      ...character(),
      advantages: [{ id: "adv", advantageId: "lutar_caido", ranks: 0 }],
    });
    const session = createEncounterSession([
      { participantId: "trained", registration: trained },
      { participantId: "zero", registration: zero },
      { participantId: "legacy" },
    ]);

    expect(session.participants.trained.proneFighting).toBe(true);
    expect(session.participants.zero.proneFighting).toBeUndefined();
    expect(session.participants.legacy.proneFighting).toBeUndefined();
  });

  it("registers persisted base ability ranks for a character-backed participant", () => {
    const registration = createCharacterEncounterSessionRegistration(
      "hero",
      character(),
    );
    const session = createEncounterSession([
      { participantId: "hero", registration },
      { participantId: "legacy" },
    ]);

    expect(session.participants.hero.baseAbilityRanks).toEqual({
      FOR: 1,
      VIG: 2,
      AGI: 3,
      DES: 4,
      LUT: 5,
      INT: 6,
      PRO: 7,
      PRE: 8,
    });
    expect(session.participants.legacy.baseAbilityRanks).toBeUndefined();
  });

  it("fails when the character snapshot is not exactly eight abilities", () => {
    expect(() =>
      createCharacterEncounterSessionRegistration("hero", {
        attributes: character().attributes.slice(0, 7),
      }),
    ).toThrow(/exactly eight abilities/i);
  });

  it("creates an accountless inanimate object registration with an intact state", () => {
    const registration = createInanimateObjectEncounterSessionRegistration(
      "object-wall",
      {
        material: "stone",
        baseToughness: 5,
        thicknessRankAdjustment: 3,
      },
    );
    expect(registration).toEqual({
      type: "register-participant",
      participantId: "object-wall",
      kind: "object",
      objectProfile: {
        material: "stone",
        baseToughness: 5,
        thicknessRankAdjustment: 3,
      },
    });
    expect(
      createEncounterSession([{ participantId: "object-wall", registration }])
        .participants["object-wall"],
    ).toMatchObject({
      kind: "object",
      objectProfile: registration.objectProfile,
      objectDamageState: { structuralState: "intact" },
    });
  });

  it("rejects a registration bound to a different participant", () => {
    const registration = createCharacterEncounterSessionRegistration(
      "other",
      character(),
    );
    expect(() =>
      createEncounterSession([{ participantId: "hero", registration }]),
    ).toThrow(/does not match/i);
  });

  it("snapshots the selected base Regeneration profile in the session", () => {
    const regeneration: Power = {
      id: "power-regeneration",
      name: "Regeneração",
      effects: [
        {
          id: "regeneracao",
          name: "Regeneração",
          baseCost: 1,
          description: "Recuperação automática",
          category: "defesa",
          action: "nenhuma",
          range: "pessoal",
          duration: "permanente",
        },
      ],
      rank: 5,
      descriptors: [],
      modifiers: [],
    };
    const registration = createCharacterEncounterSessionRegistration("hero", {
      attributes: character().attributes,
      powers: [regeneration],
    });

    expect(registration.regeneration).toEqual({
      powerId: "power-regeneration",
      effectId: "regeneracao",
      rank: 5,
    });
    expect(
      createEncounterSession([{ participantId: "hero", registration }])
        .participants.hero.regeneration,
    ).toEqual({
      powerId: "power-regeneration",
      effectId: "regeneracao",
      rank: 5,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
  });

  it("snapshots Persistent when the character power targets Regeneration", () => {
    const regeneration: Power = {
      id: "power-persistent-regeneration",
      name: "Regeneração Persistente",
      effects: [
        {
          id: "regeneracao",
          name: "Regeneração",
          baseCost: 1,
          description: "Recuperação automática",
          category: "defesa",
          action: "nenhuma",
          range: "pessoal",
          duration: "permanente",
        },
      ],
      rank: 5,
      descriptors: [],
      modifiers: [
        {
          id: "persistent-1",
          modifierId: "persistente",
          modifier: {
            id: "persistente",
            name: "Persistente",
            type: "extra",
            costPerRank: 1,
            isFlat: true,
            appliesTo: ["cura", "regeneracao"],
            description: "Permite recuperar dano Incurável.",
          },
          appliesTo: ["regeneracao"],
        },
      ],
    };
    const registration = createCharacterEncounterSessionRegistration("hero", {
      attributes: character().attributes,
      powers: [regeneration],
    });

    expect(registration.regeneration).toEqual({
      powerId: "power-persistent-regeneration",
      effectId: "regeneracao",
      rank: 5,
      persistent: true,
    });
    expect(
      createEncounterSession([{ participantId: "hero", registration }])
        .participants.hero.regeneration,
    ).toEqual({
      powerId: "power-persistent-regeneration",
      effectId: "regeneracao",
      rank: 5,
      persistent: true,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
  });

  it("snapshots a trimmed Source and starts its access unavailable", () => {
    const regeneration: Power = {
      id: "power-sourced-regeneration",
      name: "Regeneração por Sangue",
      effects: [
        {
          id: "regeneracao",
          name: "Regeneração",
          baseCost: 1,
          description: "Recuperação automática",
          category: "defesa",
          action: "nenhuma",
          range: "pessoal",
          duration: "permanente",
        },
      ],
      rank: 5,
      descriptors: [],
      modifiers: [
        {
          id: "source-1",
          modifierId: "fonte",
          modifier: {
            id: "fonte",
            name: "Fonte",
            type: "falha",
            costPerRank: -1,
            appliesTo: ["regeneracao"],
            description: "Fonte específica",
          },
          options: { source: "  sangue  " },
          appliesTo: ["regeneracao"],
        },
      ],
    };
    const registration = createCharacterEncounterSessionRegistration("hero", {
      attributes: character().attributes,
      powers: [regeneration],
    });

    expect(registration.regeneration).toEqual({
      powerId: "power-sourced-regeneration",
      effectId: "regeneracao",
      rank: 5,
      source: "sangue",
    });
    expect(
      createEncounterSession([{ participantId: "hero", registration }])
        .participants.hero.regeneration,
    ).toEqual({
      powerId: "power-sourced-regeneration",
      effectId: "regeneracao",
      rank: 5,
      source: "sangue",
      sourceAvailable: false,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
  });
});

it("checks admission against gross equipment prices independently of campaign display projections", () => {
  const vehicle: CharacterAsset = {
    id: "vehicle", name: "Veículo de treino", kind: "equipment", pointCost: 8,
    profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0, speed: [] },
    campaignVehicleCostShare: {
      campaignId: "training", vehicleAssetId: "vehicle", groupAssetIds: ["vehicle"],
      canonicalEquipmentCost: 8, contributionPoints: 3,
    },
  };
  const snapshot = (ranks: number) => createCharacterEncounterSessionRegistration("hero", {
    ...character({ assets: [vehicle] }),
    advantages: [{ id: "equipment", advantageId: "equipamento", ranks }],
  });
  const smaller = snapshot(1);
  expect(smaller.equipmentBudgetVerified).toBeUndefined();
  expect(smaller.equipmentAssets).toEqual([vehicle]);
  expect(snapshot(2).equipmentBudgetVerified).toBe(true);
});


it("rejects an ordinary group that is incomplete once all sheet item types are checked", () => {
  const shield: CharacterAsset = { id: "shield", name: "Escudo", kind: "equipment", pointCost: 8,
    profile: { kind: "armor", category: "shield", activeDefenseBonus: 4 } };
  const damage: CharacterAsset = { id: "mode", name: "Modo", kind: "equipment", pointCost: 6,
    profile: { kind: "weapon", category: "ranged", criticalRange: 20, effect: { effectId: "dano", rank: 3 } } };
  const plan = planAlternateEquipmentChange([shield, damage], {
    groupId: "kit", label: "Kit", memberIds: [shield.id, damage.id],
  });
  if (plan.status !== "ready") throw Error("fixture group should be available");
  const rawMember = plan.assets[0].alternateEquipment;
  const malformedMember: CharacterAsset = {
    id: "context", name: "Dispositivo de contexto", kind: "device", pointCost: 4,
    linkedPowerIds: ["sheet-power"], alternateEquipment: rawMember,
  };
  const advantages = [{ id: "equipment", advantageId: "equipamento", ranks: 2 }];
  const build = (assets: readonly CharacterAsset[]) => createCharacterEncounterSessionRegistration("hero", {
    ...character({ assets: [...assets] }), advantages,
  });
  const valid = build(plan.assets);
  expect(valid.verifiedAlternateEquipmentGroupIds).toEqual(["kit"]);
  expect(valid.equipmentBudgetVerified).toBe(true);
  const mixed = build([...plan.assets, malformedMember]);
  expect(mixed.verifiedAlternateEquipmentGroupIds).toBeUndefined();
  expect(mixed.equipmentBudgetVerified).toBeUndefined();
  const session = createEncounterSession([{ participantId: "hero", registration: mixed }]);
  expect(session.participants.hero.equipmentAssets).toEqual(plan.assets);
  expect(getSessionEquipmentCapability(session, "hero", plan.assets[0])).toEqual({
    status: "assisted", reason: "invalid-alternate-group",
  });
});
