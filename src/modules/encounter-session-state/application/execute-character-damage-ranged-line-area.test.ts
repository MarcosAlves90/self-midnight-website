import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterPosition,
} from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import {
  applySessionEvent,
  createSessionState,
  type SessionParticipantKind,
} from "@/modules/session-state";
import {
  executeCharacterDamageRangedLineArea,
  listCharacterDamageRangedLineAreaOptions,
} from "./execute-character-damage-ranged-line-area";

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

function rangedLineDamagePower(
  areaApplications = 1,
  widthRank?: number,
  overrides: Partial<Power> = {},
  selective = false,
  includeSelf = false,
): Power {
  return {
    id: "ranged-line-damage",
    name: "Raio Linear Distante",
    rank: 5,
    descriptors: [],
    modifiers: [
      {
        id: "area-1",
        modifierId: "area",
        modifier: {
          id: "area",
          name: "Área",
          type: "extra",
          costPerRank: 1,
          description: "",
        },
        options: {
          areaShape: "line",
          ...(areaApplications === 1 ? {} : { rank: areaApplications }),
          ...(widthRank === undefined ? {} : { widthRank }),
        },
      },
      ...(selective
        ? [
            {
              id: "selective-1",
              modifierId: "seletivo",
              modifier: {
                id: "seletivo",
                name: "Seletivo",
                type: "extra" as const,
                costPerRank: 1,
                description: "",
              },
            },
          ]
        : []),
      ...(includeSelf
        ? [
            {
              id: "include-self-1",
              modifierId: "afeta-usuario",
              modifier: {
                id: "afeta-usuario",
                name: "Afeta Usuário",
                type: "extra" as const,
                costPerRank: 1,
                description: "",
              },
            },
          ]
        : []),
    ],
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
    ...overrides,
  };
}

function character(
  id: string,
  powers: readonly Power[] = [],
): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [...powers],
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

interface EncounterEntry {
  id: string;
  initiative: number;
  position?: EncounterPosition;
  kind?: SessionParticipantKind;
}

function encounterWithEntries(entries: readonly EncounterEntry[]) {
  let encounter = createEncounterState("ranged-line-encounter");
  for (const entry of entries) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: {
        id: entry.id,
        label: entry.id,
        initiative: entry.initiative,
        characterId: `char-${entry.id}`,
        ...(entry.position === undefined ? {} : { position: entry.position }),
      },
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function sessionWithEntries(entries: readonly EncounterEntry[]) {
  let session = createSessionState();
  for (const entry of entries) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: entry.id,
      kind: entry.kind ?? "character",
    }).state;
  }
  return session;
}

function targetCharactersFor(
  entries: readonly EncounterEntry[],
  actorId: string,
): Readonly<Record<string, CharacterDocument>> {
  return Object.fromEntries(
    entries
      .filter((entry) => entry.id !== actorId && entry.kind !== "object")
      .map((entry) => [entry.id, character(entry.id)]),
  );
}

function execute(
  entries: readonly EncounterEntry[],
  power: Power,
  origin: EncounterPosition,
  direction: EncounterPosition,
  rollD20 = vi.fn().mockReturnValue(1),
) {
  return {
    encounter: encounterWithEntries(entries),
    session: sessionWithEntries(entries),
    result: executeCharacterDamageRangedLineArea(
      encounterWithEntries(entries),
      sessionWithEntries(entries),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        origin,
        direction,
        actorCharacter: character("actor", [power]),
        targetCharacters: targetCharactersFor(entries, "actor"),
      },
      rollD20,
    ),
    rollD20,
  };
}

const baseEntries = [
  { id: "actor", initiative: 40, position: { x: 0, y: 0 } },
  { id: "endpoint", initiative: 30, position: { x: 30, y: 3 } },
  { id: "outside-width", initiative: 20, position: { x: 30, y: 4 } },
  { id: "behind", initiative: 10, position: { x: -1, y: 0 } },
  {
    id: "object",
    initiative: 5,
    position: { x: 10, y: 0 },
    kind: "object" as const,
  },
] as const;

describe("character Ranged Line Damage Area", () => {
  it("derives the ranged origin, inclusive Line membership and actor inclusion", () => {
    const power = rangedLineDamagePower();
    const { result, rollD20 } = execute(
      baseEntries,
      power,
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    );

    expect(
      listCharacterDamageRangedLineAreaOptions(character("actor", [power])),
    ).toEqual([
      {
        powerId: power.id,
        effectId: "dano",
        label: "Raio Linear Distante",
        rank: 5,
        range: "ranged",
        areaShape: "line",
        rangeFeet: 125,
        areaApplications: 1,
        widthRank: 0,
        lengthRank: 0,
        widthFeet: 6,
        lengthFeet: 30,
      },
    ]);
    expect(result.summary).toMatchObject({
      mode: "area-ranged-line",
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      rangeFeet: 125,
      widthFeet: 6,
      lengthFeet: 30,
    });
    expect(
      result.summary.targets.map((target) => [
        target.targetId,
        target.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["endpoint", true],
      ["outside-width", false],
      ["behind", false],
    ]);
    expect(
      result.summary.targets.some((target) => target.targetId === "object"),
    ).toBe(false);
    expect(rollD20).toHaveBeenCalledTimes(4);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it.each([
    [1, undefined, 0, 0, 6, 30, [true, true, false, false]],
    [3, undefined, 0, 2, 6, 120, [true, true, false, false]],
    [3, 1, 1, 1, 12, 60, [true, true, false, false]],
  ] as const)(
    "derives Line dimensions from %s Area applications and width rank %s",
    (
      areaApplications,
      widthRank,
      expectedWidthRank,
      expectedLengthRank,
      widthFeet,
      lengthFeet,
      expectedSelection,
    ) => {
      const entries = [
        { id: "actor", initiative: 40, position: { x: 0, y: 0 } },
        {
          id: "length-edge",
          initiative: 30,
          position: { x: lengthFeet, y: widthFeet / 2 },
        },
        {
          id: "width-edge",
          initiative: 20,
          position: { x: Math.floor(lengthFeet / 2), y: widthFeet / 2 },
        },
        {
          id: "outside-length",
          initiative: 10,
          position: { x: lengthFeet + 1, y: 0 },
        },
        {
          id: "outside-width",
          initiative: 5,
          position: { x: Math.floor(lengthFeet / 2), y: widthFeet / 2 + 1 },
        },
      ] as const;
      const power = rangedLineDamagePower(areaApplications, widthRank);
      const { result } = execute(
        entries,
        power,
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      );

      expect(
        listCharacterDamageRangedLineAreaOptions(
          character("actor", [power]),
        )[0],
      ).toMatchObject({
        areaApplications,
        widthRank: expectedWidthRank,
        lengthRank: expectedLengthRank,
        widthFeet,
        lengthFeet,
      });
      expect(
        result.summary.targets
          .filter((target) => target.targetId !== "actor")
          .map((target) => target.selected),
      ).toEqual(expectedSelection);
    },
  );

  it("rejects an origin outside short range and an invalid direction before rolls", () => {
    const power = rangedLineDamagePower();
    const initialEncounter = encounterWithEntries(baseEntries);
    const initialSession = sessionWithEntries(baseEntries);
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterDamageRangedLineArea(
        initialEncounter,
        initialSession,
        {
          actorId: "actor",
          powerId: power.id,
          effectId: "dano",
          origin: { x: 126, y: 0 },
          direction: { x: 1, y: 0 },
          actorCharacter: character("actor", [power]),
          targetCharacters: targetCharactersFor(baseEntries, "actor"),
        },
        rollD20,
      ),
    ).toThrow(/range/i);
    expect(() =>
      executeCharacterDamageRangedLineArea(
        initialEncounter,
        initialSession,
        {
          actorId: "actor",
          powerId: power.id,
          effectId: "dano",
          origin: { x: 0, y: 0 },
          direction: { x: 0, y: 0 },
          actorCharacter: character("actor", [power]),
          targetCharacters: targetCharactersFor(baseEntries, "actor"),
        },
        rollD20,
      ),
    ).toThrow(/direction/i);
    expect(rollD20).not.toHaveBeenCalled();
    expect(initialEncounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("rejects a width allocation outside the purchased Area budget", () => {
    const power = rangedLineDamagePower(1, 1);
    expect(
      listCharacterDamageRangedLineAreaOptions(character("actor", [power])),
    ).toEqual([]);
    expect(() =>
      execute(baseEntries, power, { x: 0, y: 0 }, { x: 1, y: 0 }),
    ).toThrow(/width|budget/i);
  });

  it("does not expose Selective in the unsupported Ranged Line profile", () => {
    expect(
      listCharacterDamageRangedLineAreaOptions(
        character("actor", [rangedLineDamagePower(1, undefined, {}, true)]),
      ),
    ).toEqual([]);
  });

  it("does not expose Include Self in the unsupported Ranged Line profile", () => {
    expect(
      listCharacterDamageRangedLineAreaOptions(
        character("actor", [
          rangedLineDamagePower(1, undefined, {}, false, true),
        ]),
      ),
    ).toEqual([]);
  });
});
