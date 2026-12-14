import { LocalEncounterFixtureRepository as LocalEncounterRepository } from "@/test/fixtures/local-encounter-fixture-repository";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { CharacterAsset } from "@/modules/character-assets";
import type { EncounterEvent } from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import {
  createEncounterDocument,
  duplicateEncounterDocument,
  getResolvedEncounterParticipantId,
  resolveEncounterParticipantDrafts,
} from "./encounter-repo";
import {
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";
import { LocalCampaignRepository } from "./local-campaign-repo";
import { LocalCharacterRepository } from "./local-character-repo";

const participants = [
  { userId: "user-1", label: "Um", initiative: 10 },
  { userId: "user-2", label: "Dois", initiative: 5 },
];

function character(
  userId: string,
  id: string,
  profileImage?: string,
  assets?: CharacterAsset[],
  constructProfile?: CharacterDocument["constructProfile"],
): CharacterDocument {
  return {
    id,
    userId,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    version: 1,
    identity: {
      name: id,
      heroName: id,
      alternateIdentity: "",
      gender: "",
      age: "",
      height: "",
      weight: "",
      eyes: "",
      hair: "",
      groupAffiliation: "",
      baseOfOperations: "",
      powerOrigin: "",
      motivation: "",
      placeOfBirth: "",
      occupation: "",
      favoriteColor: "#000000",
      ...(profileImage === undefined ? {} : { profileImage }),
      history: "",
      complications: [],
    },
    attributes: [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "#000",
        value: 0,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "#000",
        value: 0,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "#000",
        value: id === "character-a" ? 3 : 2,
        type: "attribute",
      },
      {
        id: "DES",
        name: "Destreza",
        abbreviation: "DES",
        color: "#000",
        value: 0,
        type: "attribute",
      },
      {
        id: "LUT",
        name: "Luta",
        abbreviation: "LUT",
        color: "#000",
        value: 0,
        type: "attribute",
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "#000",
        value: 0,
        type: "attribute",
      },
      {
        id: "PRO",
        name: "Presença",
        abbreviation: "PRO",
        color: "#000",
        value: 2,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "#000",
        value: 0,
        type: "attribute",
      },
    ],
    skills: [],
    powers: [],
    advantages: [],
    ...(assets === undefined ? {} : { assets }),
    ...(constructProfile === undefined ? {} : { constructProfile }),
    defenses: {
      aparar: 0,
      esquiva: 5,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
  };
}

function damagePower(): Power {
  return {
    id: "object-blast",
    name: "Rajada contra objeto",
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
        range: "perto",
        duration: "instantaneo",
      },
    ],
  };
}

describe("LocalEncounterRepository", () => {
  afterEach(() => {
    resetLocalEncounterRepositoryForTests();
    vi.unstubAllGlobals();
  });

  it("keeps two different character sheets from the same account distinct", async () => {
    const resolved = await resolveEncounterParticipantDrafts(
      [
        { userId: "user-1", characterId: "character-a" },
        { userId: "user-1", characterId: "character-b" },
      ],
      async (userId, characterId) => character(userId, characterId),
      () => 10,
    );

    const document = createEncounterDocument(
      { title: "Duas fichas", participants: resolved },
      "encounter-characters",
      "admin-1",
    );
    const ids = resolved.map(getResolvedEncounterParticipantId);

    expect(new Set(ids).size).toBe(2);
    expect(document.participantUserIds).toEqual(["user-1"]);
    expect(document.state.initiativeOrder).toEqual(ids);
    expect(
      document.session && Object.keys(document.session.participants),
    ).toEqual(ids);
    expect(document.state.participants[ids[0]].userId).toBe("user-1");
    expect(document.state.participants[ids[1]].userId).toBe("user-1");
  });

  it("defers every character initiative check when a participant can seize initiative", async () => {
    const roller = vi.fn(() => 12);
    const resolved = await resolveEncounterParticipantDrafts(
      [
        { userId: "user-1", characterId: "seizer" },
        { userId: "user-2", characterId: "other" },
      ],
      async (userId, characterId) => ({
        ...character(userId, characterId),
        advantages:
          characterId === "seizer"
            ? [
                {
                  id: "advantage-seize",
                  advantageId: "tomar_iniciativa",
                  ranks: 1,
                },
              ]
            : [],
      }),
      roller,
    );

    expect(roller).not.toHaveBeenCalled();
    expect(resolved[0]).toMatchObject({
      canSeizeInitiative: true,
      initiative: 0,
      initiativeProfile: { agility: 2, dodge: 7, awareness: 2 },
    });
    expect(resolved[1]).toMatchObject({
      initiative: 0,
      initiativeProfile: { agility: 2, dodge: 7, awareness: 2 },
    });

    const document = createEncounterDocument(
      { title: "Preparação", participants: resolved },
      "encounter-seize-initiative",
      "admin-1",
    );
    expect(document.state.started).toBe(false);
    const participantId = getResolvedEncounterParticipantId(resolved[0]);
    expect(document.state.participants[participantId]).toMatchObject({
      canSeizeInitiative: true,
      initiative: 0,
    });
    expect(document.session?.participants[participantId].heroPoints).toBe(1);
  });

  it("persists a character's base Regeneration snapshot when creating an encounter", async () => {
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
    const resolved = await resolveEncounterParticipantDrafts(
      [{ userId: "user-1", characterId: "character-regeneration" }],
      async (userId, characterId) => ({
        ...character(userId, characterId),
        powers: [regeneration],
      }),
      () => 10,
    );

    const document = createEncounterDocument(
      { title: "Regeneração", participants: resolved },
      "encounter-regeneration",
      "admin-1",
    );
    const participantId = getResolvedEncounterParticipantId(resolved[0]);

    expect(document.session?.participants[participantId].regeneration).toEqual({
      powerId: "power-regeneration",
      effectId: "regeneracao",
      rank: 5,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
  });

  it("snapshots common Equipment and applies its lifecycle through the local repository", async () => {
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
    const userId = "user-equipment";
    const characterId = "character-equipment";
    await new LocalCharacterRepository(userId).saveCharacter(
      character(userId, characterId, undefined, [equipment, device]),
      characterId,
    );

    const admin = new LocalEncounterRepository("admin-equipment", true);
    const participant = new LocalEncounterRepository(userId, false);
    const created = await admin.createEncounter({
      title: "Ciclo do equipamento",
      participants: [{ userId, characterId }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });

    expect(
      created.session?.participants[participantId].equipmentAssets,
    ).toEqual([equipment]);
    const damaged = await admin.applyEvent(created.id, {
      type: "damage-equipment",
      participantId,
      assetId: equipment.id,
      mode: "circumstance-penalty",
      source: "gm-adjudication",
    });
    expect(
      damaged.session?.equipmentLifecycle?.[participantId].entries,
    ).toEqual([
      {
        participantId,
        assetId: equipment.id,
        condition: "damaged",
        damage: { lostFeatureCount: 0, circumstancePenalty: 1 },
      },
    ]);
    await expect(
      participant.applyEvent(created.id, {
        type: "repair-equipment",
        participantId,
        assetId: equipment.id,
        check: { skillId: "TECNOLOGIA", outcome: "success" },
        source: "technology-check",
      }),
    ).rejects.toThrow(/adjudicar|configurar|permitido/i);
    const repaired = await admin.applyEvent(created.id, {
      type: "repair-equipment",
      participantId,
      assetId: equipment.id,
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    });
    expect(
      repaired.session?.equipmentLifecycle?.[participantId],
    ).toBeUndefined();
  });

  it("persists Construct session metadata and keeps repair on the administrator boundary", async () => {
    const userId = "construct-user";
    const characterId = "construct-character";
    const constructProfile: NonNullable<CharacterDocument["constructProfile"]> =
      {
        kind: "construct",
        absentAbilities: "intellect-presence",
        noStamina: true,
        fortitudeImmunity: true,
      };
    await new LocalCharacterRepository(userId).saveCharacter(
      character(userId, characterId, undefined, undefined, constructProfile),
      characterId,
    );

    const admin = new LocalEncounterRepository("admin-construct", true);
    const participant = new LocalEncounterRepository(userId, false);
    const outsider = new LocalEncounterRepository("outsider", false);
    const created = await admin.createEncounter({
      title: "Ciclo do Construct",
      participants: [{ userId, characterId }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });
    const repairEvent = {
      type: "repair-construct" as const,
      expectedVersion: created.version,
      participantId,
      check: { skillId: "TECNOLOGIA" as const, outcome: "success" as const },
      source: "technology-check" as const,
    };

    expect(created.session?.participants[participantId]).toMatchObject({
      kind: "character",
      noStamina: true,
    });
    expect(
      (await admin.listNaturalDamageRecoveryOptions(created.id)).targets,
    ).toEqual([]);
    await expect(
      participant.applyEvent(created.id, repairEvent),
    ).rejects.toThrow(/administrador|adjudicar/i);
    await expect(outsider.applyEvent(created.id, repairEvent)).rejects.toThrow(
      /administrador|adjudicar/i,
    );
    await expect(admin.applyEvent(created.id, repairEvent)).rejects.toThrow(
      /reparo/i,
    );
  });

  it("persists an accountless inanimate object and applies its lifecycle end to end", async () => {
    const objectProfile = {
      material: "stone" as const,
      baseToughness: 5,
      thicknessRankAdjustment: 3,
    };
    const admin = new LocalEncounterRepository("admin-object", true);
    const participant = new LocalEncounterRepository("user-object", false);
    const created = await admin.createEncounter({
      title: "Objeto no encontro",
      participants: [
        {
          kind: "object",
          participantId: "object-wall",
          label: "Parede de pedra",
          initiative: 0,
          objectProfile,
        },
        { userId: "user-object", label: "Observador", initiative: 5 },
      ],
    });

    expect(created.participantUserIds).toEqual(["user-object"]);
    expect(created.state.participants["object-wall"]).toMatchObject({
      id: "object-wall",
      kind: "object",
      label: "Parede de pedra",
    });
    expect(created.state.participants["object-wall"].userId).toBeUndefined();
    expect(created.session?.participants["object-wall"]).toMatchObject({
      kind: "object",
      objectProfile,
      objectDamageState: { structuralState: "intact" },
    });

    const damageEvent = {
      type: "adjudicate-object-damage" as const,
      participantId: "object-wall",
      intent: "bend-break-destroy" as const,
      failureDegrees: 2,
      source: "toughness-check" as const,
    };
    const broken = await admin.applyEvent(created.id, damageEvent);
    expect(
      broken.session?.participants["object-wall"].objectDamageState,
    ).toEqual({ structuralState: "broken" });
    await expect(
      participant.applyEvent(created.id, damageEvent),
    ).rejects.toThrow(/administrador|adjudicar/i);

    const repaired = await admin.applyEvent(created.id, {
      type: "repair-object",
      participantId: "object-wall",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    });
    expect(
      repaired.session?.participants["object-wall"].objectDamageState,
    ).toEqual({ structuralState: "intact" });
  });

  it("authorizes, spends and records Demoralize through the local repository", async () => {
    const admin = new LocalEncounterRepository("demoralize-gm", true);
    const player = new LocalEncounterRepository("demoralize-actor", false);
    const users = ["demoralize-actor", "demoralize-target"];
    for (const userId of users) {
      await new LocalCharacterRepository(userId).saveCharacter(
        character(userId, `sheet-${userId}`),
        `sheet-${userId}`,
      );
    }
    let current = await admin.createEncounter({
      title: "Demoralize local",
      participants: users.map((userId) => ({
        userId,
        characterId: `sheet-${userId}`,
      })),
    });
    const [actorId, targetId] = users.map((userId) =>
      getResolvedEncounterParticipantId({
        userId,
        characterId: `sheet-${userId}`,
      }),
    );
    if (current.state.activeParticipantId !== actorId) {
      current = await admin.applyEvent(current.id, { type: "advance-turn" });
    }
    const input = {
      expectedVersion: current.version,
      actorId,
      targetId,
      method: "intimidation",
      leverage: 0,
      interaction: "understands",
    } as const;
    await expect(player.executeDemoralize(current.id, input)).rejects.toThrow(
      /administrador/,
    );
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.85)
      .mockReturnValueOnce(0);
    const result = await admin.executeDemoralize(current.id, input);
    random.mockRestore();
    expect(result.session?.demoralizeHistory).toMatchObject([
      { outcome: "disabled", actorId, targetId },
    ]);
    expect(
      result.session?.participants[targetId].conditions.map(
        ({ conditionId }) => conditionId,
      ),
    ).toContain("disabled");
    expect(result.state.actionsByParticipant[actorId].standard).toBe(0);
    await expect(admin.executeDemoralize(current.id, input)).rejects.toThrow(
      /mudou/,
    );
    const advanced = await admin.applyEvent(current.id, {
      type: "advance-turn",
    });
    expect(advanced.session?.demoralizeHistory).toEqual(
      result.session?.demoralizeHistory,
    );
    const nextRound = await admin.applyEvent(current.id, {
      type: "advance-turn",
    });
    expect(nextRound.state.round).toBe(result.state.round + 1);
    expect(
      nextRound.session?.participants[targetId].conditions.map(
        ({ conditionId }) => conditionId,
      ),
    ).toContain("disabled");
    await admin.applyEvent(current.id, { type: "advance-turn" });
    const delayed = await admin.applyEvent(current.id, {
      type: "delay-turn",
      participantId: targetId,
    });
    expect(delayed.state.round).toBe(result.state.round + 2);
    expect(
      delayed.session?.participants[targetId].conditions.map(
        ({ conditionId }) => conditionId,
      ),
    ).not.toContain("disabled");
    expect(delayed.session?.demoralizeHistory).toEqual(
      result.session?.demoralizeHistory,
    );
  });

  it("keeps worn attachment and bearer across creation, reload and duplication", () => {
    const holderId = getResolvedEncounterParticipantId({
      userId: "holder-user",
      characterId: "holder-character",
    });
    const object = {
      kind: "object" as const,
      participantId: "object-helmet",
      label: "Capacete",
      initiative: 0,
      heldByParticipantId: holderId,
      objectAttachment: "worn" as const,
      objectProfile: {
        material: "steel" as const,
        baseToughness: 9,
        thicknessRankAdjustment: 0,
      },
    };
    const holder = {
      userId: "holder-user",
      characterId: "holder-character",
      label: "Portador",
      initiative: 10,
    };
    const doc = createEncounterDocument(
      { title: "Armadura", participants: [holder, object] },
      "encounter-worn",
      "admin-1",
    );
    const reloaded = JSON.parse(JSON.stringify(doc)) as typeof doc;
    for (const record of [
      reloaded,
      duplicateEncounterDocument(reloaded, "worn-copy", { title: "Copy" }),
    ]) {
      expect(record.state.participants[object.participantId]).toMatchObject({
        objectAttachment: "worn",
        heldByParticipantId: holderId,
      });
    }
    const unbound = { ...object, heldByParticipantId: undefined };
    expect(() =>
      createEncounterDocument(
        { title: "Armadura", participants: [holder, unbound] },
        "encounter-unbound",
        "admin-1",
      ),
    ).toThrow(/attachment requires a bearer/i);
  });

  it("persists an object holder relation and rejects unknown or object holders", () => {
    const holderId = getResolvedEncounterParticipantId({
      userId: "holder-user",
      characterId: "holder-character",
    });
    const object = {
      kind: "object" as const,
      participantId: "object-sword",
      label: "Espada",
      initiative: 0,
      heldByParticipantId: holderId,
      objectProfile: {
        material: "steel" as const,
        baseToughness: 9,
        thicknessRankAdjustment: 0,
      },
    };
    const created = createEncounterDocument(
      {
        title: "Objeto segurado",
        participants: [
          {
            userId: "holder-user",
            characterId: "holder-character",
            label: "Portador",
            initiative: 10,
          },
          object,
        ],
      },
      "encounter-held-object",
      "admin-1",
    );

    expect(created.state.participants[object.participantId]).toMatchObject({
      kind: "object",
      heldByParticipantId: holderId,
    });
    expect(
      duplicateEncounterDocument(created, "encounter-held-object-copy", {
        title: "Cópia",
      }).state.participants[object.participantId].heldByParticipantId,
    ).toBe(holderId);

    expect(() =>
      createEncounterDocument(
        {
          title: "Portador ausente",
          participants: [
            {
              ...object,
              heldByParticipantId: "missing-holder",
            },
          ],
        },
        "encounter-missing-holder",
        "admin-1",
      ),
    ).toThrow(/portador|encontro/i);
    expect(() =>
      createEncounterDocument(
        {
          title: "Objeto portador",
          participants: [
            {
              ...object,
              heldByParticipantId: "object-holder",
            },
            {
              kind: "object",
              participantId: "object-holder",
              label: "Outro objeto",
              initiative: 5,
              objectProfile: object.objectProfile,
            },
          ],
        },
        "encounter-object-holder",
        "admin-1",
      ),
    ).toThrow(/portador|personagem/i);
  });

  it.each([undefined, "worn"] as const)(
    "lists and executes local Smash for attachment %s",
    async (attachment) => {
      const actorUserId = "object-attacker-user";
      const actorCharacterId = "object-attacker-character";
      const holderUserId = "object-holder-user";
      const holderCharacterId = "object-holder-character";
      await new LocalCharacterRepository(actorUserId).saveCharacter(
        {
          ...character(actorUserId, actorCharacterId),
          powers: [damagePower()],
        },
        actorCharacterId,
      );
      await new LocalCharacterRepository(holderUserId).saveCharacter(
        {
          ...character(holderUserId, holderCharacterId),
          powers: [damagePower()],
        },
        holderCharacterId,
      );

      const admin = new LocalEncounterRepository("object-attack-admin", true);
      const actorRepository = new LocalEncounterRepository(actorUserId, false);
      const holderId = getResolvedEncounterParticipantId({
        userId: holderUserId,
        characterId: holderCharacterId,
      });
      let created = await admin.createEncounter({
        title: "Smash local",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          { userId: holderUserId, characterId: holderCharacterId },
          {
            kind: "object",
            participantId: "object-shield",
            label: "Escudo",
            initiative: 0,
            heldByParticipantId: holderId,
            ...(attachment === undefined
              ? {}
              : { objectAttachment: attachment }),
            objectProfile: {
              material: "steel",
              baseToughness: 9,
              thicknessRankAdjustment: 0,
            },
          },
        ],
      });
      const actorId = getResolvedEncounterParticipantId({
        userId: actorUserId,
        characterId: actorCharacterId,
      });
      for (
        let attempts = 0;
        created.state.activeParticipantId !== actorId && attempts < 4;
        attempts += 1
      ) {
        created = await admin.applyEvent(created.id, { type: "advance-turn" });
      }
      expect(created.state.activeParticipantId).toBe(actorId);

      const options = await actorRepository.listDamageAttackOptions(created.id);
      expect(options.targets).toEqual(
        expect.arrayContaining([
          { participantId: holderId, label: holderCharacterId },
        ]),
      );
      expect(options.objectTargets).toEqual([
        {
          participantId: "object-shield",
          label: "Escudo",
          objectAttackModes: ["smash"],
          heldByParticipantId: holderId,
          ...(attachment === undefined ? {} : { objectAttachment: attachment }),
          holderLabel: holderCharacterId,
        },
      ]);

      const execution = await actorRepository.executeDamageAttack(created.id, {
        powerId: "object-blast",
        effectId: "dano",
        targetId: "object-shield",
        mode: "object",
        objectAttackMode: "smash",
        intent: "damage",
      });
      expect(execution.summary).toMatchObject({
        targetId: "object-shield",
        object: {
          attackMode: "smash",
          holderParticipantId: holderId,
          attackPenalty: attachment === "worn" ? 0 : -5,
        },
      });
      expect(
        execution.encounter.state.actionsByParticipant[actorId].standard,
      ).toBe(0);
    },
  );

  it("lists and damages the same vehicle asset after remote movement", async () => {
    const actorUserId = "vehicle-attacker-user";
    const actorCharacterId = "vehicle-attacker-character";
    const targetUserId = "vehicle-target-user";
    const targetCharacterId = "vehicle-target-character";
    const vehicle: CharacterAsset = {
      id: "vehicle-runtime-1",
      name: "Carro de combate",
      kind: "equipment",
      pointCost: 10,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
        defense: 0,
        toughness: 5,
        features: ["Remote Control"],
      },
    };
    const actorBase = character(actorUserId, actorCharacterId);
    await new LocalCharacterRepository(actorUserId).saveCharacter(
      {
        ...actorBase,
        // A +20 attack and rank 20 effect require PL 20.
        status: { ...actorBase.status, powerLevel: 20 },
        attributes: actorBase.attributes.map((attribute) =>
          attribute.id === "LUT" ? { ...attribute, value: 20 } : attribute,
        ),
        powers: [{ ...damagePower(), rank: 20 }],
      },
      actorCharacterId,
    );
    await new LocalCharacterRepository(targetUserId).saveCharacter(
      {
        ...character(targetUserId, targetCharacterId, undefined, [vehicle]),
      },
      targetCharacterId,
    );

    const admin = new LocalEncounterRepository("vehicle-attack-admin", true);
    const actorRepository = new LocalEncounterRepository(actorUserId, false);
    let created = await admin.createEncounter({
      title: "Dano no veículo",
      participants: [
        { userId: actorUserId, characterId: actorCharacterId },
        {
          userId: targetUserId,
          characterId: targetCharacterId,
          vehicleAssetId: vehicle.id,
        },
      ],
    });
    const actorId = getResolvedEncounterParticipantId({
      userId: actorUserId,
      characterId: actorCharacterId,
    });
    const targetId = getResolvedEncounterParticipantId({
      userId: targetUserId,
      characterId: targetCharacterId,
    });
    created = await admin.applyEvent(created.id, {
      type: "set-vehicle-position",
      participantId: targetId,
      position: { x: 0, y: 0 },
    });
    for (
      let attempts = 0;
      created.state.activeParticipantId !== targetId && attempts < 4;
      attempts += 1
    ) {
      created = await admin.applyEvent(created.id, { type: "advance-turn" });
    }
    expect(created.state.activeParticipantId).toBe(targetId);

    created = await admin.applyEvent(created.id, {
      type: "move-vehicle",
      participantId: targetId,
      mode: "ground",
      controlMode: "remote",
      position: { x: 30, y: 0 },
    });
    expect(created.state.participants[targetId]).toMatchObject({
      vehicleAssetId: vehicle.id,
      vehicleControlMode: "remote",
      vehiclePosition: { x: 30, y: 0 },
    });

    for (
      let attempts = 0;
      created.state.activeParticipantId !== actorId && attempts < 4;
      attempts += 1
    ) {
      created = await admin.applyEvent(created.id, { type: "advance-turn" });
    }
    expect(created.state.activeParticipantId).toBe(actorId);

    const options = await actorRepository.listDamageAttackOptions(created.id);
    expect(options.vehicleTargets).toEqual([
      expect.objectContaining({
        participantId: targetId,
        vehicleAssetId: vehicle.id,
        defenseClass: 10,
        toughness: 5,
        condition: "intact",
        damage: { circumstancePenalty: 0, lostFeatureCount: 0 },
      }),
    ]);

    // This scenario tests vehicle persistence, not random hit/miss outcomes.
    // Pin only the attack phase; encounter initiative has already completed.
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    const execution = await actorRepository
      .executeDamageAttack(created.id, {
        powerId: "object-blast",
        effectId: "dano",
        targetId,
        vehicleAssetId: vehicle.id,
        mode: "vehicle",
        damageMode: "circumstance-penalty",
      })
      .finally(() => random.mockRestore());
    expect("vehicle" in execution.summary).toBe(true);
    if (!("vehicle" in execution.summary)) return;
    expect(execution.summary).toMatchObject({
      targetId,
      outcome: "hit",
      defenseClass: 10,
      resistance: { outcome: "failed", difficultyClass: 35 },
      vehicle: {
        assetId: vehicle.id,
        damageMode: "circumstance-penalty",
        condition: "damaged",
        damage: { circumstancePenalty: 1, lostFeatureCount: 0 },
      },
    });
    expect(execution.encounter.state.initiativeOrder).toHaveLength(2);
    expect(
      execution.encounter.state.actionsByParticipant[actorId].standard,
    ).toBe(0);
    expect(
      execution.encounter.session?.participants[targetId]?.conditions,
    ).toEqual([]);
    expect(execution.encounter.session?.participants[targetId]?.damage).toBe(0);
  });

  it("persists a character's Persistent Regeneration snapshot when creating an encounter", async () => {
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
    const resolved = await resolveEncounterParticipantDrafts(
      [{ userId: "user-1", characterId: "character-persistent-regeneration" }],
      async (userId, characterId) => ({
        ...character(userId, characterId),
        powers: [regeneration],
      }),
      () => 10,
    );

    const document = createEncounterDocument(
      { title: "Regeneração persistente", participants: resolved },
      "encounter-persistent-regeneration",
      "admin-1",
    );
    const participantId = getResolvedEncounterParticipantId(resolved[0]);

    expect(document.session?.participants[participantId].regeneration).toEqual({
      powerId: "power-persistent-regeneration",
      effectId: "regeneracao",
      rank: 5,
      persistent: true,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
  });

  it("lets only the encounter administrator persist Source access", async () => {
    const userId = "source-user";
    const characterId = "character-source-regeneration";
    const regeneration: Power = {
      id: "power-source-regeneration",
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
          options: { source: " sangue " },
          appliesTo: ["regeneracao"],
        },
      ],
    };
    await new LocalCharacterRepository(userId).saveCharacter(
      { ...character(userId, characterId), powers: [regeneration] },
      characterId,
    );

    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository(userId, false);
    const created = await admin.createEncounter({
      title: "Fonte da regeneração",
      participants: [{ userId, characterId }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });
    const openSource = {
      type: "set-regeneration-source",
      participantId,
      available: true,
    } as unknown as EncounterEvent;

    const opened = await admin.applyEvent(created.id, openSource);
    expect(
      opened.session?.participants[participantId].regeneration,
    ).toMatchObject({
      source: "sangue",
      sourceAvailable: true,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
    await expect(
      participant.applyEvent(created.id, openSource),
    ).rejects.toThrow(/administrador/i);

    const closed = await admin.applyEvent(created.id, {
      type: "set-regeneration-source",
      participantId,
      available: false,
    } as unknown as EncounterEvent);
    expect(
      closed.session?.participants[participantId].regeneration,
    ).toMatchObject({ sourceAvailable: false });
  });

  it("snapshots a character profile image into the encounter token projection", async () => {
    const resolved = await resolveEncounterParticipantDrafts(
      [{ userId: "user-1", characterId: "character-a" }],
      async (userId, characterId) =>
        character(
          userId,
          characterId,
          "https://res.cloudinary.com/example/hero",
        ),
      () => 10,
    );

    const document = createEncounterDocument(
      { title: "Token visual", participants: resolved },
      "encounter-profile-image",
      "admin-1",
    );
    const participantId = getResolvedEncounterParticipantId(resolved[0]);

    expect(document.state.participants[participantId].profileImage).toBe(
      "https://res.cloudinary.com/example/hero",
    );
  });

  it("deploys a selected vehicle as an owned encounter snapshot", async () => {
    const vehicle: CharacterAsset = {
      id: "vehicle-1",
      name: "Carro de fuga",
      kind: "equipment",
      pointCost: 10,
      profile: {
        kind: "vehicle",
        size: "large",
        strength: 4,
        speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
        defense: -1,
        toughness: 7,
        features: ["alarme"],
      },
    };
    const resolved = await resolveEncounterParticipantDrafts(
      [
        {
          userId: "user-1",
          characterId: "character-a",
          vehicleAssetId: vehicle.id,
        },
      ],
      async (userId, characterId) =>
        character(userId, characterId, undefined, [vehicle]),
      () => 10,
    );

    expect(resolved[0]).toMatchObject({
      vehicleAssetId: "vehicle-1",
      vehicleLabel: "Carro de fuga",
      vehicleProfile: vehicle.profile,
    });
    expect(resolved[0].vehicleProfile).not.toBe(vehicle.profile);

    const document = createEncounterDocument(
      { title: "Carro em cena", participants: resolved },
      "encounter-vehicle",
      "admin-1",
    );
    const participantId = getResolvedEncounterParticipantId(resolved[0]);
    const deployed = document.state.participants[participantId];

    expect(deployed).toMatchObject({
      vehicleAssetId: "vehicle-1",
      vehicleLabel: "Carro de fuga",
      vehicleProfile: vehicle.profile,
    });
    expect(deployed.vehicleProfile).not.toBe(vehicle.profile);
    expect(document.state.initiativeOrder).toEqual([participantId]);
    expect(document.session?.participants[participantId].heroPoints).toBe(1);
    expect(
      document.session?.participants[participantId].onHandAssetIds,
    ).toEqual([vehicle.id]);
  });

  it("freezes a campaign vehicle owner and custody separately from its encounter operator", async () => {
    const vehicle: CharacterAsset = {
      id: "shared-vehicle-1",
      name: "Van da equipe",
      kind: "equipment",
      pointCost: 12,
      profile: {
        kind: "vehicle",
        size: "large",
        strength: 4,
        speed: [{ mode: "ground", effectId: "team-van-speed", rank: 6 }],
        defense: -1,
        toughness: 7,
      },
    };
    const operatorBase = character("pilot-user", "pilot-character");
    const operator: CharacterDocument = {
      ...operatorBase,
      attributes: operatorBase.attributes.map((attribute) =>
        attribute.id === "DES" ? { ...attribute, value: 4 } : attribute,
      ),
      skills: [
        {
          id: "VEICULOS",
          name: "Veículos",
          attribute: "DES",
          value: 6,
          onlyTrained: true,
        },
      ],
    };
    const owner = character("owner-user", "owner-character", undefined, [
      vehicle,
    ]);
    const resolved = await resolveEncounterParticipantDrafts(
      [
        {
          userId: operator.userId,
          characterId: operator.id,
          vehicleAssetId: vehicle.id,
          vehicleCampaignId: "campaign-1",
        },
      ],
      async () => operator,
      () => 10,
      async (campaignId, assetId, participant) => {
        expect(campaignId).toBe("campaign-1");
        expect(assetId).toBe(vehicle.id);
        expect(participant).toEqual({
          userId: operator.userId,
          characterId: operator.id,
        });
        return {
          ownerCharacter: owner,
          context: {
            campaignId: "campaign-1",
            campaignName: "Midnight",
            owner: {
              userId: owner.userId,
              characterId: owner.id,
              label: "Proprietário da van",
            },
            custody: { kind: "campaign-storage" },
          },
        };
      },
    );

    expect(resolved[0]).toMatchObject({
      vehicleAssetId: vehicle.id,
      vehicleLabel: "Van da equipe",
      vehicleCampaignContext: {
        campaignId: "campaign-1",
        campaignName: "Midnight",
        owner: { userId: "owner-user", characterId: "owner-character" },
        custody: { kind: "campaign-storage" },
      },
      vehicleOperator: {
        skill: { id: "VEICULOS", value: 6 },
        attribute: { id: "DES", value: 4 },
      },
    });

    const document = createEncounterDocument(
      { title: "Van operada por outra pessoa", participants: resolved },
      "campaign-vehicle-encounter",
      "encounter-admin",
    );
    const participantId = getResolvedEncounterParticipantId(resolved[0]);
    expect(
      document.state.participants[participantId].vehicleCampaignContext,
    ).toEqual(resolved[0].vehicleCampaignContext);
    expect(document.state.initiativeOrder).toEqual([participantId]);
  });

  it("offers personal and campaign vehicles together and revalidates the current custodian", async () => {
    const storage = new Map<string, string>();
    const localStorageMock = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    };
    vi.stubGlobal("localStorage", localStorageMock);
    vi.stubGlobal("window", {
      localStorage: localStorageMock,
      location: { origin: "https://midnight.test" },
      addEventListener: () => undefined,
    });
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const ownerUserId = `vehicle-owner-${suffix}`;
    const operatorUserId = `vehicle-operator-${suffix}`;
    const alternateOperatorUserId = `vehicle-alternate-operator-${suffix}`;
    const ownerCharacterId = `owner-${suffix}`;
    const operatorCharacterId = `operator-${suffix}`;
    const alternateOperatorCharacterId = `alternate-operator-${suffix}`;
    const sharedVehicle: CharacterAsset = {
      id: `campaign-vehicle-${suffix}`,
      name: "Van compartilhada",
      kind: "equipment",
      pointCost: 12,
      profile: {
        kind: "vehicle",
        size: "large",
        strength: 4,
        speed: [{ mode: "ground", effectId: `van-speed-${suffix}`, rank: 6 }],
        defense: -1,
        toughness: 7,
      },
    };
    const personalVehicle: CharacterAsset = {
      id: `personal-vehicle-${suffix}`,
      name: "Motocicleta pessoal",
      kind: "equipment",
      pointCost: 8,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 1,
        speed: [{ mode: "ground", effectId: `bike-speed-${suffix}`, rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    };
    const owner = character(ownerUserId, ownerCharacterId, undefined, [
      sharedVehicle,
    ]);
    const operatorBase = character(
      operatorUserId,
      operatorCharacterId,
      undefined,
      [personalVehicle],
    );
    const operator: CharacterDocument = {
      ...operatorBase,
      attributes: operatorBase.attributes.map((attribute) =>
        attribute.id === "DES" ? { ...attribute, value: 4 } : attribute,
      ),
      skills: [
        {
          id: "VEICULOS",
          name: "Veículos",
          attribute: "DES",
          value: 6,
          onlyTrained: true,
        },
      ],
    };
    const otherOperator = character(
      alternateOperatorUserId,
      alternateOperatorCharacterId,
    );
    await new LocalCharacterRepository(ownerUserId).saveCharacter(
      owner,
      ownerCharacterId,
    );
    await new LocalCharacterRepository(operatorUserId).saveCharacter(
      operator,
      operatorCharacterId,
    );
    await new LocalCharacterRepository(alternateOperatorUserId).saveCharacter(
      otherOperator,
      alternateOperatorCharacterId,
    );

    const campaigns = new LocalCampaignRepository(ownerUserId);
    let detail = await campaigns.createCampaign(`Equipe ${suffix}`);
    const campaignId = detail.campaign.id;
    const ownerLink = await campaigns.runCampaignCommand(campaignId, {
      type: "link-character",
      characterId: ownerCharacterId,
      expectedVersion: detail.campaign.version,
    });
    detail = ownerLink.detail!;
    const inviteMember = async (memberUserId: string, characterId: string) => {
      const invitation = await campaigns.runCampaignCommand(campaignId, {
        type: "create-invitation",
        expectedVersion: detail.campaign.version,
      });
      if (!invitation.invitationUrl)
        throw new Error("O convite da campanha não foi criado.");
      const token = new URL(invitation.invitationUrl).searchParams.get(
        "invite",
      );
      if (!token) throw new Error("O convite da campanha não contém um token.");
      const memberCampaigns = new LocalCampaignRepository(memberUserId);
      await memberCampaigns.runCampaignCommand(campaignId, {
        type: "accept-invitation",
        token,
      });
      const current = await campaigns.getCampaign(campaignId);
      const result = await memberCampaigns.runCampaignCommand(campaignId, {
        type: "link-character",
        characterId,
        expectedVersion: current.campaign.version,
      });
      detail = result.detail!;
    };
    await inviteMember(operatorUserId, operatorCharacterId);
    await inviteMember(alternateOperatorUserId, alternateOperatorCharacterId);

    detail = await campaigns.runVehicleCommand(campaignId, {
      type: "register",
      characterId: ownerCharacterId,
      assetId: sharedVehicle.id,
    });
    const registered = detail.vehicles.find(
      (vehicle) => vehicle.record.assetId === sharedVehicle.id,
    );
    expect(registered).toBeDefined();
    detail = await campaigns.runVehicleCommand(campaignId, {
      type: "lend",
      assetId: sharedVehicle.id,
      custodianUserId: operatorUserId,
      custodianCharacterId: operatorCharacterId,
      expectedVersion: registered!.record.version,
    });

    const admin = new LocalEncounterRepository(ownerUserId, true);
    const availableCharacters =
      await admin.listAvailableCharacters(operatorUserId);
    const operatorOptions = availableCharacters.find(
      (candidate) => candidate.id === operatorCharacterId,
    )!.vehicles;
    expect(
      operatorOptions.some(
        (vehicle) => vehicle.id === personalVehicle.id && !vehicle.campaignId,
      ),
    ).toBe(true);
    expect(
      operatorOptions.some(
        (vehicle) =>
          vehicle.id === sharedVehicle.id && vehicle.campaignId === campaignId,
      ),
    ).toBe(true);

    const encounter = await admin.createEncounter({
      title: "Veículo alternável",
      participants: [
        { userId: ownerUserId, characterId: ownerCharacterId },
        {
          userId: operatorUserId,
          characterId: operatorCharacterId,
          vehicleAssetId: sharedVehicle.id,
          vehicleCampaignId: campaignId,
        },
      ],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId: operatorUserId,
      characterId: operatorCharacterId,
    });
    const ownerParticipantId = getResolvedEncounterParticipantId({
      userId: ownerUserId,
      characterId: ownerCharacterId,
    });
    expect(encounter.participantUserIds).toEqual([ownerUserId, operatorUserId]);
    expect(encounter.state.initiativeOrder).toContain(participantId);
    expect(encounter.state.participants[participantId]).toMatchObject({
      vehicleAssetId: sharedVehicle.id,
      vehicleProfile: sharedVehicle.profile,
      vehicleOperator: {
        skill: { id: "VEICULOS", value: 6 },
        attribute: { id: "DES", value: 4 },
      },
      vehicleCampaignContext: {
        campaignId,
        owner: { userId: ownerUserId, characterId: ownerCharacterId },
        custody: {
          kind: "member",
          userId: operatorUserId,
          characterId: operatorCharacterId,
        },
      },
    });

    let activeEncounter = encounter;
    for (
      let attempts = 0;
      activeEncounter.state.activeParticipantId !== participantId &&
      attempts < 4;
      attempts += 1
    ) {
      activeEncounter = await admin.applyEvent(activeEncounter.id, {
        type: "advance-turn",
      });
    }
    expect(activeEncounter.state.activeParticipantId).toBe(participantId);

    await admin.applyEvent(encounter.id, {
      type: "set-position",
      participantId,
      position: { x: 0, y: 0 },
    });
    const maneuvered = await admin.applyEvent(encounter.id, {
      type: "vehicle-maneuver",
      participantId,
      mode: "ground",
      maneuverId: "sudden-reverse-or-dodge",
      position: { x: 900, y: 0 },
      d20: 1,
    });
    expect(maneuvered.state.actionsByParticipant[participantId].move).toBe(0);
    expect(maneuvered.state.actionsByParticipant[ownerParticipantId].move).toBe(
      1,
    );
    expect(
      maneuvered.state.participants[participantId].vehicleCampaignContext,
    ).toMatchObject({
      campaignId,
      owner: { characterId: ownerCharacterId },
      custody: { characterId: operatorCharacterId },
    });

    const returned = await campaigns.runVehicleCommand(campaignId, {
      type: "return",
      assetId: sharedVehicle.id,
      expectedVersion: detail.vehicles[0].record.version,
    });
    const relent = await campaigns.runVehicleCommand(campaignId, {
      type: "lend",
      assetId: sharedVehicle.id,
      custodianUserId: alternateOperatorUserId,
      custodianCharacterId: alternateOperatorCharacterId,
      expectedVersion: returned.vehicles[0].record.version,
    });
    expect(relent.vehicles[0].record.custody).toMatchObject({
      kind: "member",
      characterId: alternateOperatorCharacterId,
    });
    await expect(
      admin.createEncounter({
        title: "Custódia alterada",
        participants: [
          {
            userId: operatorUserId,
            characterId: operatorCharacterId,
            vehicleAssetId: sharedVehicle.id,
            vehicleCampaignId: campaignId,
          },
        ],
      }),
    ).rejects.toThrow("emprestado a outro personagem");
  });

  it("freezes a trained vehicle operator before a vehicle is selected for the scene", async () => {
    const userId = "vehicle-operator-user";
    const characterId = "vehicle-operator-character";
    const base = character(userId, characterId);
    const pilot: CharacterDocument = {
      ...base,
      attributes: base.attributes.map((attribute) =>
        attribute.id === "DES" ? { ...attribute, value: 3 } : attribute,
      ),
      skills: [
        {
          id: "VEICULOS",
          name: "Veículos",
          attribute: "DES",
          value: 5,
          onlyTrained: true,
        },
      ],
    };
    const resolved = await resolveEncounterParticipantDrafts(
      [{ userId, characterId }],
      async () => pilot,
      () => 10,
    );
    const participantId = getResolvedEncounterParticipantId(resolved[0]);
    const document = createEncounterDocument(
      { title: "Piloto sem veículo inicial", participants: resolved },
      "encounter-vehicle-operator",
      "admin-1",
    );

    expect(resolved[0].vehicleAssetId).toBeUndefined();
    expect(resolved[0].vehicleOperator).toMatchObject({
      skill: { id: "VEICULOS", value: 5 },
      attribute: { id: "DES", value: 3 },
    });
    expect(document.state.participants[participantId].vehicleOperator).toEqual(
      resolved[0].vehicleOperator,
    );
  });

  it("persists alternate vehicle deployment with Hero Point and on-hand state", async () => {
    const baseVehicle: CharacterAsset = {
      id: "vehicle-base",
      name: "Sedã de apoio",
      kind: "equipment",
      pointCost: 10,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed-base", rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    };
    const alternateVehicle: CharacterAsset = {
      id: "vehicle-alternate",
      name: "Motocicleta",
      kind: "equipment",
      pointCost: 1,
      alternateVehicle: {
        baseVehicleAssetId: baseVehicle.id,
        fullPointCost: baseVehicle.pointCost,
      },
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed-alternate", rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    };
    const userId = "alternate-vehicle-user";
    const characterId = "alternate-vehicle-character";
    await new LocalCharacterRepository(userId).saveCharacter(
      character(userId, characterId, undefined, [
        baseVehicle,
        alternateVehicle,
      ]),
      characterId,
    );

    const admin = new LocalEncounterRepository("alternate-vehicle-admin", true);
    const owner = new LocalEncounterRepository(userId, false);
    const created = await admin.createEncounter({
      title: "Veículo alternativo em cena",
      participants: [{ userId, characterId, vehicleAssetId: baseVehicle.id }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });
    const positioned = await admin.applyEvent(created.id, {
      type: "set-position",
      participantId,
      position: { x: 15, y: -5 },
    });
    const initialActions = positioned.state.actionsByParticipant[participantId];
    expect(
      positioned.session?.participants[participantId].onHandAssetIds,
    ).toEqual([baseVehicle.id]);

    const deployed = await owner.applyEvent(positioned.id, {
      type: "deploy-alternate-vehicle",
      participantId,
      assetId: alternateVehicle.id,
    });
    expect(deployed.state.participants[participantId].vehicleAssetId).toBe(
      alternateVehicle.id,
    );
    expect(deployed.session?.participants[participantId].heroPoints).toBe(0);
    expect(
      deployed.session?.participants[participantId].onHandAssetIds,
    ).toEqual([baseVehicle.id, alternateVehicle.id]);
    expect(deployed.state.participants[participantId].position).toEqual({
      x: 15,
      y: -5,
    });
    expect(deployed.state.actionsByParticipant[participantId]).toEqual(
      initialActions,
    );
    expect(deployed.state.initiativeOrder).toEqual(
      positioned.state.initiativeOrder,
    );

    const switchedBack = await owner.applyEvent(deployed.id, {
      type: "deploy-alternate-vehicle",
      participantId,
      assetId: baseVehicle.id,
    });
    expect(switchedBack.state.participants[participantId].vehicleAssetId).toBe(
      baseVehicle.id,
    );
    expect(switchedBack.session?.participants[participantId].heroPoints).toBe(
      0,
    );
  });

  it("rejects a vehicle attachment that is absent or not an Equipment vehicle", async () => {
    await expect(
      resolveEncounterParticipantDrafts(
        [
          {
            userId: "user-1",
            characterId: "character-a",
            vehicleAssetId: "missing-vehicle",
          },
        ],
        async (userId, characterId) => character(userId, characterId),
        () => 10,
      ),
    ).rejects.toThrow(/veículo.*pertence|veículo.*encontrado/i);

    const equipmentWithoutVehicle: CharacterAsset = {
      id: "field-kit",
      name: "Kit de campo",
      kind: "equipment",
      pointCost: 2,
    };
    await expect(
      resolveEncounterParticipantDrafts(
        [
          {
            userId: "user-1",
            characterId: "character-a",
            vehicleAssetId: equipmentWithoutVehicle.id,
          },
        ],
        async (userId, characterId) =>
          character(userId, characterId, undefined, [equipmentWithoutVehicle]),
        () => 10,
      ),
    ).rejects.toThrow(/veículo/i);
  });

  it("lists valid vehicles through the local encounter repository", async () => {
    const vehicle: CharacterAsset = {
      id: "vehicle-local",
      name: "Van de apoio",
      kind: "equipment",
      pointCost: 8,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed", rank: 4 }],
        defense: 0,
        toughness: 5,
      },
    };
    const userId = "user-vehicle-options";
    const characterId = "character-vehicle-options";
    await new LocalCharacterRepository(userId).saveCharacter(
      character(userId, characterId, undefined, [vehicle]),
      characterId,
    );

    const admin = new LocalEncounterRepository("admin-vehicle-options", true);
    const options = await admin.listAvailableCharacters(userId);

    expect(options).toEqual([
      {
        id: characterId,
        userId,
        label: characterId,
        vehicles: [
          {
            id: vehicle.id,
            label: vehicle.name,
            profile: vehicle.profile,
          },
        ],
      },
    ]);

    const created = await admin.createEncounter({
      title: "Van em cena",
      participants: [{ userId, characterId, vehicleAssetId: vehicle.id }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });
    expect(created.state.participants[participantId]).toMatchObject({
      vehicleAssetId: vehicle.id,
      vehicleLabel: vehicle.name,
      vehicleProfile: vehicle.profile,
    });
  });

  it("duplicates a map snapshot with an independent identity and lifecycle", () => {
    const source = createEncounterDocument(
      { title: "Cena original", participants },
      "encounter-source",
      "admin-1",
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const createdAt = new Date("2026-01-02T00:00:00.000Z");

    const duplicate = duplicateEncounterDocument(
      source,
      "encounter-copy",
      { title: " Cena reutilizada " },
      createdAt,
    );

    expect(duplicate).toMatchObject({
      id: "encounter-copy",
      adminId: "admin-1",
      title: "Cena reutilizada",
      status: "active",
      version: 1,
      createdAt,
      updatedAt: createdAt,
    });
    expect(duplicate.state.id).toBe("encounter-copy");
    expect(duplicate.state).toEqual({ ...source.state, id: "encounter-copy" });
    expect(duplicate.state).not.toBe(source.state);
    expect(duplicate.state.participants).not.toBe(source.state.participants);
    expect(duplicate.session).not.toBe(source.session);
    expect(source.id).toBe("encounter-source");
    expect(source.title).toBe("Cena original");
  });

  it("rejects the same character twice but does not reject a second character", async () => {
    await expect(
      resolveEncounterParticipantDrafts(
        [
          { userId: "user-1", characterId: "character-a" },
          { userId: "user-1", characterId: "character-a" },
        ],
        async (userId, characterId) => character(userId, characterId),
        () => 10,
      ),
    ).rejects.toThrow("únicos");
  });

  it("permite criação apenas ao administrador e publica um estado iniciado", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);

    await expect(
      participant.createEncounter({ title: "Cena 1", participants }),
    ).rejects.toThrow("administrador");

    const created = await admin.createEncounter({
      title: "Cena 1",
      participants,
    });

    expect(created.status).toBe("active");
    expect(created.state.started).toBe(true);
    expect(created.state.activeParticipantId).toBe("user-1");
    expect(created.participantUserIds).toEqual(["user-1", "user-2"]);
  });

  it("clona mesas canônicas para administradores e mantém o snapshot", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const otherAdmin = new LocalEncounterRepository("admin-2", true);
    const created = await admin.createEncounter({
      title: "Cena 1",
      tabletop: true,
      participants,
    });
    const positioned = await admin.applyEvent(created.id, {
      type: "set-position",
      participantId: "user-1",
      position: { x: 30, y: -15 },
    });

    const duplicate = await admin.duplicateEncounter(created.id, {
      title: "Cena 1 — cópia",
    });

    expect(duplicate.id).not.toBe(created.id);
    expect(duplicate.tabletop).toBe(true);
    expect(duplicate.title).toBe("Cena 1 — cópia");
    expect(duplicate.state.id).toBe(duplicate.id);
    expect(duplicate.state).toEqual({
      ...positioned.state,
      id: duplicate.id,
    });

    await expect(
      participant.duplicateEncounter(created.id, { title: "Não permitido" }),
    ).rejects.toThrow("administrador");
    const sharedGmCopy = await otherAdmin.duplicateEncounter(created.id, { title: "Cópia pelo mestre" });
    expect(sharedGmCopy.tabletop).toBe(true);
    expect(sharedGmCopy.state).toEqual({ ...positioned.state, id: sharedGmCopy.id });
  });

  it("entrega somente encontros do administrador ou dos usuários convidados", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    await admin.createEncounter({ title: "Cena 1", participants });

    const participantUpdates: string[][] = [];
    const outsiderUpdates: string[][] = [];
    const participant = new LocalEncounterRepository("user-2", false);
    const outsider = new LocalEncounterRepository("outsider", false);
    const stopParticipant = participant.onAvailableEncounters((items) =>
      participantUpdates.push(items.map((item) => item.title)),
    );
    const stopOutsider = outsider.onAvailableEncounters((items) =>
      outsiderUpdates.push(items.map((item) => item.title)),
    );

    await Promise.resolve();
    stopParticipant();
    stopOutsider();

    expect(participantUpdates.at(-1)).toEqual(["Cena 1"]);
    expect(outsiderUpdates.at(-1)).toEqual([]);
  });

  it("aplica eventos somente no escopo do administrador ou do próprio turno", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const outsider = new LocalEncounterRepository("outsider", false);
    const created = await admin.createEncounter({
      title: "Cena 1",
      participants,
    });
    const spend: EncounterEvent = {
      type: "spend-action",
      participantId: "user-1",
      actionType: "standard",
    };

    const updated = await participant.applyEvent(created.id, spend);
    expect(updated.state.actionsByParticipant["user-1"].standard).toBe(0);
    await expect(outsider.applyEvent(created.id, spend)).rejects.toThrow(
      "participante",
    );
  });

  it("persists administrator positions without changing turn state", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const created = await admin.createEncounter({
      title: "Cena 1",
      participants,
    });

    const updated = await admin.applyEvent(created.id, {
      type: "set-position",
      participantId: "user-1",
      position: { x: 30, y: -15 },
    });

    expect(updated.version).toBe(created.version + 1);
    expect(updated.state.participants["user-1"].position).toEqual({
      x: 30,
      y: -15,
    });
    expect(updated.state.activeParticipantId).toBe(
      created.state.activeParticipantId,
    );
    expect(updated.state.actionsByParticipant).toEqual(
      created.state.actionsByParticipant,
    );

    await expect(
      participant.applyEvent(created.id, {
        type: "set-position",
        participantId: "user-1",
        position: { x: 0, y: 0 },
      }),
    ).rejects.toThrow("configurar");

    const cleared = await admin.applyEvent(created.id, {
      type: "set-position",
      participantId: "user-1",
      position: null,
    });
    expect(cleared.state.participants["user-1"]).not.toHaveProperty("position");
  });

  it("persists attached vehicle movement through the participant repository", async () => {
    const userId = "vehicle-move-user";
    const characterId = "vehicle-move-character";
    const vehicle: CharacterAsset = {
      id: "vehicle-move-asset",
      name: "Carro de fuga",
      kind: "equipment",
      pointCost: 10,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed", rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    };
    await new LocalCharacterRepository(userId).saveCharacter(
      character(userId, characterId, undefined, [vehicle]),
      characterId,
    );

    const admin = new LocalEncounterRepository("vehicle-move-admin", true);
    const participant = new LocalEncounterRepository(userId, false);
    const created = await admin.createEncounter({
      title: "Movimento de veículo",
      participants: [{ userId, characterId, vehicleAssetId: vehicle.id }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });
    await admin.applyEvent(created.id, {
      type: "set-position",
      participantId,
      position: { x: 0, y: 0 },
    });

    const moved = await participant.applyEvent(created.id, {
      type: "move-vehicle",
      participantId,
      mode: "ground",
      position: { x: 900, y: 0 },
    });

    expect(moved.state.participants[participantId].position).toEqual({
      x: 900,
      y: 0,
    });
    expect(moved.state.actionsByParticipant[participantId].move).toBe(0);
    expect(moved.state.initiativeOrder).toEqual([participantId]);
  });

  it("resolves an attached vehicle maneuver from the frozen operator snapshot", async () => {
    const userId = "vehicle-maneuver-user";
    const characterId = "vehicle-maneuver-character";
    const vehicle: CharacterAsset = {
      id: "vehicle-maneuver-asset",
      name: "Carro de fuga",
      kind: "equipment",
      pointCost: 10,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed", rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    };
    const base = character(userId, characterId, undefined, [vehicle]);
    await new LocalCharacterRepository(userId).saveCharacter(
      {
        ...base,
        attributes: base.attributes.map((attribute) =>
          attribute.id === "DES" ? { ...attribute, value: 4 } : attribute,
        ),
        skills: [
          {
            id: "VEICULOS",
            name: "Veículos",
            attribute: "DES",
            value: 8,
            others: 2,
            onlyTrained: true,
            action: "movimento",
          },
        ],
      },
      characterId,
    );

    const admin = new LocalEncounterRepository("vehicle-maneuver-admin", true);
    const participant = new LocalEncounterRepository(userId, false);
    const created = await admin.createEncounter({
      title: "Manobra de veículo",
      participants: [{ userId, characterId, vehicleAssetId: vehicle.id }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });
    await admin.applyEvent(created.id, {
      type: "set-position",
      participantId,
      position: { x: 0, y: 0 },
    });

    const maneuvered = await participant.applyEvent(created.id, {
      type: "vehicle-maneuver",
      participantId,
      mode: "ground",
      maneuverId: "sudden-reverse-or-dodge",
      position: { x: 900, y: 0 },
      d20: 1,
    });

    expect(maneuvered.state.participants[participantId].position).toEqual({
      x: 900,
      y: 0,
    });
    expect(maneuvered.state.actionsByParticipant[participantId].move).toBe(0);
    expect(maneuvered.state.lastVehicleManeuver).toMatchObject({
      participantId,
      maneuverId: "sudden-reverse-or-dodge",
      outcome: "success",
      moved: true,
      check: { request: { d20: 1 }, total: 15 },
    });
    expect(maneuvered.state.initiativeOrder).toEqual([participantId]);
  });

  it("persists the canonical participant size and keeps it administrator-only", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const created = await admin.createEncounter({
      title: "Cena 1",
      participants,
    });

    const updated = await admin.applyEvent(created.id, {
      type: "set-size-rank",
      participantId: "user-1",
      sizeRank: 0,
    });

    expect(updated.state.participants["user-1"].sizeRank).toBe(0);
    expect(updated.state.activeParticipantId).toBe(
      created.state.activeParticipantId,
    );
    await expect(
      participant.applyEvent(created.id, {
        type: "set-size-rank",
        participantId: "user-1",
        sizeRank: 0,
      }),
    ).rejects.toThrow("configurar");
  });

  it("lists character recovery targets and records an idempotent receipt", async () => {
    const characterOwnerId = "natural-recovery-user";
    const characterId = "natural-recovery-character";
    await new LocalCharacterRepository(characterOwnerId).saveCharacter(
      character(characterOwnerId, characterId),
      characterId,
    );
    const admin = new LocalEncounterRepository("admin-1", true);
    const created = await admin.createEncounter({
      title: "Recuperação natural",
      participants: [{ userId: characterOwnerId, characterId }],
    });
    const participantId = getResolvedEncounterParticipantId({
      userId: characterOwnerId,
      characterId,
    });

    const options = await admin.listNaturalDamageRecoveryOptions(created.id);
    expect(options.targets).toHaveLength(1);
    expect(options.targets[0]).toMatchObject({
      participantId,
      step: { kind: "none" },
    });

    const first = await admin.executeNaturalDamageRecovery(created.id, {
      targetId: participantId,
      idempotencyKey: "natural-recovery-retry",
    });
    const retry = await admin.executeNaturalDamageRecovery(created.id, {
      targetId: participantId,
      idempotencyKey: "natural-recovery-retry",
    });

    expect(first.summary).toEqual(retry.summary);
    expect(first.encounter.version).toBe(created.version + 1);
    expect(retry.encounter.version).toBe(first.encounter.version);
    expect(retry.encounter.naturalDamageRecoveryLedger).toEqual(
      first.encounter.naturalDamageRecoveryLedger,
    );

    const prototypeKey = await admin.executeNaturalDamageRecovery(created.id, {
      targetId: participantId,
      idempotencyKey: "__proto__",
    });
    const prototypeRetry = await admin.executeNaturalDamageRecovery(
      created.id,
      {
        targetId: participantId,
        idempotencyKey: "__proto__",
      },
    );

    expect(prototypeKey.summary).toEqual(prototypeRetry.summary);
    expect(prototypeKey.encounter.version).toBe(first.encounter.version + 1);
    expect(prototypeRetry.encounter.version).toBe(
      prototypeKey.encounter.version,
    );
  });
});

describe("campaign NPC encounter participation", () => {
  it("keeps the linked NPC role, controller and independent encounter state", async () => {
    const authorizeNpc = vi.fn(async () => undefined);
    const resolve = async (userId: string, characterId: string) =>
      character(userId, characterId);
    const prepared = await resolveEncounterParticipantDrafts(
      [
        { userId: "gm", characterId: "npc-sheet", npcCampaignId: "campaign" },
        { userId: "player", characterId: "character-a" },
      ],
      resolve,
      () => 10,
      undefined,
      authorizeNpc,
    );
    expect(authorizeNpc).toHaveBeenCalledTimes(1);
    expect(authorizeNpc).toHaveBeenCalledWith("campaign", "gm", "npc-sheet");
    const created = createEncounterDocument(
      { title: "Encounter", participants: prepared },
      "encounter",
      "gm",
    );
    const [npcId, heroId] = prepared.map(getResolvedEncounterParticipantId);
    expect(created.state.participants[npcId]).toMatchObject({
      userId: "gm",
      npcCampaignId: "campaign",
      characterId: "npc-sheet",
    });
    expect(created.state.participants[heroId].npcCampaignId).toBeUndefined();
    expect(created.session?.participants[npcId].heroPoints).toBe(0);
    expect(created.session?.participants[heroId].heroPoints).toBe(1);
    const copied = duplicateEncounterDocument(created, "copy", {
      title: "Copy",
    });
    expect(copied.state.participants[npcId].npcCampaignId).toBe("campaign");
  });

  it("does not accept client NPC claims without authorization or duplicate a sheet as a PC and NPC", async () => {
    const resolve = async (userId: string, characterId: string) =>
      character(userId, characterId);
    const npc = {
      userId: "gm",
      characterId: "npc-sheet",
      npcCampaignId: "campaign",
    };
    await expect(
      resolveEncounterParticipantDrafts([npc], resolve),
    ).rejects.toThrow(/autorização/);
    await expect(
      resolveEncounterParticipantDrafts(
        [npc, { userId: npc.userId, characterId: npc.characterId }],
        resolve,
        () => 10,
        undefined,
        async () => undefined,
      ),
    ).rejects.toThrow(/únicos/);
  });
});

it("selects a linked NPC through the local repository without another account", async () => {
  const stored = new Map<string, string>();
  const localStorageMock = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  };
  vi.stubGlobal("localStorage", localStorageMock);
  vi.stubGlobal("window", {
    localStorage: localStorageMock,
    addEventListener: () => undefined,
  });
  try {
    const gmId = "story33-gm";
    const npcId = "story33-npc";
    const playerId = "story33-player";
    const gmSheets = new LocalCharacterRepository(gmId);
    await gmSheets.saveCharacter(character(gmId, npcId), npcId);
    const campaigns = new LocalCampaignRepository(gmId);
    const campaign = (await campaigns.createCampaign("Story 33")).campaign;
    const gm = new LocalEncounterRepository(gmId, true);
    const input = {
      title: "Story 33",
      participants: [
        { userId: gmId, characterId: npcId, npcCampaignId: campaign.id },
      ],
    };
    await expect(gm.createEncounter(input)).rejects.toThrow(/vinculada/);
    await campaigns.runCampaignCommand(campaign.id, {
      type: "link-character",
      characterId: npcId,
      expectedVersion: campaign.version,
    });
    expect(await gm.listAvailableCharacters(gmId)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: npcId,
          npcCampaigns: [{ id: campaign.id, name: campaign.name }],
        }),
      ]),
    );
    await expect(
      new LocalEncounterRepository(playerId, true).createEncounter(input),
    ).rejects.toThrow(/vinculada/);
    await expect(
      new LocalEncounterRepository(playerId, false).createEncounter(input),
    ).rejects.toThrow(/administrador/);
    const created = await gm.createEncounter(input);
    const [participant] = Object.values(created.state.participants);
    expect(participant).toMatchObject({
      userId: gmId,
      characterId: npcId,
      npcCampaignId: campaign.id,
    });
    expect(created.participantUserIds).toEqual([gmId]);
    expect(
      [...stored.values()].some((value) => value.includes('"npcCampaignId"')),
    ).toBe(true);
  } finally {
    resetLocalEncounterRepositoryForTests();
    vi.unstubAllGlobals();
  }
});

describe("Local Direct Damage Extra Effort Bonus", () => {
  it("permits one owner request under a concurrent replay and applies fatigue on the next own turn", async () => {
    const gm = new LocalEncounterRepository("effort-gm", true);
    const actorUser = "effort-actor-owner";
    const targetUser = "effort-target-owner";
    const a = { userId: actorUser, characterId: "effort-a" };
    const b = { userId: targetUser, characterId: "effort-b" };
    const actor = new LocalEncounterRepository(actorUser, false);
    const power = damagePower();
    for (const entry of [a, b]) {
      await new LocalCharacterRepository(entry.userId).saveCharacter(
        { ...character(entry.userId, entry.characterId), powers: [power] },
        entry.characterId,
      );
    }
    let encounter = await gm.createEncounter({
      title: "Effort",
      participants: [a, b],
    });
    const actorId = getResolvedEncounterParticipantId(a);
    const targetId = getResolvedEncounterParticipantId(b);
    for (
      let i = 0;
      encounter.state.activeParticipantId !== actorId && i < 2;
      i++
    ) {
      encounter = await gm.applyEvent(encounter.id, { type: "advance-turn" });
    }
    expect(encounter.state.activeParticipantId).toBe(actorId);
    for (const [index, participantId] of [actorId, targetId].entries()) {
      encounter = await gm.applyEvent(encounter.id, {
        type: "set-position",
        participantId,
        position: { x: index * 5, y: 0 },
      });
    }
    const input = {
      targetId,
      powerId: power.id,
      effectId: "dano",
      extraEffortBonusVersion: encounter.version,
    };
    await expect(
      new LocalEncounterRepository(targetUser, false).executeDamageAttack(
        encounter.id,
        input,
      ),
    ).rejects.toThrow();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.1);
    const raced = await Promise.allSettled([
      actor.executeDamageAttack(encounter.id, input),
      actor.executeDamageAttack(encounter.id, input),
    ]);
    expect(raced.map((entry) => entry.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    const success = raced.find((entry) => entry.status === "fulfilled")!;
    expect(success.value.summary).toMatchObject({
      outcome: "miss",
      extraEffortBonus: 2,
    });
    expect(success.value.encounter.version).toBe(encounter.version + 1);
    expect(
      success.value.encounter.session?.participants[actorId].extraEffort
        .pendingFatigue,
    ).toBe(1);
    expect(random).toHaveBeenCalledTimes(1);
    const reopened = new LocalEncounterRepository(actorUser, false);
    await expect(
      reopened.executeDamageAttack(encounter.id, input),
    ).rejects.toThrow(/mudou/);
    random.mockRestore();
    let next = await gm.applyEvent(encounter.id, { type: "advance-turn" });
    expect(next.session?.participants[actorId].extraEffort.pendingFatigue).toBe(
      1,
    );
    next = await gm.applyEvent(encounter.id, { type: "advance-turn" });
    expect(next.state.activeParticipantId).toBe(actorId);
    expect(next.session?.participants[actorId].extraEffort.pendingFatigue).toBe(
      0,
    );
    expect(next.session?.participants[actorId].conditions).toContainEqual(
      expect.objectContaining({
        conditionId: "fatigado",
        source: "extra-effort",
      }),
    );
  });
});

describe("tabletop local turn ownership", () => {
  it("keeps the host from committing an ordinary guest action", async () => {
    const guestId = "tabletop-guest-ownership";
    const sheetId = "tabletop-sheet-ownership";
    const host = new LocalEncounterRepository("tabletop-host-ownership", true);
    const guest = new LocalEncounterRepository(guestId, false);
    await new LocalCharacterRepository(guestId).saveCharacter(character(guestId, sheetId), sheetId);
    const table = await host.createEncounter({
      title: "Local table",
      tabletop: true,
      participants: [{ userId: guestId, characterId: sheetId }],
    });
    const participantId = getResolvedEncounterParticipantId({ userId: guestId, characterId: sheetId });
    const started = await host.applyEvent(table.id, { type: "start-encounter" });
    expect(started.state.activeParticipantId).toBe(participantId);
    await expect(host.applyEvent(table.id, { type: "begin-defend", participantId })).rejects.toThrow(/titular/);
    await expect(host.executeDemoralize(table.id, {
      expectedVersion: started.version,
      actorId: participantId,
      targetId: "another-participant",
      method: "intimidation",
      interaction: "understands",
      leverage: 0,
    })).rejects.toThrow(/titular/);
    const acted = await guest.applyEvent(table.id, { type: "spend-action", participantId, actionType: "standard" });
    expect(acted.version).toBe(started.version + 1);
    expect(acted.state.actionsByParticipant[participantId]?.standard).toBe(0);
    const advanced = await host.applyEvent(table.id, { type: "advance-turn" });
    expect(advanced.version).toBe(acted.version + 1);
  });
  it("resolves an invited owner's Aid through the local engine rather than only hosted mode", async () => {
    const owner = "aid-tabletop-owner";
    const other = "aid-tabletop-other";
    const hostId = "aid-tabletop-host";
    const host = new LocalEncounterRepository(hostId, true);
    const guest = new LocalEncounterRepository(owner, false);
    const participantFor = (userId: string) => ({ userId, characterId: "aid-sheet-" + userId });
    const drafts = [owner, other, hostId].map(participantFor);
    for (const { userId, characterId } of drafts) {
      await new LocalCharacterRepository(userId).saveCharacter(character(userId, characterId), characterId);
    }
    const table = await host.createEncounter({ title: "Local Aid table", tabletop: true, participants: drafts });
    const [actorId, targetId, allyId] = drafts.map(getResolvedEncounterParticipantId);
    for (const [participantId, x, y] of [[actorId, 0, 0], [targetId, 5, 0], [allyId, 5, 5]] as const) {
      await host.applyEvent(table.id, { type: "set-position", participantId, position: { x, y } });
    }
    let active = await host.applyEvent(table.id, { type: "start-encounter" });
    for (let turn = 0; turn < 3 && active.state.activeParticipantId !== actorId; turn++) {
      active = await host.applyEvent(table.id, { type: "advance-turn" });
    }
    expect(active.state.activeParticipantId).toBe(actorId);

    const event = { type: "aid-maneuver", participantId: actorId, allyId, targetId, expectedVersion: active.version, benefit: "attack" } as const;
    const die = vi.spyOn(Math, "random").mockReturnValue(0.95);
    try {
      await expect(host.applyEvent(table.id, event)).rejects.toThrow(/titular/);
      expect(die).not.toHaveBeenCalled();
      const after = await guest.applyEvent(table.id, event);
      expect(after.version).toBe(active.version + 1);
      expect(after.state.actionsByParticipant[actorId].standard).toBe(0);
      expect(die).toHaveBeenCalled();
    } finally {
      die.mockRestore();
    }
  });

});
