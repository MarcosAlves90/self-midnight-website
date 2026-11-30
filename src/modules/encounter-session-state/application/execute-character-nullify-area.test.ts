import { replayEncounterEventJournal } from "@/modules/encounter-state/domain/encounter-event-journal";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import type { Modifier, Power } from "@/modules/powers";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import {
  executeCharacterNullifyArea,
  listCharacterNullifyAreaOptions,
} from "./execute-character-nullify-area";

const areaModifier: Modifier = {
  id: "area",
  name: "Área",
  type: "extra",
  costPerRank: 1,
  description: "",
};

const unsupportedModifier: Modifier = {
  id: "seletivo",
  name: "Seletivo",
  type: "extra",
  costPerRank: 1,
  description: "",
};

const innateModifier: Modifier = {
  id: "inato",
  name: "Inato",
  type: "extra",
  costPerRank: 1,
  description: "",
};

function effect(
  id: string,
  category: Power["effects"][number]["category"] = "defesa",
) {
  return {
    id,
    name: id,
    baseCost: 1,
    description: "",
    category,
    action: id === "nulificar" ? "padrao" : "nenhuma",
    range: id === "nulificar" ? "distancia" : "pessoal",
    duration: id === "nulificar" ? "instantaneo" : "continuo",
  } as const;
}

function power(
  id: string,
  effectId: string,
  descriptors: string[],
  rank = 5,
  modifiers: Power["modifiers"] = [],
): Power {
  return {
    id,
    name: id,
    rank,
    descriptors,
    modifiers,
    effects: [
      effect(effectId, effectId === "nulificar" ? "controle" : "defesa"),
    ],
  };
}

function areaPower(
  id = "area-nullify",
  descriptors = ["energia"],
  modifiers: Power["modifiers"] = [
    { id: "area-1", modifierId: "area", modifier: areaModifier },
  ],
): Power {
  return power(id, "nulificar", descriptors, 5, modifiers);
}

function areaPowerWithApplications(applications: number): Power {
  return areaPower(
    `area-nullify-${applications}`,
    ["energia"],
    [
      {
        id: `area-${applications}`,
        modifierId: "area",
        modifier: areaModifier,
        options: { rank: applications },
      },
    ],
  );
}

function perceptionAreaPower(
  id = "perception-nullify",
  sense: string | undefined = "visual",
): Power {
  return areaPower(
    id,
    ["energia"],
    [
      {
        id: `area-${id}`,
        modifierId: "area",
        modifier: areaModifier,
        options: {
          rank: 1,
          areaShape: "perception",
          ...(sense === undefined ? {} : { perceptionSense: sense }),
        },
      },
    ],
  );
}

function shapeableAreaPower(id = "shapeable-nullify", applications = 1): Power {
  return areaPower(
    id,
    ["energia"],
    [
      {
        id: `area-${id}`,
        modifierId: "area",
        modifier: areaModifier,
        options: { rank: applications, areaShape: "shapeable" },
      },
    ],
  );
}

function rangePerceptionAreaPower(
  id = "range-perception-nullify",
  sense = "visual",
  perceptionBlockMode?: "concealment" | "cover" | "invalid",
): Power {
  const base = areaPower(
    id,
    ["energia"],
    [
      {
        id: `area-${id}`,
        modifierId: "area",
        modifier: areaModifier,
        options: {
          rank: 1,
          areaShape: "burst",
          perceptionSense: sense,
          ...(perceptionBlockMode === undefined ? {} : { perceptionBlockMode }),
        },
      },
    ],
  );
  return {
    ...base,
    effects: base.effects.map((candidate) => ({
      ...candidate,
      range: "percepcao" as const,
    })),
  };
}

function character(
  id: string,
  powers: Power[],
  extraModifiers: Power["modifiers"] = [],
): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: [
      {
        id: "DES",
        name: "Destreza",
        abbreviation: "DES",
        color: "",
        value: 4,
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
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "",
        value: 0,
        type: "attribute",
      },
    ],
    skills: [],
    powers: powers.map((candidate) => ({
      ...candidate,
      modifiers: [...candidate.modifiers, ...extraModifiers],
    })),
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

function setup() {
  let encounter = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target-a", 10],
    ["target-b", 5],
  ] as const) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
      },
    }).state;
  }
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;

  let session = createSessionState();
  for (const id of ["actor", "target-a", "target-b"]) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return { encounter, session };
}

function positionedSetup() {
  let { encounter, session } = setup();
  for (const [participantId, position] of [
    ["actor", { x: 0, y: 0 }],
    ["target-a", { x: 30, y: 0 }],
    ["target-b", { x: 31, y: 0 }],
  ] as const) {
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId,
      position,
    }).state;
  }
  return { encounter, session };
}

function targetInputs() {
  return [
    {
      targetId: "target-a",
      targetPowerId: "barrier-a",
      targetEffectId: "protecao",
    },
    {
      targetId: "target-b",
      targetPowerId: "barrier-b",
      targetEffectId: "protecao",
    },
  ] as const;
}

function targetCharacters() {
  return {
    "target-a": character("target-a", [
      power("barrier-a", "protecao", ["energia"], 1),
    ]),
    "target-b": character("target-b", [
      power("barrier-b", "protecao", ["energia"], 1),
    ]),
  };
}

describe("character Nullify Area", () => {
  it("lists only isolated Area powers and exact compatible non-Innate target effects", () => {
    const options = listCharacterNullifyAreaOptions(
      character("actor", [
        areaPower(),
        areaPower(
          "unsupported",
          ["energia"],
          [
            { id: "area-1", modifierId: "area", modifier: areaModifier },
            {
              id: "selective-1",
              modifierId: "seletivo",
              modifier: unsupportedModifier,
            },
          ],
        ),
      ]),
      [
        {
          participantId: "target",
          label: "target",
          character: character("target", [
            power("barrier", "protecao", ["energia"], 1),
            power("magic", "protecao-magica", ["magia"], 1),
            power("innate", "protecao-inata", ["energia"], 1, [
              { id: "innate-1", modifierId: "inato", modifier: innateModifier },
            ]),
          ]),
        },
      ],
    );

    expect(options.attacks.map((attack) => attack.powerId)).toEqual([
      "area-nullify",
    ]);
    expect(options.targets).toHaveLength(1);
    expect(
      options.targets[0]?.effects.map((candidate) => candidate.powerId),
    ).toEqual(["barrier"]);
    expect(options.targets[0]?.effects[0]?.compatiblePowerIds).toEqual([
      "area-nullify",
    ]);
    expect(options.attacks[0]?.areaShape).toBe("burst");
  });

  it("derives the canonical Burst area distance from configured Area applications", () => {
    const options = listCharacterNullifyAreaOptions(
      character("actor", [
        areaPowerWithApplications(1),
        areaPowerWithApplications(2),
        areaPowerWithApplications(3),
      ]),
    );
    const byPowerId = new Map(
      options.attacks.map((attack) => [attack.powerId, attack]),
    );

    expect(byPowerId.get("area-nullify-1")).toMatchObject({
      areaDistanceRank: 0,
      areaDistanceFeet: 30,
      areaRadiusFeet: 30,
    });
    expect(byPowerId.get("area-nullify-2")).toMatchObject({
      areaDistanceRank: 1,
      areaDistanceFeet: 60,
      areaRadiusFeet: 60,
    });
    expect(byPowerId.get("area-nullify-3")).toMatchObject({
      areaDistanceRank: 2,
      areaDistanceFeet: 120,
      areaRadiusFeet: 120,
    });
  });

  it("exposes configured Line shape and server-derived dimensions", () => {
    const linePower = areaPower(
      "line-nullify",
      ["energia"],
      [
        {
          id: "area-line-2",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 2, areaShape: "line" },
        },
      ],
    );
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [linePower]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "line",
      areaWidthFeet: 6,
      areaLengthFeet: 60,
      areaDistanceRank: 1,
      areaDistanceFeet: 60,
      rangeFeet: 125,
    });
    expect(attack?.areaRadiusFeet).toBeUndefined();
  });

  it("exposes configured Cone shape and server-derived planar dimensions", () => {
    const conePower = areaPower(
      "cone-nullify",
      ["energia"],
      [
        {
          id: "area-cone-2",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 2, areaShape: "cone" },
        },
      ],
    );
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [conePower]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "cone",
      areaWidthFeet: 120,
      areaLengthFeet: 120,
      areaDistanceRank: 1,
      areaDistanceFeet: 120,
      rangeFeet: 125,
    });
    expect(attack?.areaRadiusFeet).toBeUndefined();
  });

  it("exposes configured Cylinder shape and server-derived planar radius", () => {
    const cylinderPower = areaPower(
      "cylinder-nullify",
      ["energia"],
      [
        {
          id: "area-cylinder-2",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 2, areaShape: "cylinder" },
        },
      ],
    );
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [cylinderPower]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "cylinder",
      areaRadiusFeet: 60,
      areaDistanceRank: 1,
      areaDistanceFeet: 60,
      rangeFeet: 125,
    });
    expect(attack?.areaWidthFeet).toBeUndefined();
    expect(attack?.areaLengthFeet).toBeUndefined();
  });

  it("exposes configured Cloud shape, canonical radius, and one-round linger metadata", () => {
    const cloudPower = areaPower(
      "cloud-nullify",
      ["energia"],
      [
        {
          id: "area-cloud-1",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 1, areaShape: "cloud" },
        },
      ],
    );
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [cloudPower]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "cloud",
      areaRadiusFeet: 15,
      areaDistanceRank: -1,
      areaDistanceFeet: 15,
      rangeFeet: 125,
      lingerRounds: 1,
    });
  });

  it("exposes configured Shape Perception sense without fabricating dimensions", () => {
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [perceptionAreaPower()]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "perception",
      perceptionSense: "visual",
      rangeFeet: 125,
    });
    expect(attack?.areaRadiusFeet).toBeUndefined();
    expect(attack?.areaDistanceRank).toBeUndefined();
    expect(attack?.areaDistanceFeet).toBeUndefined();
  });

  it("does not list Shape Perception without an authorized configured sense", () => {
    const options = listCharacterNullifyAreaOptions(
      character("actor", [perceptionAreaPower("missing-sense", "")]),
    );

    expect(options.attacks).toHaveLength(0);
  });

  it("exposes Shapeable as the canonical 30-cubic-foot base volume", () => {
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [shapeableAreaPower()]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "shapeable",
      volumeCubicFeet: 30,
      rangeFeet: 125,
    });
    expect(attack?.areaDistanceRank).toBeUndefined();
    expect(attack?.areaDistanceFeet).toBeUndefined();
  });

  it("rejects Shapeable Area applications beyond the canonical base volume", () => {
    expect(
      listCharacterNullifyAreaOptions(
        character("actor", [shapeableAreaPower("shapeable-rank-2", 2)]),
      ).attacks,
    ).toHaveLength(0);
  });

  it("exposes Range Perception Burst without inventing a finite range", () => {
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [rangePerceptionAreaPower()]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "burst",
      range: "perception",
      perceptionSense: "visual",
      areaDistanceRank: 0,
      areaDistanceFeet: 30,
      areaRadiusFeet: 30,
    });
    expect(attack?.rangeFeet).toBeUndefined();
  });

  it("places Range Perception Burst at any distance and skips Dodge", () => {
    let { encounter, session } = setup();
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 1000, y: 0 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 1061, y: 0 },
    }).state;
    const roller = vi.fn(() => 14);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "range-perception-nullify",
        effectId: "nulificar",
        geometry: { shape: "burst", origin: { x: 1000, y: 0 } },
        perception: {
          sense: "visual",
          originPerceived: true,
          targetEvidence: targetInputs().map((target) => ({
            targetId: target.targetId,
            sense: "visual",
            targetPointPerceived: true as const,
          })),
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [rangePerceptionAreaPower()]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.geometry).toMatchObject({
      shape: "burst",
      range: "perception",
      perceptionSense: "visual",
      origin: { x: 1000, y: 0 },
      radiusFeet: 30,
    });
    expect(result.summary.geometry).not.toHaveProperty("rangeFeet");
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
    expect(result.summary.targets[0]?.dodge).toBeUndefined();
    expect(roller).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("excludes a Range Perception target blocked for the configured sense", () => {
    let { encounter, session } = positionedSetup();
    encounter = applyEncounterEvent(encounter, {
      type: "add-perception-blocker",
      participantId: "target-a",
      sense: "visual",
    } as unknown as import("@/modules/encounter-state").EncounterEvent).state;
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(15);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "range-perception-nullify",
        effectId: "nulificar",
        geometry: { shape: "burst", origin: { x: 0, y: 0 } },
        perception: {
          sense: "visual",
          originPerceived: true,
          targetEvidence: targetInputs().map((target) => ({
            targetId: target.targetId,
            sense: "visual",
            targetPointPerceived: true as const,
          })),
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [rangePerceptionAreaPower()]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "not-selected",
      "not-selected",
    ]);
    expect(
      result.summary.targets.every((target) => target.dodge === undefined),
    ).toBe(true);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("uses server-derived cover mode, ignores concealment and blocks total cover", () => {
    let { encounter, session } = positionedSetup();
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 20, y: 0 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 20, y: 10 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-perception-blocker",
      participantId: "target-a",
      sense: "visual",
    } as unknown as import("@/modules/encounter-state").EncounterEvent).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "total-cover-a",
        start: { x: 10, y: -1 },
        end: { x: 10, y: 1 },
      },
    }).state;
    const roller = vi.fn(() => 20);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "range-perception-cover-nullify",
        effectId: "nulificar",
        geometry: { shape: "burst", origin: { x: 0, y: 0 } },
        perception: {
          sense: "visual",
          originPerceived: true,
          targetEvidence: targetInputs().map((target) => ({
            targetId: target.targetId,
            sense: "visual",
            targetPointPerceived: true as const,
          })),
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [
          rangePerceptionAreaPower(
            "range-perception-cover-nullify",
            "visual",
            "cover",
          ),
        ]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.geometry).toMatchObject({
      shape: "burst",
      range: "perception",
      perceptionSense: "visual",
      perceptionBlockMode: "cover",
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "not-selected",
      "nullified",
    ]);
    expect(result.summary.targets[0]?.dodge).toBeUndefined();
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("defaults Range Perception to concealment and rejects an invalid blocking mode", () => {
    expect(
      listCharacterNullifyAreaOptions(
        character("actor", [rangePerceptionAreaPower()]),
      ).attacks[0],
    ).toMatchObject({ perceptionBlockMode: "concealment" });

    expect(() =>
      listCharacterNullifyAreaOptions(
        character("actor", [
          rangePerceptionAreaPower(
            "range-perception-invalid-nullify",
            "visual",
            "invalid",
          ),
        ]),
      ),
    ).toThrow(/blocking mode|perceptionBlockMode|bloqueio/i);
  });

  it("rejects mismatched Range Perception evidence before rolling or spending action", () => {
    const { encounter, session } = positionedSetup();
    const roller = vi.fn(() => 20);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "range-perception-nullify",
          effectId: "nulificar",
          geometry: { shape: "burst", origin: { x: 0, y: 0 } },
          perception: {
            sense: "auditory",
            originPerceived: true,
            targetEvidence: targetInputs().map((target) => ({
              targetId: target.targetId,
              sense: "auditory",
              targetPointPerceived: true as const,
            })),
          },
          targets: targetInputs(),
          actorCharacter: character("actor", [rangePerceptionAreaPower()]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/evidence|sense/i);
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("selects only Shapeable ground-level cells and preserves shared resolution", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 1, y: 0 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 2, y: 0 },
    }).state;
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "shapeable-nullify",
        effectId: "nulificar",
        geometry: {
          shape: "shapeable",
          origin: { x: 0, y: 0 },
          cells: [
            { x: 0, y: 0, z: 0 },
            { x: 1, y: 0, z: 0 },
          ],
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [shapeableAreaPower()]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.targetIds).toEqual(["target-a", "target-b"]);
    expect(result.summary.geometry).toEqual({
      shape: "shapeable",
      projection: "ground-level",
      origin: { x: 0, y: 0 },
      cells: [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
      ],
      volumeCubicFeet: 30,
      cellCount: 2,
      rangeFeet: 125,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("checks confirmed Shapeable occupation and replays the exact selected targets", () => {
    const { encounter: original, session } = positionedSetup();
    const encounter = ["target-a", "target-b"].reduce((state, participantId) =>
      applyEncounterEvent(state, { type: "set-position", participantId, position: { x: 1, y: 0 } }).state,
      original,
    );
    const cells = [6, 7, 8, 9].map((z) => ({ x: 1, y: 0, z }));
    const elevation = {
      mode: "elevated-v1" as const, expectedVersion: 1, actorZ: 0, originZ: 6,
      targets: [
        { participantId: "target-a", z: 6, solidBarrier: false, size: "average" as const, occupiedCells: cells },
        { participantId: "target-b", z: 6, solidBarrier: false, size: "average" as const, occupiedCells: cells.slice(0, 3) },
      ],
    };
    const request = {
      actorId: "actor", effectId: "nulificar", powerId: "shapeable-nullify",
      targets: targetInputs(), actorCharacter: character("actor", [shapeableAreaPower()]),
      targetCharacters: targetCharacters(),
      geometry: { shape: "shapeable" as const, origin: { x: 1, y: 0 }, cells, elevation },
    };
    const output = executeCharacterNullifyArea(encounter, session, request, () => 20);
    expect(output.summary.geometry).toMatchObject({ shape: "shapeable", projection: "elevated-v1", cellCount: 4 });
    expect(output.summary.targets.map(({ outcome }) => outcome)).toEqual(["nullified", "not-selected"]);
    const receipt = output.encounter.lastElevatedArea!;
    expect(receipt).toMatchObject({ shape: "shapeable", cells, elevation, selectedTargetIds: ["target-a"] });
    const replayed = replayEncounterEventJournal({ version: 1, records: [{
      eventId: "shapeable", recordedAt: 2, revision: 1, source: "server",
      event: { type: "record-elevated-area", receipt },
    }] }, encounter);
    expect(replayed.lastElevatedArea).toEqual(receipt);
    expect(replayed.lastElevatedArea).not.toBe(receipt);
    const roll = vi.fn(() => 20);
    expect(() => executeCharacterNullifyArea(encounter, session, {
      ...request,
      geometry: { ...request.geometry, elevation: { ...elevation, targets: [
        { ...elevation.targets[0]!, occupiedCells: cells.slice(1) }, elevation.targets[1]!,
      ] } },
    }, roll)).toThrow(/posição atual/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects disconnected Shapeable geometry before rolling or spending action", () => {
    const { encounter, session } = positionedSetup();
    const roller = vi.fn(() => 20);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "shapeable-nullify",
          effectId: "nulificar",
          geometry: {
            shape: "shapeable",
            origin: { x: 0, y: 0 },
            cells: [
              { x: 0, y: 0, z: 0 },
              { x: 2, y: 0, z: 0 },
            ],
          },
          targets: targetInputs(),
          actorCharacter: character("actor", [shapeableAreaPower()]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/connected|contiguous/i);
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("uses explicit Shape Perception evidence and does not require target positions", () => {
    const { encounter: initialEncounter, session } = setup();
    const encounter = applyEncounterEvent(initialEncounter, {
      type: "set-position",
      participantId: "actor",
      position: { x: 0, y: 0 },
    }).state;
    const roller = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "perception-nullify",
        effectId: "nulificar",
        geometry: {
          shape: "perception",
          origin: { x: 30, y: 0 },
          evidence: [
            {
              targetId: "target-a",
              sense: "visual",
              targetPointPerceived: true,
            },
            { targetId: "target-b", sense: "visual", targetPointPerceived: false },
          ],
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [perceptionAreaPower()]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.targetIds).toEqual(["target-a", "target-b"]);
    expect(result.summary.geometry).toEqual({
      shape: "perception",
      sense: "visual",
      origin: { x: 30, y: 0 },
      rangeFeet: 125,
    });
    expect(result.summary.targets[0]?.dodge?.outcome).toBe("failed");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(encounter.participants["target-a"]?.position).toBeUndefined();
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("rejects Shape Perception evidence with the wrong sense before rolling or spending action", () => {
    const { encounter: initialEncounter, session } = setup();
    const encounter = applyEncounterEvent(initialEncounter, {
      type: "set-position",
      participantId: "actor",
      position: { x: 0, y: 0 },
    }).state;
    const roller = vi.fn(() => 20);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "perception-nullify",
          effectId: "nulificar",
          geometry: {
            shape: "perception",
            origin: { x: 0, y: 0 },
            evidence: [
              {
                targetId: "target-a",
                sense: "auditory",
                targetPointPerceived: true,
              },
            ],
          },
          targets: [targetInputs()[0]!],
          actorCharacter: character("actor", [perceptionAreaPower()]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/sense|sentido/i);
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("suppresses only Shape Perception targets blocked for the configured sense", () => {
    const { encounter: initialEncounter, session } = setup();
    let encounter = applyEncounterEvent(initialEncounter, {
      type: "add-perception-blocker",
      participantId: "target-a",
      sense: "visual",
    } as unknown as import("@/modules/encounter-state").EncounterEvent).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "actor",
      position: { x: 0, y: 0 },
    }).state;
    const roller = vi.fn(() => 20);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "perception-nullify",
        effectId: "nulificar",
        geometry: {
          shape: "perception",
          origin: { x: 30, y: 0 },
          evidence: [
            {
              targetId: "target-a",
              sense: "visual",
              targetPointPerceived: true,
            },
            {
              targetId: "target-b",
              sense: "visual",
              targetPointPerceived: true,
            },
          ],
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [perceptionAreaPower()]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "not-selected",
      "unaffected",
    ]);
    expect(result.summary.targets[0]?.dodge).toBeUndefined();
    expect(result.summary.targets[1]?.dodge?.outcome).toBe("dodged");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("handles a mixed Shape Perception witness without Dodge for the unavailable target", () => {
    const { encounter: initialEncounter, session } = setup();
    const encounter = applyEncounterEvent(initialEncounter, {
      type: "set-position", participantId: "actor", position: { x: 0, y: 0 },
    }).state;
    const rolled = vi.fn(() => 20);
    const output = executeCharacterNullifyArea(encounter, session, {
      actorId: "actor", powerId: "perception-nullify", effectId: "nulificar",
      geometry: { shape: "perception", origin: { x: 30, y: 0 }, evidence: [
        { targetId: "target-a", sense: "visual", targetPointPerceived: false },
        { targetId: "target-b", sense: "visual", targetPointPerceived: true },
      ] },
      targets: targetInputs(), actorCharacter: character("actor", [perceptionAreaPower()]),
      targetCharacters: targetCharacters(),
    }, rolled);
    expect(output.summary.targets.map((row) => row.outcome)).toEqual(["not-selected", "unaffected"]);
    expect(output.summary.targets[0]?.dodge).toBeUndefined();
    expect(output.summary.targets[1]?.dodge?.outcome).toBe("dodged");
    const receipt = output.encounter.lastPerceptionArea!;
    expect(receipt.targets).toEqual([
      { targetId: "target-a", couldPerceive: false, outcome: "not-selected" },
      { targetId: "target-b", couldPerceive: true, outcome: "unaffected",
        dodge: expect.objectContaining({ outcome: "dodged" }) },
    ]);
    const replayed = replayEncounterEventJournal({ version: 1, records: [{
      eventId: "shape-perception", recordedAt: 3, revision: 1, source: "server",
      event: { type: "record-perception-area", receipt },
    }] }, encounter);
    expect(replayed.lastPerceptionArea).toEqual(receipt);
    expect(replayed.lastPerceptionArea).not.toBe(receipt);
    expect(rolled).toHaveBeenCalledTimes(2);
  });

  it("uses the server-derived planar Cone projection for target membership", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 30, y: 15 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 30, y: 16 },
    }).state;
    const conePower = areaPower(
      "cone-nullify",
      ["energia"],
      [
        {
          id: "area-cone",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 1, areaShape: "cone" },
        },
      ],
    );
    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "cone-nullify",
        effectId: "nulificar",
        geometry: {
          shape: "cone",
          origin: { x: 0, y: 0 },
          direction: { x: 1, y: 0 },
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [conePower]),
        targetCharacters: targetCharacters(),
      },
      vi.fn(() => 20),
    );

    expect(result.summary.geometry).toMatchObject({
      shape: "cone",
      projection: "planar",
      widthFeet: 60,
      lengthFeet: 60,
      areaDistanceRank: 0,
      areaDistanceFeet: 60,
      rangeFeet: 125,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
  });

  it("uses the server-derived planar Cylinder projection for target membership", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 60, y: 0 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 61, y: 0 },
    }).state;
    const cylinderPower = areaPower(
      "cylinder-nullify",
      ["energia"],
      [
        {
          id: "area-cylinder",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 2, areaShape: "cylinder" },
        },
      ],
    );
    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "cylinder-nullify",
        effectId: "nulificar",
        geometry: {
          shape: "cylinder",
          origin: { x: 0, y: 0 },
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [cylinderPower]),
        targetCharacters: targetCharacters(),
      },
      vi.fn(() => 20),
    );

    expect(result.summary.geometry).toMatchObject({
      shape: "cylinder",
      projection: "planar",
      origin: { x: 0, y: 0 },
      radiusFeet: 60,
      areaDistanceRank: 1,
      areaDistanceFeet: 60,
      rangeFeet: 125,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
  });

  it("uses signed heights in an opted-in Cylinder and leaves unchanged planar targeting for the same XY", () => {
    const { encounter: original, session } = positionedSetup();
    const encounter = applyEncounterEvent(
      applyEncounterEvent(original, {
        type: "set-position",
        participantId: "target-a",
        position: { x: 30, y: 0 },
      }).state,
      {
        type: "set-position",
        participantId: "target-b",
        position: { x: 30, y: 0 },
      },
    ).state;
    const request = {
      actorId: "actor",
      effectId: "nulificar",
      powerId: "cylinder-nullify",
      targets: targetInputs(),
      actorCharacter: character("actor", [
        areaPower(
          "cylinder-nullify",
          ["energia"],
          [
            {
              id: "cylinder",
              modifierId: "area",
              modifier: areaModifier,
              options: { rank: 1, areaShape: "cylinder" },
            },
          ],
        ),
      ]),
      targetCharacters: targetCharacters(),
    };
    const origin = { x: 0, y: 0 };
    const targets = [
      { participantId: "target-a", z: 20, solidBarrier: false },
      { participantId: "target-b", z: 21, solidBarrier: false },
    ];
    const elevation = {
      mode: "elevated-v1" as const,
      expectedVersion: 2,
      actorZ: -10,
      originZ: -10,
      targets,
    };
    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        ...request,
        geometry: { shape: "cylinder", origin, elevation },
      },
      vi.fn(() => 20),
    );
    expect(result.summary.geometry).toMatchObject({
      shape: "cylinder",
      projection: "elevated-v1",
      radiusFeet: 30,
      heightFeet: 30,
      elevation,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
    const old = executeCharacterNullifyArea(
      encounter,
      session,
      {
        ...request,
        geometry: { shape: "cylinder", origin },
      },
      vi.fn(() => 20),
    );
    expect(old.summary.geometry).toMatchObject({ projection: "planar" });
    expect(old.summary.geometry).not.toHaveProperty("elevation");
    expect(old.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "nullified",
    ]);

    const manual = executeCharacterNullifyArea(
      encounter,
      session,
      {
        ...request,
        geometry: {
          shape: "cylinder",
          origin,
          elevation: {
            ...elevation,
            targets: [
              { ...targets[0]!, solidBarrier: true },
              { ...targets[1]!, z: 20 },
            ],
          },
        },
      },
      vi.fn(() => 20),
    );
    expect(manual.summary.targets.map((target) => target.outcome)).toEqual([
      "not-selected",
      "nullified",
    ]);

    const roller = vi.fn(() => 20);
    for (const invalid of [
      { ...elevation, actorZ: 116 },
      { ...elevation, targets: targets.slice(0, 1) },
      { ...elevation, targets: [targets[0]!, { ...targets[1]!, z: 0.25 }] },
      { ...elevation, targets: [targets[0]!, targets[0]!] },
      {
        ...elevation,
        targets: [targets[0]!, { ...targets[1]!, participantId: "foreign" }],
      },
    ])
      expect(() =>
        executeCharacterNullifyArea(
          encounter,
          session,
          {
            ...request,
            geometry: { shape: "cylinder", origin, elevation: invalid },
          },
          roller,
        ),
      ).toThrow();
    expect(roller).not.toHaveBeenCalled();
  });

  it("projects confirmed Line and Cone at derived dimensions and preserves the replay receipt", () => {
    const { encounter: original, session } = positionedSetup();
    const origin = { x: 0, y: 0 };
    const direction = { x: 1, y: 0 };
    const encounter = ["target-a", "target-b"].reduce((state, participantId) =>
      applyEncounterEvent(state, { type: "set-position", participantId, position: { x: 30, y: 0 } }).state,
      original,
    );
    for (const shape of ["line", "cone"] as const) {
      const height = shape === "line" ? 3 : 15;
      const elevation = {
        mode: "elevated-v1" as const, expectedVersion: 1, actorZ: 0, originZ: 0,
        ...(shape === "cone" ? { groundSurface: true } : {}),
        targets: [
          { participantId: "target-a", z: height, solidBarrier: false },
          { participantId: "target-b", z: height + 1, solidBarrier: false },
        ],
      };
      const powerId = shape + "-elevated-nullify";
      const result = executeCharacterNullifyArea(encounter, session, {
        actorId: "actor", effectId: "nulificar", powerId, targets: targetInputs(),
        actorCharacter: character("actor", [areaPower(powerId, ["energia"], [{
          id: shape, modifierId: "area", modifier: areaModifier, options: { rank: 1, areaShape: shape },
        }])]),
        targetCharacters: targetCharacters(), geometry: { shape, origin, direction, elevation },
      }, vi.fn(() => 20));
      expect(result.summary.geometry).toMatchObject({ shape, projection: "elevated-v1", elevation });
      expect(result.summary.targets.map(({ outcome }) => outcome)).toEqual(["nullified", "not-selected"]);
      const receipt = result.encounter.lastElevatedArea!;
      expect(receipt).toMatchObject({
        shape, origin, direction, elevation, selectedTargetIds: ["target-a"],
      });
      const journal = { version: 1 as const, records: [{
        eventId: "directed-elevation", recordedAt: 1, revision: 1, source: "server" as const,
        event: { type: "record-elevated-area" as const, receipt },
      }] };
      expect(replayEncounterEventJournal(journal, encounter).lastElevatedArea).toEqual(receipt);
    }
  });

  it("uses the same 3D Cloud volume for the cast and a later review at current heights", () => {
    const setup = positionedSetup();
    const encounter = ["target-a", "target-b"].reduce((state, participantId) =>
      applyEncounterEvent(state, { type: "set-position", participantId, position: { x: 12, y: 0 } }).state,
      setup.encounter);
    const power = areaPower("height-cloud", ["energia"], [{
      id: "area-height", modifierId: "area", modifier: areaModifier,
      options: { rank: 1, areaShape: "cloud" },
    }]);
    const result = executeCharacterNullifyArea(encounter, setup.session, {
      actorId: "actor", powerId: power.id, effectId: "nulificar",
      geometry: { shape: "cloud", origin: { x: 0, y: 0 }, elevation: {
        mode: "elevated-v1", expectedVersion: 1, actorZ: 0, originZ: 0, groundSurface: true,
        targets: [
          { participantId: "target-a", z: 9, solidBarrier: false },
          { participantId: "target-b", z: -9, solidBarrier: false },
        ],
      } },
      targets: targetInputs(), actorCharacter: character("actor", [power]), targetCharacters: targetCharacters(),
    }, () => 10);
    expect(result.summary.geometry).toMatchObject({ shape: "cloud", projection: "elevated-v1" });
    const receipt = result.encounter.lastElevatedArea;
    expect(receipt).toMatchObject({ shape: "cloud", radiusFeet: 15, selectedTargetIds: ["target-a"] });
    if (!receipt) throw new Error("missing elevated area audit receipt");
    const replayed = replayEncounterEventJournal({ version: 1, records: [{
      eventId: "elevation", recordedAt: 1, revision: 1, source: "server",
      event: { type: "record-elevated-area", receipt },
    }] }, encounter);
    expect(replayed.lastElevatedArea).toEqual(receipt);
    expect(replayed.lastElevatedArea).not.toBe(receipt);
    expect(result.summary.targets[0]?.outcome).not.toBe("not-selected");
    expect(result.summary.targets[1]?.outcome).toBe("not-selected");
    expect(result.encounter.cloudAreaSchedule?.pending).toHaveLength(2);
    expect(result.encounter.cloudAreaSchedule?.pending[0]?.elevation).toEqual({ originZ: 0, groundSurface: true });
    let current = { encounter: JSON.parse(JSON.stringify(result.encounter)) as typeof result.encounter, session: result.session };
    for (let i = 0; i < 3; i++) current = advanceEncounterTurn(current.encounter, current.session);
    expect(current.encounter).toMatchObject({ round: 2, activeParticipantId: "actor" });
    const seed = current.encounter.cloudAreaSchedule?.pending;
    if (!seed?.[0] || !seed[1]) throw new Error("missing Cloud schedules");
    let roll = vi.fn(() => 5);
    expect(() => advanceEncounterTurn(current.encounter, current.session, { rollCloudArea: roll })).toThrow(/mestre deve confirmar/);
    expect(roll).not.toHaveBeenCalled();
    expect(() => advanceEncounterTurn(current.encounter, current.session, {
      cloudReview: { expectedVersion: 1, rows: [{ scheduleId: seed[1].id, targetZ: 9, solidBarrier: false }] },
    })).toThrow(/mestre deve confirmar/);
    const outside = advanceEncounterTurn(current.encounter, current.session, {
      cloudReview: { expectedVersion: 1, rows: [{ scheduleId: seed[0].id, targetZ: 10, solidBarrier: false }] },
      rollCloudArea: roll,
    });
    expect(outside.cloudAreaResolutions[0]).toMatchObject({ selected: false, elevation: { targetZ: 10, originZ: 0 } });
    expect(roll).not.toHaveBeenCalled();
    const blocked = advanceEncounterTurn(outside.encounter, outside.session, {
      cloudReview: { expectedVersion: 1, rows: [{ scheduleId: seed[1].id, targetZ: 9, solidBarrier: true }] },
      rollCloudArea: roll,
    });
    expect(blocked.cloudAreaResolutions[0]).toMatchObject({ selected: false, elevation: { targetZ: 9, solidBarrier: true } });
    expect(roll).not.toHaveBeenCalled();
    roll = vi.fn(() => 5);
    const inside = advanceEncounterTurn(outside.encounter, outside.session, {
      cloudReview: { expectedVersion: 1, rows: [{ scheduleId: seed[1].id, targetZ: 9, solidBarrier: false }] },
      rollCloudArea: roll,
    });
    expect(inside.cloudAreaResolutions[0]).toMatchObject({ selected: true, elevation: { targetZ: 9, solidBarrier: false } });
    expect(roll).toHaveBeenCalled();
    expect(inside.encounter.cloudAreaSchedule?.pending).toEqual([]);
  });

  it("persists one Cloud re-evaluation per activation target", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 15, y: 0 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 16, y: 0 },
    }).state;
    const cloudPower = areaPower(
      "cloud-nullify",
      ["energia"],
      [
        {
          id: "area-cloud-1",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 1, areaShape: "cloud" },
        },
      ],
    );

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "cloud-nullify",
        effectId: "nulificar",
        geometry: { shape: "cloud", origin: { x: 0, y: 0 } },
        targets: targetInputs(),
        actorCharacter: character("actor", [cloudPower]),
        targetCharacters: targetCharacters(),
      },
      vi.fn(() => 20),
    );

    expect(result.summary.geometry).toMatchObject({
      shape: "cloud",
      projection: "planar",
      radiusFeet: 15,
      areaDistanceRank: -1,
      areaDistanceFeet: 15,
      rangeFeet: 125,
      lingerRounds: 1,
    });
    expect(result.encounter.cloudAreaSchedule?.pending).toHaveLength(2);
    expect(
      result.encounter.cloudAreaSchedule?.pending.map(
        (schedule) => schedule.dueTurnKey,
      ),
    ).toEqual(["2:target-a", "2:target-b"]);
  });

  it("keeps a planar Cylinder target unselected when its line of effect is blocked", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 60, y: 0 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 0, y: 30 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "cylinder-wall",
        start: { x: -10, y: 15 },
        end: { x: 10, y: 15 },
      },
    }).state;
    const cylinderPower = areaPower(
      "cylinder-nullify",
      ["energia"],
      [
        {
          id: "area-cylinder",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 2, areaShape: "cylinder" },
        },
      ],
    );
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "cylinder-nullify",
        effectId: "nulificar",
        geometry: { shape: "cylinder", origin: { x: 0, y: 0 } },
        targets: targetInputs(),
        actorCharacter: character("actor", [cylinderPower]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
    expect(result.summary.targets[1]?.dodge).toBeUndefined();
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("reallocates purchased Area applications between Line width and length", () => {
    const linePower = areaPower(
      "line-nullify-wide",
      ["energia"],
      [
        {
          id: "area-line-3",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 3, areaShape: "line", widthRank: 1 },
        },
      ],
    );
    const attack = listCharacterNullifyAreaOptions(
      character("actor", [linePower]),
    ).attacks[0];

    expect(attack).toMatchObject({
      areaShape: "line",
      areaWidthRank: 1,
      areaLengthRank: 1,
      areaWidthFeet: 12,
      areaLengthFeet: 60,
      areaDistanceRank: 1,
      areaDistanceFeet: 60,
    });
  });

  it("uses the server-derived Line width allocation for target membership", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-a",
      position: { x: 30, y: 6 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 30, y: 7 },
    }).state;
    const linePower = areaPower(
      "line-nullify-wide",
      ["energia"],
      [
        {
          id: "area-line-2",
          modifierId: "area",
          modifier: areaModifier,
          options: { rank: 2, areaShape: "line", widthRank: 1 },
        },
      ],
    );
    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "line-nullify-wide",
        effectId: "nulificar",
        geometry: {
          shape: "line",
          origin: { x: 0, y: 0 },
          direction: { x: 1, y: 0 },
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [linePower]),
        targetCharacters: targetCharacters(),
      },
      vi.fn(() => 20),
    );

    expect(result.summary.geometry).toMatchObject({
      shape: "line",
      widthRank: 1,
      lengthRank: 0,
      widthFeet: 12,
      lengthFeet: 30,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
  });

  it("uses extra Area distance as the effective inclusive Burst radius", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    const encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 120, y: 0 },
    }).state;
    const actorCharacter = character("actor", [areaPowerWithApplications(3)]);
    const targets = targetCharacters();
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "area-nullify-3",
        effectId: "nulificar",
        geometry: { shape: "burst", origin: { x: 0, y: 0 } },
        targets: targetInputs(),
        actorCharacter,
        targetCharacters: targets,
      },
      roller,
    );

    expect(result.summary.geometry).toMatchObject({
      radiusFeet: 120,
      areaDistanceRank: 2,
      areaDistanceFeet: 120,
      rangeFeet: 125,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "nullified",
    ]);
    expect(roller).toHaveBeenCalledTimes(5);
  });

  it("uses one shared power check and resolves each selected target independently", () => {
    const { encounter, session } = setup();
    const actorCharacter = character("actor", [areaPower()]);
    const targets = targetCharacters();
    const actorBefore = structuredClone(actorCharacter);
    const targetsBefore = structuredClone(targets);
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "area-nullify",
        effectId: "nulificar",
        targets: targetInputs(),
        actorCharacter,
        targetCharacters: targets,
      },
      rollD20,
    );

    expect(result.summary.mode).toBe("area");
    expect(result.summary.powerCheck).toMatchObject({
      d20: 10,
      total: 15,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-nullified",
    ]);
    expect(result.summary.targets[0]?.counter).toMatchObject({
      winner: "first",
      firstTotal: 15,
      secondTotal: 2,
    });
    expect(result.summary.targets[1]?.counter).toMatchObject({
      winner: "second",
      firstTotal: 15,
      secondTotal: 21,
    });
    expect(rollD20).toHaveBeenCalledTimes(3);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(actorCharacter).toEqual(actorBefore);
    expect(targets).toEqual(targetsBefore);
  });

  it("rejects invalid target sets and descriptor mismatches before rolling or spending action", () => {
    const { encounter, session } = setup();
    const actorCharacter = character("actor", [areaPower()]);
    const targets = targetCharacters();
    const roller = vi.fn(() => 20);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "area-nullify",
          effectId: "nulificar",
          targets: [...targetInputs(), targetInputs()[0]!],
          actorCharacter,
          targetCharacters: targets,
        },
        roller,
      ),
    ).toThrow(/unique/i);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "area-nullify",
          effectId: "nulificar",
          targets: [
            {
              targetId: "target-a",
              targetPowerId: "magic",
              targetEffectId: "protecao-magica",
            },
          ],
          actorCharacter,
          targetCharacters: {
            "target-a": character("target-a", [
              power("magic", "protecao-magica", ["magia"], 1),
            ]),
          },
        },
        roller,
      ),
    ).toThrow(/descriptor/i);

    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("derives Burst targets from persisted positions and keeps outside targets unselected", () => {
    const { encounter, session } = positionedSetup();
    const actorCharacter = character("actor", [areaPower()]);
    const targets = targetCharacters();
    const actorBefore = structuredClone(actorCharacter);
    const targetsBefore = structuredClone(targets);
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "area-nullify",
        effectId: "nulificar",
        geometry: { shape: "burst", origin: { x: 0, y: 0 } },
        targets: targetInputs(),
        actorCharacter,
        targetCharacters: targets,
      },
      roller,
    );

    expect(result.summary.geometry).toEqual({
      shape: "burst",
      origin: { x: 0, y: 0 },
      radiusFeet: 30,
      rangeFeet: 125,
      areaDistanceRank: 0,
      areaDistanceFeet: 30,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
    expect(result.summary.targets[0]?.dodge).toMatchObject({
      d20: 15,
      modifierTotal: 0,
      total: 15,
      dc: 15,
      effectRank: 5,
      effectiveEffectRank: 2,
      outcome: "dodged",
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roller).toHaveBeenCalledTimes(3);
    expect(actorCharacter).toEqual(actorBefore);
    expect(targets).toEqual(targetsBefore);
  });

  it("keeps an in-radius target unselected when a persisted blocker cuts its line of effect", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 0, y: 30 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "wall-a",
        start: { x: 15, y: -10 },
        end: { x: 15, y: 10 },
      },
    }).state;
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "area-nullify",
        effectId: "nulificar",
        geometry: { shape: "burst", origin: { x: 0, y: 0 } },
        targets: targetInputs(),
        actorCharacter: character("actor", [areaPower()]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "not-selected",
      "nullified",
    ]);
    expect(result.summary.targets[0]?.dodge).toBeUndefined();
    expect(result.summary.targets[0]?.counter).toBeNull();
    expect(result.summary.targets[1]?.dodge).toBeDefined();
    expect(roller).toHaveBeenCalledTimes(3);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("resolves Line targets from persisted positions and configured blockers", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    let encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-b",
      position: { x: 0, y: 3 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "line-wall",
        start: { x: 15, y: -10 },
        end: { x: 15, y: 10 },
      },
    }).state;
    const linePower = areaPower(
      "line-nullify",
      ["energia"],
      [
        {
          id: "area-line",
          modifierId: "area",
          modifier: areaModifier,
          options: { areaShape: "line" },
        },
      ],
    );
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "line-nullify",
        effectId: "nulificar",
        geometry: {
          shape: "line",
          origin: { x: 0, y: 0 },
          direction: { x: 1, y: 0 },
        },
        targets: targetInputs(),
        actorCharacter: character("actor", [linePower]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.geometry).toEqual({
      shape: "line",
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      widthRank: 0,
      lengthRank: 0,
      widthFeet: 6,
      lengthFeet: 30,
      areaDistanceRank: 0,
      areaDistanceFeet: 30,
      rangeFeet: 125,
    });
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "not-selected",
      "nullified",
    ]);
    expect(result.summary.targets[0]?.dodge).toBeUndefined();
    expect(result.summary.targets[1]?.dodge).toBeDefined();
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("rejects Line geometry whose shape does not match the configured power", () => {
    const { encounter, session } = positionedSetup();
    const roller = vi.fn(() => 20);
    const linePower = areaPower(
      "line-nullify",
      ["energia"],
      [
        {
          id: "area-line",
          modifierId: "area",
          modifier: areaModifier,
          options: { areaShape: "line" },
        },
      ],
    );

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "line-nullify",
          effectId: "nulificar",
          geometry: { shape: "burst", origin: { x: 0, y: 0 } },
          targets: targetInputs(),
          actorCharacter: character("actor", [linePower]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/shape|forma/i);
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("rejects unsupported persisted Area shapes before rolling or spending action", () => {
    const { encounter, session } = setup();
    const roller = vi.fn(() => 20);
    const unsupportedShapePower = areaPower(
      "invalid-shape-nullify",
      ["energia"],
      [
        {
          id: "area-invalid-shape",
          modifierId: "area",
          modifier: areaModifier,
          options: { areaShape: "invalid-shape" },
        },
      ],
    );

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "invalid-shape-nullify",
          effectId: "nulificar",
          targets: targetInputs(),
          actorCharacter: character("actor", [unsupportedShapePower]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/shape|forma/i);
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it.each([
    ["negative", -1],
    ["fractional", 1.5],
    ["over budget", 2],
  ])(
    "rejects %s persisted Line width allocation before rolling or spending action",
    (_label, widthRank) => {
      const { encounter, session } = positionedSetup();
      const roller = vi.fn(() => 20);
      const linePower = areaPower(
        "invalid-width-nullify",
        ["energia"],
        [
          {
            id: "area-invalid-width",
            modifierId: "area",
            modifier: areaModifier,
            options: { rank: 2, areaShape: "line", widthRank },
          },
        ],
      );

      expect(() =>
        executeCharacterNullifyArea(
          encounter,
          session,
          {
            actorId: "actor",
            powerId: "invalid-width-nullify",
            effectId: "nulificar",
            geometry: {
              shape: "line",
              origin: { x: 0, y: 0 },
              direction: { x: 1, y: 0 },
            },
            targets: targetInputs(),
            actorCharacter: character("actor", [linePower]),
            targetCharacters: targetCharacters(),
          },
          roller,
        ),
      ).toThrow(/width|largura/i);
      expect(roller).not.toHaveBeenCalled();
      expect(encounter.actionsByParticipant.actor.standard).toBe(1);
    },
  );

  it("returns extra Area distance metadata in the geometry summary", () => {
    const { encounter, session } = positionedSetup();
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "area-nullify-3",
        effectId: "nulificar",
        geometry: { shape: "burst", origin: { x: 0, y: 0 } },
        targets: targetInputs(),
        actorCharacter: character("actor", [areaPowerWithApplications(3)]),
        targetCharacters: targetCharacters(),
      },
      roller,
    );

    expect(result.summary.geometry).toMatchObject({
      radiusFeet: 120,
      areaDistanceRank: 2,
      areaDistanceFeet: 120,
    });
  });

  it("rejects an out-of-range Burst origin before rolling or spending action", () => {
    const { encounter, session } = positionedSetup();
    const roller = vi.fn(() => 20);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "area-nullify",
          effectId: "nulificar",
          geometry: { shape: "burst", origin: { x: 126, y: 0 } },
          targets: targetInputs(),
          actorCharacter: character("actor", [areaPower()]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/range|distance/i);
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("rejects geometry when an eligible participant has no position", () => {
    const { encounter: positionedEncounter, session } = positionedSetup();
    const encounter = applyEncounterEvent(positionedEncounter, {
      type: "set-position",
      participantId: "target-b",
      position: null,
    }).state;
    const roller = vi.fn(() => 20);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "area-nullify",
          effectId: "nulificar",
          geometry: { shape: "burst", origin: { x: 0, y: 0 } },
          targets: targetInputs(),
          actorCharacter: character("actor", [areaPower()]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/position/i);
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a geometry target set that omits an eligible participant", () => {
    const { encounter, session } = positionedSetup();
    const roller = vi.fn(() => 20);

    expect(() =>
      executeCharacterNullifyArea(
        encounter,
        session,
        {
          actorId: "actor",
          powerId: "area-nullify",
          effectId: "nulificar",
          geometry: { shape: "burst", origin: { x: 0, y: 0 } },
          targets: [targetInputs()[0]!],
          actorCharacter: character("actor", [areaPower()]),
          targetCharacters: targetCharacters(),
        },
        roller,
      ),
    ).toThrow(/target set|eligible/i);
    expect(roller).not.toHaveBeenCalled();
  });
});

it("interrupts the other active array mode only when the selected area target is actually nullified", () => {
  let { encounter, session } = setup();
  encounter = applyEncounterEvent(encounter, {
    type: "set-position", participantId: "target-a", position: { x: 1000, y: 0 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "set-position", participantId: "target-b", position: { x: 1100, y: 0 },
  }).state;
  const dynamicId = "efeito-alternativo-dinamico";
  const dynamic = { id: dynamicId, modifierId: dynamicId, modifier: {
    id: dynamicId, name: "Dinâmico", type: "extra" as const, description: "", costPerRank: 2, isFlat: true,
  } };
  const base = power("barrier-a", "protecao", ["energia"], 4);
  const speed = power("speed", "velocidade", ["energia"], 1);
  const root: Power = {
    ...base, modifiers: [dynamic], effectOptions: { protecao: { duration: "continuo" } },
    alternatives: [{ ...speed, modifiers: [dynamic], effectOptions: { velocidade: { duration: "sustentado" } } }],
  };
  encounter = { ...encounter, dynamicArrayHistory: [{
    actorId: "target-a", arrayId: "barrier-a", round: 1, points: 3,
    entries: [{ powerId: "barrier-a", effectId: "protecao", rank: 2 },
      { powerId: "speed", effectId: "velocidade", rank: 1 }],
  }] };
  const tracked = { powerId: "speed", label: "Speed", effectId: "velocidade" as const, rank: 1,
    mode: "ground" as const, duration: "sustentado" as const, status: "active" as const, maintainedRound: 1 };
  session = { ...session, participants: { ...session.participants,
    "target-a": { ...session.participants["target-a"], movementEffects: [tracked] },
    "target-b": { ...session.participants["target-b"], movementEffects: [tracked] },
  } };
  const roll = vi.fn(() => 14);
  const result = executeCharacterNullifyArea(encounter, session, {
    actorId: "actor", powerId: "range-perception-nullify", effectId: "nulificar",
    geometry: { shape: "burst", origin: { x: 1000, y: 0 } },
    perception: {
      sense: "visual", originPerceived: true,
      targetEvidence: targetInputs().map(({ targetId }) => ({
        targetId, sense: "visual", targetPointPerceived: true as const,
      })),
    },
    targets: targetInputs(),
    actorCharacter: character("actor", [rangePerceptionAreaPower()]),
    targetCharacters: { ...targetCharacters(), "target-a": character("target-a", [root]) },
  }, roll);
  expect(result.summary.targets.map(({ outcome }) => outcome)).toEqual(["nullified", "not-selected"]);
  expect(result.session.participants["target-a"].movementEffects?.[0].status).toBe("interrupted");
  expect(result.session.participants["target-b"].movementEffects?.[0].status).toBe("active");
});
