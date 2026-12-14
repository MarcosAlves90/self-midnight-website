import { describe, expect, it } from "vitest";
import {
  assertEncounterEventAuthorized,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  parseCreateEncounterInput,
  parseDuplicateEncounterInput,
  parseEncounterComplicationInput,
  parseEncounterHeroPointGrantInput,
  parseEncounterEvent,
} from "./encounter-api";

describe("encounter API input", () => {
  it.each(["begin-aim", "maintain-aim"])(
    "parses only a versioned %s command",
    (type) => {
      const event = { type, participantId: "hero", expectedVersion: 4 };
      expect(parseEncounterEvent({ event })).toEqual(event);
      expect(() =>
        parseEncounterEvent({ event: { ...event, bonus: 10 } }),
      ).toThrow(/campos/);
      for (const expectedVersion of [
        undefined,
        0,
        -1,
        1.5,
        "4",
        Number.MAX_SAFE_INTEGER + 1,
      ])
        expect(() =>
          parseEncounterEvent({ event: { ...event, expectedVersion } }),
        ).toThrow();
    },
  );

  it("accepts only a versioned weapon reference, never caller-specified Quick Draw", () => {
    const event = {
      type: "draw-session-weapon",
      participantId: "hero",
      assetId: "weapon",
      expectedVersion: 4,
    };
    expect(parseEncounterEvent({ event })).toEqual(event);
    for (const expectedVersion of [undefined, 0, 1.5, "4", Infinity]) {
      expect(() => parseEncounterEvent({ event: { ...event, expectedVersion } })).toThrow();
    }
    expect(() => parseEncounterEvent({ event: { ...event, actionType: "free" } })).toThrow();
    expect(() => parseEncounterEvent({ event: { ...event, assetId: "" } })).toThrow();
  });

  it("validates equipment payloads and only allows the owning GM to adjudicate availability", () => {
    const input = {
      type: "adjudicate-session-equipment",
      participantId: "hero",
      assetId: "weapon",
      mode: "out-of-ammo",
    };
    const event = parseEncounterEvent({ event: input });
    expect(event).toEqual(input);
    expect(parseEncounterEvent({ event: { ...input, expectedVersion: 4 } }))
      .toEqual({ ...input, expectedVersion: 4 });
    expect(() => parseEncounterEvent({ event: { ...input, expectedVersion: 0 } }))
      .toThrow(/versão/);
    expect(() =>
      parseEncounterEvent({ event: { ...input, mode: "custom" } }),
    ).toThrow(/operação/);
    expect(() =>
      parseEncounterEvent({ event: { ...input, rank: 10 } }),
    ).toThrow(/inválido/);
    const base = {
      adminId: "gm",
      participantUserIds: ["hero", "otherAdmin"],
      state: createEncounterState("test"),
      event,
    };
    expect(() =>
      assertEncounterEventAuthorized({
        ...base,
        actorId: "hero",
        isAdministrator: false,
      }),
    ).toThrow();
    expect(() =>
      assertEncounterEventAuthorized({
        ...base,
        actorId: "otherAdmin",
        isAdministrator: true,
      }),
    ).toThrow();
    expect(() =>
      assertEncounterEventAuthorized({
        ...base,
        actorId: "gm",
        isAdministrator: true,
      }),
    ).not.toThrow();
  });
  it("accepts only a supported stand-up method and rejects client-supplied eligibility", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "stand-up",
          participantId: "participant-1",
          method: "acrobatics",
        },
      }),
    ).toEqual({
      type: "stand-up",
      participantId: "participant-1",
      method: "acrobatics",
    });

    expect(() =>
      parseEncounterEvent({
        event: {
          type: "stand-up",
          participantId: "participant-1",
          method: "acrobatics",
          standUpProfile: { agility: 20, acrobatics: { ranks: 20 } },
        },
      }),
    ).toThrow(/campos inválidos/);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "stand-up",
          participantId: "participant-1",
          method: "flight",
        },
      }),
    ).toThrow(/método/);
  });

  it("accepts multiple distinct character sheets for one account", () => {
    expect(
      parseCreateEncounterInput({
        title: "Cena",
        participants: [
          { userId: "user-1", characterId: "character-a" },
          { userId: "user-1", characterId: "character-b" },
        ],
      }),
    ).toEqual({
      title: "Cena",
      participants: [
        { userId: "user-1", characterId: "character-a" },
        { userId: "user-1", characterId: "character-b" },
      ],
    });
  });

  it("accepts a vehicle attachment only on a character participant", () => {
    expect(
      parseCreateEncounterInput({
        title: "Fuga",
        participants: [
          {
            userId: "user-1",
            characterId: "character-a",
            vehicleAssetId: "vehicle-1",
          },
        ],
      }),
    ).toEqual({
      title: "Fuga",
      participants: [
        {
          userId: "user-1",
          characterId: "character-a",
          vehicleAssetId: "vehicle-1",
        },
      ],
    });

    expect(() =>
      parseCreateEncounterInput({
        title: "Fuga",
        participants: [
          {
            userId: "user-1",
            label: "Personagem legado",
            initiative: 10,
            vehicleAssetId: "vehicle-1",
          },
        ],
      }),
    ).toThrow(/veículo|vehicle/i);

    expect(() =>
      parseCreateEncounterInput({
        title: "Fuga",
        participants: [
          {
            kind: "object",
            participantId: "object-car",
            label: "Carro",
            initiative: 0,
            vehicleAssetId: "vehicle-1",
            objectProfile: {
              material: "steel",
              baseToughness: 9,
              thicknessRankAdjustment: 0,
            },
          },
        ],
      }),
    ).toThrow(/campos inválidos/i);
  });

  it("accepts a campaign vehicle selection using identifiers only", () => {
    expect(
      parseCreateEncounterInput({
        title: "Operação noturna",
        participants: [
          {
            userId: "pilot-user",
            characterId: "pilot-character",
            vehicleAssetId: "shared-vehicle",
            vehicleCampaignId: "campaign-1",
          },
        ],
      }).participants[0],
    ).toEqual({
      userId: "pilot-user",
      characterId: "pilot-character",
      vehicleAssetId: "shared-vehicle",
      vehicleCampaignId: "campaign-1",
    });

    expect(() =>
      parseCreateEncounterInput({
        title: "Operação noturna",
        participants: [
          {
            userId: "pilot-user",
            characterId: "pilot-character",
            vehicleCampaignId: "campaign-1",
          },
        ],
      }),
    ).toThrow(/veículo/i);
  });

  it("accepts a bounded participant configuration", () => {
    expect(
      parseCreateEncounterInput({
        title: " Cena ",
        participants: [{ userId: "user-1", label: " Um ", initiative: 10 }],
      }),
    ).toEqual({
      title: "Cena",
      participants: [{ userId: "user-1", label: "Um", initiative: 10 }],
    });
  });

  it("accepts an accountless inanimate object participant with a canonical profile", () => {
    expect(
      parseCreateEncounterInput({
        title: "Laboratório",
        participants: [
          {
            kind: "object",
            participantId: " object-wall ",
            label: "Parede de pedra",
            initiative: 0,
            objectProfile: {
              material: "stone",
              baseToughness: 5,
              thicknessRankAdjustment: 3,
            },
          },
        ],
      }),
    ).toEqual({
      title: "Laboratório",
      participants: [
        {
          kind: "object",
          participantId: "object-wall",
          label: "Parede de pedra",
          initiative: 0,
          objectProfile: {
            material: "stone",
            baseToughness: 5,
            thicknessRankAdjustment: 3,
          },
        },
      ],
    });
    expect(() =>
      parseCreateEncounterInput({
        title: "Laboratório",
        participants: [
          {
            kind: "object",
            participantId: "object-wall",
            label: "Parede",
            initiative: 0,
            objectProfile: {
              material: "stone",
              baseToughness: 4,
              thicknessRankAdjustment: 0,
            },
          },
        ],
      }),
    ).toThrow(/Toughness/i);
    expect(() =>
      parseCreateEncounterInput({
        title: "Laboratório",
        participants: [
          {
            kind: "object",
            participantId: "object-wall",
            label: "Parede",
            initiative: 0,
            userId: "user-1",
            objectProfile: {
              material: "stone",
              baseToughness: 5,
              thicknessRankAdjustment: 0,
            },
          },
        ],
      }),
    ).toThrow(/campos inválidos/i);
  });

  it("accepts a worn object only with a bearer and rejects arbitrary attachment values", () => {
    const object = {
      kind: "object",
      participantId: "object-helmet",
      label: "Capacete",
      initiative: 0,
      heldByParticipantId: "character:user-1:bearer",
      objectAttachment: "worn",
      objectProfile: {
        material: "steel",
        baseToughness: 9,
        thicknessRankAdjustment: 0,
      },
    };
    const parse = (participant: unknown) =>
      parseCreateEncounterInput({
        title: "Smash",
        participants: [participant],
      });
    expect(parse(object).participants).toMatchObject([
      { objectAttachment: "worn" },
    ]);
    for (const invalid of [
      { ...object, heldByParticipantId: undefined },
      { ...object, objectAttachment: "arbitrary" },
    ]) {
      expect(() => parse(invalid)).toThrow(/portador/i);
    }
  });

  it("accepts and normalizes a persisted object holder without accepting mechanics", () => {
    expect(
      parseCreateEncounterInput({
        title: "Smash",
        participants: [
          {
            kind: "object",
            participantId: "object-sword",
            label: "Espada",
            initiative: 0,
            heldByParticipantId: "character:user-1:swordbearer",
            objectProfile: {
              material: "steel",
              baseToughness: 9,
              thicknessRankAdjustment: 0,
            },
          },
        ],
      }),
    ).toEqual({
      title: "Smash",
      participants: [
        {
          kind: "object",
          participantId: "object-sword",
          label: "Espada",
          initiative: 0,
          heldByParticipantId: "character:user-1:swordbearer",
          objectProfile: {
            material: "steel",
            baseToughness: 9,
            thicknessRankAdjustment: 0,
          },
        },
      ],
    });
    expect(() =>
      parseCreateEncounterInput({
        title: "Smash",
        participants: [
          {
            kind: "object",
            participantId: "object-sword",
            label: "Espada",
            initiative: 0,
            heldByParticipantId: "holder",
            attackBonus: 5,
            objectProfile: {
              material: "steel",
              baseToughness: 9,
              thicknessRankAdjustment: 0,
            },
          },
        ],
      }),
    ).toThrow(/campos inválidos/i);
  });

  it("rejects malformed participants and unknown events", () => {
    expect(() =>
      parseCreateEncounterInput({
        title: "Cena",
        participants: [{ userId: "user-1", label: "Um", initiative: 1.5 }],
      }),
    ).toThrow("iniciativa");
    expect(() =>
      parseEncounterEvent({ event: { type: "replace-state" } }),
    ).toThrow("evento");
  });

  it("normalizes the title used to duplicate a map", () => {
    expect(
      parseDuplicateEncounterInput({ title: " Mapa reutilizado " }),
    ).toEqual({ title: "Mapa reutilizado" });
    expect(() => parseDuplicateEncounterInput({ title: " " })).toThrow(
      "título",
    );
    expect(() =>
      parseDuplicateEncounterInput({ title: "Cópia", state: {} }),
    ).toThrow("somente um título");
  });

  it("accepts only ids and narrative text for a complication occurrence", () => {
    expect(
      parseEncounterComplicationInput({
        occurrenceId: " occurrence-1 ",
        participantId: " hero-1 ",
        complicationId: " complication-1 ",
        description: " Uma ponte desabou durante a fuga. ",
      }),
    ).toEqual({
      occurrenceId: "occurrence-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      description: "Uma ponte desabou durante a fuga.",
    });
    expect(() =>
      parseEncounterComplicationInput({
        occurrenceId: "occurrence-1",
        participantId: "hero-1",
        complicationId: "complication-1",
        description: "Ocorrência",
        complicationName: "não confiável",
      }),
    ).toThrow("somente ids e descrição");
    expect(() =>
      parseEncounterComplicationInput({
        occurrenceId: "occurrence-1",
        participantId: "hero-1",
        complicationId: "complication-1",
        description: " ",
      }),
    ).toThrow("descrição");
  });

  it.each(["act-of-heroism", "roleplaying"] as const)(
    "accepts only server-authorized fields for a %s Hero Point grant",
    (source) => {
      expect(
        parseEncounterHeroPointGrantInput({
          occurrenceId: " occurrence-1 ",
          participantId: " hero-1 ",
          source,
          reason: " O GM confirmou a concessão. ",
        }),
      ).toEqual({
        occurrenceId: "occurrence-1",
        participantId: "hero-1",
        source,
        reason: "O GM confirmou a concessão.",
      });
      expect(() =>
        parseEncounterHeroPointGrantInput({
          occurrenceId: "occurrence-1",
          participantId: "hero-1",
          source,
          reason: "Concessão",
          heroPoints: 99,
        }),
      ).toThrow("somente ids, fonte e motivo");
    },
  );

  it("rejects unsupported or incomplete narrative Hero Point grants", () => {
    expect(() =>
      parseEncounterHeroPointGrantInput({
        occurrenceId: "occurrence-1",
        participantId: "hero-1",
        source: "complication",
        reason: "Concessão",
      }),
    ).toThrow("fonte");
    expect(() =>
      parseEncounterHeroPointGrantInput({
        occurrenceId: "occurrence-1",
        participantId: "hero-1",
        source: "roleplaying",
        reason: " ",
      }),
    ).toThrow("motivo");
  });

  it("keeps the event payload explicit", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "spend-action",
          participantId: "user-1",
          actionType: "standard",
        },
      }),
    ).toEqual({
      type: "spend-action",
      participantId: "user-1",
      actionType: "standard",
    });
  });

  it("strictly parses Hero Point condition recovery commands", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "recover-hero-point",
          participantId: " hero-1 ",
          conditionInstanceId: " condition-1 ",
        },
      }),
    ).toEqual({
      type: "recover-hero-point",
      participantId: "hero-1",
      conditionInstanceId: "condition-1",
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "recover-hero-point",
          participantId: "hero-1",
          conditionInstanceId: "condition-1",
          heroPoints: 10,
        },
      }),
    ).toThrow(/campos inválidos/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "recover-hero-point",
          participantId: "hero-1",
          conditionInstanceId: " ",
        },
      }),
    ).toThrow(/condição/i);
  });

  it("strictly parses Seize Initiative without client-controlled eligibility or initiative", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "seize-initiative",
          participantId: " hero-1 ",
        },
      }),
    ).toEqual({
      type: "seize-initiative",
      participantId: "hero-1",
    });
    for (const injected of [
      { canSeizeInitiative: true },
      { initiative: 99 },
      { heroPoints: 99 },
    ]) {
      expect(() =>
        parseEncounterEvent({
          event: {
            type: "seize-initiative",
            participantId: "hero-1",
            ...injected,
          },
        }),
      ).toThrow(/campos inválidos/i);
    }
  });

  it("rejects client-supplied Seize Initiative eligibility on added participants", () => {
    for (const field of [
      "initiativeProfile",
      "canSeizeInitiative",
      "seizeInitiativeUsed",
      "initiativeCheckSkipped",
    ]) {
      expect(() =>
        parseEncounterEvent({
          event: {
            type: "add-participant",
            participant: {
              id: "npc-1",
              label: "NPC",
              initiative: 10,
              [field]: true,
            },
          },
        }),
      ).toThrow(/pertence ao servidor/i);
    }
  });

  it("strictly parses pre-resolved inanimate object lifecycle events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "adjudicate-object-damage",
          participantId: " object-wall ",
          intent: "bend-break-destroy",
          failureDegrees: 3,
          source: "toughness-check",
        },
      }),
    ).toEqual({
      type: "adjudicate-object-damage",
      participantId: "object-wall",
      intent: "bend-break-destroy",
      failureDegrees: 3,
      source: "toughness-check",
    });
    expect(
      parseEncounterEvent({
        event: {
          type: "repair-object",
          participantId: "object-wall",
          check: { skillId: "TECNOLOGIA", outcome: "success" },
          source: "technology-check",
        },
      }),
    ).toEqual({
      type: "repair-object",
      participantId: "object-wall",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "adjudicate-object-damage",
          participantId: "object-wall",
          intent: "damage",
          failureDegrees: 5,
          source: "toughness-check",
        },
      }),
    ).toThrow(/graus/i);
  });

  it.each(["set-position", "set-vehicle-position"])("preserves and validates optional position preconditions (%s)", (type) => {
    const event = { type, participantId: "token", position: { x: 5, y: 0 } };
    expect(parseEncounterEvent({ event })).toEqual(event);
    expect(parseEncounterEvent({ event: { ...event, expectedVersion: 3 } })).toEqual({ ...event, expectedVersion: 3 });
    for (const expectedVersion of [-1, 2.5, "3", null]) {
      expect(() => parseEncounterEvent({ event: { ...event, expectedVersion } })).toThrow();
    }
  });

  it("strictly parses and normalizes spatial position events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: " user-1 ",
          position: { x: 30, y: -15 },
        },
      }),
    ).toEqual({
      type: "set-position",
      participantId: "user-1",
      position: { x: 30, y: -15 },
    });
    expect(
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: "user-1",
          position: null,
        },
      }),
    ).toEqual({
      type: "set-position",
      participantId: "user-1",
      position: null,
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: "user-1",
          position: { x: 1.5, y: 0 },
        },
      }),
    ).toThrow("x");
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: "user-1",
          position: { x: 0, y: 0, z: 1 },
        },
      }),
    ).toThrow("posição");
  });

  it("strictly parses vehicle movement events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "move-vehicle",
          participantId: " driver ",
          mode: "ground",
          position: { x: 900, y: 0 },
        },
      }),
    ).toEqual({
      type: "move-vehicle",
      participantId: "driver",
      mode: "ground",
      position: { x: 900, y: 0 },
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "move-vehicle",
          participantId: "driver",
          mode: "hover",
          position: { x: 30, y: 0 },
        },
      }),
    ).toThrow(/modo/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "move-vehicle",
          participantId: "driver",
          mode: "ground",
          position: { x: 30, y: 0 },
          speedRank: 99,
        },
      }),
    ).toThrow(/movimento|campos/i);
  });

  it("strictly parses vehicle passenger events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "board-vehicle",
          passengerId: " rider ",
          vehicleParticipantId: " vehicle ",
        },
      }),
    ).toEqual({
      type: "board-vehicle",
      passengerId: "rider",
      vehicleParticipantId: "vehicle",
    });
    expect(
      parseEncounterEvent({
        event: { type: "leave-vehicle", passengerId: "rider" },
      }),
    ).toEqual({ type: "leave-vehicle", passengerId: "rider" });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "board-vehicle",
          passengerId: "rider",
          vehicleParticipantId: "vehicle",
          position: { x: 0, y: 0 },
        },
      }),
    ).toThrow(/campos/i);
    expect(() =>
      parseEncounterEvent({
        event: { type: "leave-vehicle", passengerId: " " },
      }),
    ).toThrow(/passageiro/i);
  });

  it("parses remote vehicle positions and control modes with strict fields", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "set-vehicle-position",
          participantId: " driver ",
          position: { x: 30, y: -15 },
        },
      }),
    ).toEqual({
      type: "set-vehicle-position",
      participantId: "driver",
      position: { x: 30, y: -15 },
    });
    expect(
      parseEncounterEvent({
        event: {
          type: "set-vehicle-position",
          participantId: "driver",
          position: null,
        },
      }),
    ).toEqual({
      type: "set-vehicle-position",
      participantId: "driver",
      position: null,
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-vehicle-position",
          participantId: "driver",
          position: { x: 30, y: -15 },
          controlMode: "remote",
        },
      }),
    ).toThrow(/campos/i);

    expect(
      parseEncounterEvent({
        event: {
          type: "move-vehicle",
          participantId: "driver",
          mode: "ground",
          controlMode: "remote",
          position: { x: 30, y: -15 },
        },
      }),
    ).toEqual({
      type: "move-vehicle",
      participantId: "driver",
      mode: "ground",
      controlMode: "remote",
      position: { x: 30, y: -15 },
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "move-vehicle",
          participantId: "driver",
          mode: "ground",
          controlMode: "telepathic",
          position: { x: 30, y: -15 },
        },
      }),
    ).toThrow(/controle/i);

    expect(
      parseEncounterEvent({
        event: {
          type: "vehicle-maneuver",
          participantId: "driver",
          mode: "ground",
          maneuverId: "easy-turn",
          controlMode: "remote",
          position: { x: 30, y: -15 },
        },
      }),
    ).toEqual({
      type: "vehicle-maneuver",
      participantId: "driver",
      mode: "ground",
      maneuverId: "easy-turn",
      controlMode: "remote",
      position: { x: 30, y: -15 },
    });
  });

  it("strictly parses canonical vehicle maneuver events without accepting a roll", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "vehicle-maneuver",
          participantId: " driver ",
          mode: "ground",
          maneuverId: "sudden-reverse-or-dodge",
          position: { x: 30, y: 0 },
        },
      }),
    ).toEqual({
      type: "vehicle-maneuver",
      participantId: "driver",
      mode: "ground",
      maneuverId: "sudden-reverse-or-dodge",
      position: { x: 30, y: 0 },
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "vehicle-maneuver",
          participantId: "driver",
          mode: "ground",
          maneuverId: "easy-turn",
          position: { x: 30, y: 0 },
          d20: 20,
        },
      }),
    ).toThrow(/manobra|campos/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "vehicle-maneuver",
          participantId: "driver",
          mode: "ground",
          maneuverId: "stunt",
          position: { x: 30, y: 0 },
        },
      }),
    ).toThrow(/manobra/i);
  });

  it("strictly parses vehicle pursuit participant IDs and rejects client rolls", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "resolve-vehicle-pursuit",
          pursuerParticipantId: " pursuer ",
          pursuedParticipantId: " quarry ",
        },
      }),
    ).toEqual({
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "resolve-vehicle-pursuit",
          pursuerParticipantId: "pursuer",
          pursuedParticipantId: "quarry",
          d20Rolls: [20, 1, 12],
        },
      }),
    ).toThrow(/perseguição|campos/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "resolve-vehicle-pursuit",
          pursuerParticipantId: "pursuer",
          pursuedParticipantId: "quarry",
          outcome: "caught",
        },
      }),
    ).toThrow(/perseguição|campos/i);
  });

  it("strictly parses canonical participant size events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "set-size-rank",
          participantId: " user-1 ",
          sizeRank: 0,
        },
      }),
    ).toEqual({
      type: "set-size-rank",
      participantId: "user-1",
      sizeRank: 0,
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-size-rank",
          participantId: "user-1",
          sizeRank: 1.5,
        },
      }),
    ).toThrow("rank");
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-size-rank",
          participantId: "user-1",
          sizeRank: 0,
          scale: 2,
        },
      }),
    ).toThrow("tamanho");
  });

  it("strictly parses line-of-effect blocker events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "add-line-of-effect-blocker",
          blocker: {
            id: " wall-a ",
            start: { x: 15, y: -10 },
            end: { x: 15, y: 10 },
          },
        },
      }),
    ).toEqual({
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "wall-a",
        start: { x: 15, y: -10 },
        end: { x: 15, y: 10 },
      },
    });
    expect(
      parseEncounterEvent({
        event: {
          type: "remove-line-of-effect-blocker",
          blockerId: " wall-a ",
        },
      }),
    ).toEqual({
      type: "remove-line-of-effect-blocker",
      blockerId: "wall-a",
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "add-line-of-effect-blocker",
          blocker: {
            id: "wall-a",
            start: { x: 15, y: -10 },
            end: { x: 15, y: 10 },
            label: "glass",
          },
        },
      }),
    ).toThrow(/blocker|campos/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "remove-line-of-effect-blocker",
          blockerId: "wall-a",
          extra: true,
        },
      }),
    ).toThrow(/blocker|campos/i);
  });

  it("strictly parses and normalizes perception blocker events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "add-perception-blocker",
          participantId: " user-2 ",
          sense: " visual ",
        },
      }),
    ).toEqual({
      type: "add-perception-blocker",
      participantId: "user-2",
      sense: "visual",
    });
    expect(
      parseEncounterEvent({
        event: {
          type: "remove-perception-blocker",
          participantId: " user-2 ",
          sense: " visual ",
        },
      }),
    ).toEqual({
      type: "remove-perception-blocker",
      participantId: "user-2",
      sense: "visual",
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "add-perception-blocker",
          participantId: "user-2",
          sense: "visual",
          blocked: true,
        },
      }),
    ).toThrow(/perception|campos/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "remove-perception-blocker",
          participantId: "user-2",
          sense: " ",
        },
      }),
    ).toThrow(/sense|sentido/i);
  });

  it("strictly parses source availability events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "set-regeneration-source",
          participantId: " user-1 ",
          available: true,
        },
      }),
    ).toEqual({
      type: "set-regeneration-source",
      participantId: "user-1",
      available: true,
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-regeneration-source",
          participantId: "user-1",
          available: "yes",
        },
      }),
    ).toThrow("booleana");
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-regeneration-source",
          participantId: "user-1",
          available: true,
          source: "sangue",
        },
      }),
    ).toThrow(/fonte|campos|evento/i);
  });

  it("strictly parses Equipment lifecycle adjudications without resolving rules in the API client", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "damage-equipment",
          participantId: " hero-1 ",
          assetId: " field-kit ",
          mode: "feature-loss",
          source: "gm-adjudication",
        },
      }),
    ).toEqual({
      type: "damage-equipment",
      participantId: "hero-1",
      assetId: "field-kit",
      mode: "feature-loss",
      source: "gm-adjudication",
    });
    expect(
      parseEncounterEvent({
        event: {
          type: "repair-equipment",
          participantId: "hero-1",
          assetId: "field-kit",
          check: { skillId: "TECNOLOGIA", outcome: "success" },
          source: "technology-check",
        },
      }),
    ).toEqual({
      type: "repair-equipment",
      participantId: "hero-1",
      assetId: "field-kit",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "repair-equipment",
          participantId: "hero-1",
          assetId: "field-kit",
          check: { skillId: "TECNOLOGIA", outcome: "failure" },
          source: "technology-check",
        },
      }),
    ).toThrow(/sucesso|successful|check/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "damage-equipment",
          participantId: "hero-1",
          assetId: "field-kit",
          mode: "feature-loss",
          source: "gm-adjudication",
          inferred: true,
        },
      }),
    ).toThrow(/equipamento|campos|evento/i);
  });

  it("strictly parses Construct repair with successful Technology evidence", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "repair-construct",
          expectedVersion: 7,
          participantId: " construct-1 ",
          check: { skillId: "TECNOLOGIA", outcome: "success" },
          source: "technology-check",
        },
      }),
    ).toEqual({
      type: "repair-construct",
      expectedVersion: 7,
      participantId: "construct-1",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "repair-construct",
          expectedVersion: 7,
          participantId: "construct-1",
          check: { skillId: "TECNOLOGIA", outcome: "failure" },
          source: "technology-check",
        },
      }),
    ).toThrow(/sucesso|Technology|check/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "repair-construct",
          expectedVersion: 7,
          participantId: "construct-1",
          check: { skillId: "TECNOLOGIA", outcome: "success" },
          source: "technology-check",
          inferred: true,
        },
      }),
    ).toThrow(/Construct|campos|evento/i);
  });

  it.each([
    { type: "set-construct-authority", ownerParticipantId: "owner-1" },
    { type: "issue-construct-order", text: "Aguarde." },
    { type: "repair-construct", check: { skillId: "TECNOLOGIA", outcome: "success" }, source: "technology-check" },
  ])("requires the observed revision for $type", (command) => {
    const event = { participantId: "construct-1", ...command };
    expect(() => parseEncounterEvent({ event })).toThrow(/campos|versão/i);
    expect(() => parseEncounterEvent({ event: { ...event, expectedVersion: 0 } })).toThrow(/versão/i);
    expect(() => parseEncounterEvent({ event: { ...event, expectedVersion: 1.5 } })).toThrow(/versão/i);
  });
});

describe("alternate vehicle event parsing", () => {
  it("accepts only participant and asset ids", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "deploy-alternate-vehicle",
          participantId: " hero-1 ",
          assetId: " motorcycle-1 ",
        },
      }),
    ).toEqual({
      type: "deploy-alternate-vehicle",
      participantId: "hero-1",
      assetId: "motorcycle-1",
    });

    expect(() =>
      parseEncounterEvent({
        event: {
          type: "deploy-alternate-vehicle",
          participantId: "hero-1",
          assetId: "motorcycle-1",
          vehicleProfile: { kind: "vehicle" },
        },
      }),
    ).toThrow(/campos|veículo alternativo/i);
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "deploy-alternate-vehicle",
          participantId: "hero-1",
        },
      }),
    ).toThrow(/ativo/i);
  });
});

describe("GM skill adjudication parsing", () => {
  it("accepts evidence analysis only for Investigation as a narrative record", () => {
    const event = {
      type: "gm-adjudicate-skill-check",
      participantId: "hero",
      skillId: "INVESTIGACAO",
      contextualUseId: "analyze-evidence",
      taskContext: "Pista encontrada na cena",
      resultSummary: "Dois graus de falha",
      gmDecision: "Resultado inconclusivo",
    };
    expect(parseEncounterEvent({ event })).toEqual(event);
    expect(() =>
      parseEncounterEvent({ event: { ...event, skillId: "PERCEPCAO" } }),
    ).toThrow(/uso contextual/);
  });


  it.each([["INVESTIGACAO", "search-scene"], ["TRATAMENTO", "long-term-care"], ["ACRO", "balance-surface"], ["ENGANACAO", "feint-opposed"], ["FURTIVIDADE", "hide-opposed"], ["FURTIVIDADE", "tail-opposed"]])(
    "records %s / %s only as a compatible contextual decision", (skillId, contextualUseId) => {
      const event = { type: "gm-adjudicate-skill-check", participantId: "hero", skillId,
        contextualUseId, taskContext: "Ocorrência na cena", resultSummary: "Sucesso",
        gmDecision: "O mestre determinou o resultado narrativo" };
      expect(parseEncounterEvent({event})).toEqual(event);
      expect(() => parseEncounterEvent({event: {...event, skillId:"PERCEPCAO"}})).toThrow(/uso contextual/);
    },
  );

  it("validates a contextual use against the adjudicated skill", () => {
    const event = {
      type: "gm-adjudicate-skill-check",
      participantId: "hero",
      skillId: "PERSUASAO",
      contextualUseId: "influence-attitude",
      taskContext: "At the gate",
      resultSummary: "Three degrees",
      gmDecision: "The guide offers directions, not access",
    };
    expect(parseEncounterEvent({ event })).toEqual(event);
    expect(() =>
      parseEncounterEvent({ event: { ...event, skillId: "INTUICAO" } }),
    ).toThrow(/uso contextual/);
    expect(() =>
      parseEncounterEvent({ event: { ...event, contextualUseId: "unknown" } }),
    ).toThrow(/uso contextual/);
  });

  it("accepts a full GM skill adjudication and preserves texts", () => {
    const payload = {
      type: "gm-adjudicate-skill-check",
      participantId: "hero-1",
      skillId: "ESPECIALIDADE",
      specialization: "Direito",
      taskContext: "Fugindo da cena",
      gmApproved: true,
      resultSummary: "Sucesso marginal",
      gmDecision: "Você escapa",
    };
    const result = parseEncounterEvent({
      event: payload,
    });
    expect(result).toEqual(payload);
  });

  it("rejects skill ids that are not members of INITIAL_SKILLS", () => {
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "gm-adjudicate-skill-check",
          participantId: "hero-1",
          skillId: "unknown-skill",
          taskContext: "context",
          resultSummary: "summary",
          gmDecision: "decision",
        },
      }),
    ).toThrow(/perícia/i);
  });

  it("rejects unknown and extra fields", () => {
    const basePayload = {
      type: "gm-adjudicate-skill-check",
      participantId: "hero-1",
      skillId: "ACRO",
      taskContext: "context",
      resultSummary: "summary",
      gmDecision: "decision",
    };
    expect(() =>
      parseEncounterEvent({
        event: { ...basePayload, roll: 15 },
      }),
    ).toThrow(/campos inválidos/i);
    expect(() =>
      parseEncounterEvent({
        event: { ...basePayload, attitude: "hostile" },
      }),
    ).toThrow(/campos inválidos/i);
  });

  it("rejects required fields ausentes", () => {
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "gm-adjudicate-skill-check",
          participantId: "hero-1",
          skillId: "ACRO",
          resultSummary: "summary",
          gmDecision: "decision",
        },
      }),
    ).toThrow(/taskContext/i);
  });
});

describe("campaign NPC encounter input", () => {
  it("accepts a campaign reference only on a backed character draft", () => {
    const npc = {
      userId: "gm",
      characterId: "villain",
      npcCampaignId: "campaign",
    };
    expect(
      parseCreateEncounterInput({ title: "Session", participants: [npc] }),
    ).toEqual({
      title: "Session",
      participants: [npc],
    });
    expect(() =>
      parseCreateEncounterInput({
        title: "Session",
        participants: [
          {
            userId: "gm",
            label: "Villain",
            initiative: 2,
            npcCampaignId: "campaign",
          },
        ],
      }),
    ).toThrow(/NPC exige uma ficha/);
    expect(() =>
      parseCreateEncounterInput({
        title: "Session",
        participants: [{ ...npc, npcCampaignId: "other/path" }],
      }),
    ).toThrow(/campanha do NPC inválida/);
  });
});

describe("Weaken Concentration commands", () => {
  const event = {
    type: "manage-weaken-concentration", participantId: "actor",
    concentrationId: "snapshot", turnKey: "2:actor", mode: "maintain",
  };
  it("parses only a request to maintain or end a server-known effect", () => {
    expect(parseEncounterEvent({ event })).toEqual(event);
    expect(parseEncounterEvent({ event: { ...event, mode: "end" } })).toMatchObject({ mode: "end" });
    expect(() => parseEncounterEvent({ event: { ...event, powerId: "fabricated" } })).toThrow();
    expect(() => parseEncounterEvent({ event: { ...event, mode: "activate" } })).toThrow();
    expect(() => parseEncounterEvent({ event: { ...event, mode: "reactivate" } })).toThrow();
    expect(parseEncounterEvent({ event: { ...event, type: "manage-nullify-concentration", mode: "reactivate" } }))
      .toMatchObject({ type: "manage-nullify-concentration", mode: "reactivate" });
  });
});

describe("elevated Cloud turn review", () => {
  const row = { scheduleId: "cloud-record", targetZ: -5, solidBarrier: false };
  const event = { type: "advance-turn", cloudReview: { expectedVersion: 4, rows: [row] } };
  it("accepts integer Z and explicit barriers without changing legacy advances", () => {
    expect(parseEncounterEvent({ event })).toEqual(event);
    expect(parseEncounterEvent({ event: { type: "advance-turn" } })).toEqual({ type: "advance-turn" });
  });
  it("rejects duplicates, computed dimensions and fractional heights", () => {
    for (const rows of [[row, row], [{ ...row, targetZ: 2.5 }], [{ ...row, radiusFeet: 80 }]]) {
      expect(() => parseEncounterEvent({ event: { ...event, cloudReview: { expectedVersion: 4, rows } } })).toThrow();
    }
  });
});

it("parses a versioned Variable plan without accepting caller costs, injected abilities or repeated IDs", () => {
  const event = { type: "manage-scene-variable", participantId: "actor", powerId: "pool",
    expectedVersion: 4, operation: "configure", choices: ["FOR:2", "AGI:1"] };
  expect(parseEncounterEvent({ event })).toEqual(event);
  expect(() => parseEncounterEvent({ event: { ...event, cost: 0 } })).toThrow();
  expect(() => parseEncounterEvent({ event: { ...event, choices: ["FOR:2", "FOR:2"] } })).toThrow();
  expect(() => parseEncounterEvent({ event: { ...event, choices: ["FOR:20"] } })).toThrow();
});

it("keeps Summon template, initiative and budget off the caller wire", () => {
  const event = { type: "manage-scene-summon", participantId: "actor", powerId: "summon", expectedVersion: 4, operation: "activate" };
  expect(parseEncounterEvent({ event })).toEqual(event);
  expect(() => parseEncounterEvent({ event: { ...event, templateId: "forged", initiative: 90 } })).toThrow();
  expect(parseEncounterEvent({ event: { ...event, operation: "order", task: "stay" } }))
    .toMatchObject({ operation: "order", task: "stay" });
  expect(() => parseEncounterEvent({ event: { ...event, operation: "confirm-recovery", confirmed: false } })).toThrow();
  expect(parseEncounterEvent({ event: { ...event, operation: "confirm-recovery", confirmed: true } }))
    .toMatchObject({ operation: "confirm-recovery", confirmed: true });
});

describe("tabletop setup", () => {
  it("accepts creating a map with only its title while preserving the legacy participant requirement", () => {
    expect(parseCreateEncounterInput({ title: "  A mesa  ", tabletop: true, participants: [] }))
      .toEqual({ title: "A mesa", tabletop: true, participants: [] });
    expect(() => parseCreateEncounterInput({ title: "Old", participants: [] })).toThrow();
    expect(() => parseCreateEncounterInput({ title: "x".repeat(121), tabletop: true, participants: [] })).toThrow();
  });

  it("allows starting a regular round without a surprise payload", () => {
    expect(parseEncounterEvent({ event: { type: "start-encounter" } }))
      .toEqual({ type: "start-encounter" });
    expect(() => parseEncounterEvent({ event: { type: "start-encounter", unrelated: true } })).toThrow();
  });
});
