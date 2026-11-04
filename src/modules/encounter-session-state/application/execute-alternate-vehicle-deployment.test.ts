import { describe, expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterParticipant,
} from "@/modules/encounter-state";
import type {
  CharacterAsset,
  EquipmentVehicleProfile,
} from "@/modules/character-assets";
import {
  applySessionEvent,
  createSessionState,
} from "@/modules/session-state";
import { executeAlternateVehicleDeployment } from "./execute-alternate-vehicle-deployment";

const baseVehicleProfile: EquipmentVehicleProfile = {
  kind: "vehicle",
  size: "large",
  strength: 4,
  speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
  defense: -1,
  toughness: 7,
};

const baseVehicle: CharacterAsset = {
  id: "car",
  name: "Carro",
  kind: "equipment",
  pointCost: 10,
  profile: baseVehicleProfile,
};

const alternateVehicle: CharacterAsset = {
  id: "motorcycle",
  name: "Motocicleta",
  kind: "equipment",
  pointCost: 1,
  alternateVehicle: { baseVehicleAssetId: "car", fullPointCost: 10 },
  profile: {
    kind: "vehicle",
    size: "medium",
    strength: 1,
    speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
    defense: 2,
    toughness: 5,
  },
};

const vehicleOperator = {
  skill: {
    id: "VEICULOS",
    name: "Veículos",
    value: 5,
    attribute: "DES",
    onlyTrained: true,
  },
  attribute: {
    id: "DES",
    name: "Destreza",
    abbreviation: "DES",
    color: "#000",
    value: 3,
    type: "attribute",
  },
} as const;

function createEncounter(): ReturnType<typeof createEncounterState> {
  let state = createEncounterState("scene-1");
  const participant: EncounterParticipant = {
    id: "hero",
    userId: "user-1",
    characterId: "character-1",
    label: "Hero",
    initiative: 18,
    position: { x: 20, y: 30 },
    vehicleAssetId: baseVehicle.id,
    vehicleLabel: baseVehicle.name,
    vehicleProfile: baseVehicleProfile,
    vehicleOperator,
  };
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant,
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function createSession() {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
    equipmentAssets: [baseVehicle, alternateVehicle],
  }).state;
  session = applySessionEvent(session, {
    type: "grant-equipment-on-hand",
    participantId: "hero",
    assetId: baseVehicle.id,
  }).state;
  return session;
}

describe("executeAlternateVehicleDeployment", () => {
  it("spends once for the first retrieval, then switches to an already on-hand vehicle without cost or actions", () => {
    const encounter = createEncounter();
    const session = createSession();
    const initial = encounter.participants.hero;
    const initialActions = encounter.actionsByParticipant.hero;

    const called = executeAlternateVehicleDeployment(encounter, session, {
      type: "deploy-alternate-vehicle",
      participantId: "hero",
      assetId: alternateVehicle.id,
    });
    expect(called.spentHeroPoint).toBe(true);
    expect(called.session.participants.hero.heroPoints).toBe(0);
    expect(called.session.participants.hero.onHandAssetIds).toContain(
      alternateVehicle.id,
    );
    expect(called.encounter.participants.hero).toMatchObject({
      vehicleAssetId: alternateVehicle.id,
      vehicleLabel: alternateVehicle.name,
      vehicleProfile: alternateVehicle.profile,
      vehicleOperator: initial.vehicleOperator,
      position: initial.position,
      initiative: initial.initiative,
    });
    expect(called.encounter.actionsByParticipant.hero).toEqual(initialActions);

    const switchedBack = executeAlternateVehicleDeployment(
      called.encounter,
      called.session,
      {
        type: "deploy-alternate-vehicle",
        participantId: "hero",
        assetId: baseVehicle.id,
      },
    );
    expect(switchedBack.spentHeroPoint).toBe(false);
    expect(switchedBack.session.participants.hero.heroPoints).toBe(0);
    expect(switchedBack.encounter.participants.hero.vehicleAssetId).toBe(
      baseVehicle.id,
    );
    expect(switchedBack.encounter.actionsByParticipant.hero).toEqual(
      initialActions,
    );
  });

  it("rejects a first retrieval without a Hero Point and leaves both states unchanged", () => {
    const encounter = createEncounter();
    let session = createSession();
    session = applySessionEvent(session, {
      type: "spend-hero-point",
      participantId: "hero",
      purpose: "reroll",
    }).state;

    expect(() =>
      executeAlternateVehicleDeployment(encounter, session, {
        type: "deploy-alternate-vehicle",
        participantId: "hero",
        assetId: alternateVehicle.id,
      }),
    ).toThrow(/hero point/i);
    expect(encounter.participants.hero.vehicleAssetId).toBe(baseVehicle.id);
    expect(session.participants.hero.heroPoints).toBe(0);
    expect(session.participants.hero.onHandAssetIds).not.toContain(
      alternateVehicle.id,
    );
  });

  it("rejects a vehicle outside a valid Alternate Vehicles group", () => {
    const invalid = {
      ...alternateVehicle,
      alternateVehicle: { baseVehicleAssetId: "missing", fullPointCost: 10 },
    } satisfies CharacterAsset;
    const encounter = createEncounter();
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
      equipmentAssets: [baseVehicle, invalid],
    }).state;
    session = applySessionEvent(session, {
      type: "grant-equipment-on-hand",
      participantId: "hero",
      assetId: baseVehicle.id,
    }).state;

    expect(() =>
      executeAlternateVehicleDeployment(encounter, session, {
        type: "deploy-alternate-vehicle",
        participantId: "hero",
        assetId: invalid.id,
      }),
    ).toThrow(/alternate vehicles group/i);
    expect(session.participants.hero.heroPoints).toBe(1);
    expect(encounter.participants.hero.vehicleAssetId).toBe(baseVehicle.id);
  });
});
