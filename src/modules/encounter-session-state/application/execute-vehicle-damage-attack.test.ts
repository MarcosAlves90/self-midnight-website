import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type {
  CharacterAsset,
  EquipmentVehicleProfile,
} from "@/modules/character-assets";
import type { Power } from "@/modules/powers";
import { executeVehicleDamageAttack } from "./execute-vehicle-damage-attack";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 0],
  ["PRO", 1],
  ["PRE", 0],
].map(([id, value]) => ({
  id: String(id),
  name: String(id),
  abbreviation: String(id),
  color: "",
  value: Number(value),
  type: "attribute" as const,
}));

const vehicleProfile: EquipmentVehicleProfile = {
  kind: "vehicle",
  size: "large",
  strength: 4,
  speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
  defense: -1,
  toughness: 7,
  features: ["alarme"],
};

const vehicle: CharacterAsset = {
  id: "vehicle-1",
  name: "Carro de fuga",
  kind: "equipment",
  pointCost: 10,
  profile: vehicleProfile,
};

function power(): Power {
  return {
    id: "blast",
    name: "Rajada",
    rank: 5,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
  };
}

function character(id: string): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [power()],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    assets: [vehicle],
    customDescriptors: [],
  };
}

function encounter() {
  let state = createEncounterState("encounter");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "actor",
      label: "Atacante",
      initiative: 20,
      characterId: "char-actor",
    },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "target",
      label: "Motorista",
      initiative: 10,
      characterId: "char-target",
      vehicleAssetId: vehicle.id,
      vehicleLabel: vehicle.name,
      vehicleProfile,
    },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const participantId of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId,
      kind: "character",
      equipmentAssets: participantId === "target" ? [vehicle] : [],
    }).state;
  }
  return state;
}

function request(damageMode: "feature-loss" | "circumstance-penalty") {
  return {
    actorId: "actor",
    targetId: "target",
    vehicleAssetId: vehicle.id,
    powerId: "blast",
    effectId: "dano",
    damageMode,
    actorCharacter: character("actor"),
  };
}

describe("vehicle Damage encounter integration", () => {
  it("uses vehicle Defense and Toughness and records equipment damage without damaging the owner", () => {
    const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1);
    const result = executeVehicleDamageAttack(
      encounter(),
      session(),
      request("feature-loss"),
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "hit",
      defenseClass: 9,
      vehicle: {
        toughness: 7,
        damageMode: "feature-loss",
        condition: "damaged",
      },
    });
    expect(result.session.participants.target?.damage).toBe(0);
    expect(result.session.participants.target?.conditions).toEqual([]);
    expect(result.session.equipmentLifecycle?.target?.entries).toEqual([
      expect.objectContaining({
        assetId: vehicle.id,
        condition: "damaged",
        damage: { lostFeatureCount: 1, circumstancePenalty: 0 },
      }),
    ]);
    expect(result.encounter.initiativeOrder).toEqual(["actor", "target"]);
  });

  it("keeps lifecycle intact when the vehicle resists", () => {
    const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(20);
    const result = executeVehicleDamageAttack(
      encounter(),
      session(),
      request("circumstance-penalty"),
      roll,
    );

    expect(result.summary.resistance?.outcome).toBe("resisted");
    expect(result.session.equipmentLifecycle).toBeUndefined();
  });

  it("rejects a target asset that is not the deployed vehicle", () => {
    expect(() =>
      executeVehicleDamageAttack(encounter(), session(), {
        ...request("feature-loss"),
        vehicleAssetId: "other",
      }),
    ).toThrow(/vehicle|veículo|asset/i);
  });
});
