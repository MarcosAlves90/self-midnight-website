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
  executeCharacterDamagePerceptionLineArea,
  listCharacterDamagePerceptionLineAreaOptions,
} from "./execute-character-damage-perception-line-area";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 3],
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

function perceptionLinePower(
  areaApplications = 1,
  widthRank?: number,
  blockMode: "concealment" | "cover" = "concealment",
  overrides: Partial<Power> = {},
  selective = false,
  includeSelf = false,
): Power {
  return {
    id: "perception-line-damage",
    name: "Raio Linear Percebido",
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
          perceptionSense: "visual",
          perceptionBlockMode: blockMode,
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
        range: "percepcao",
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
      aparar: 5,
      esquiva: 5,
      fortitude: 5,
      resistencia: 5,
      vontade: 5,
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

function encounterWithEntries(
  entries: readonly EncounterEntry[],
  blockedParticipantId?: string,
  blockMode: "concealment" | "cover" = "concealment",
) {
  let encounter = createEncounterState("perception-line-encounter");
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
  if (blockedParticipantId !== undefined && blockMode === "concealment") {
    encounter = applyEncounterEvent(encounter, {
      type: "add-perception-blocker",
      participantId: blockedParticipantId,
      sense: "visual",
    }).state;
  }
  if (blockedParticipantId !== undefined && blockMode === "cover") {
    encounter = applyEncounterEvent(encounter, {
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "wall",
        start: { x: 15, y: -10 },
        end: { x: 15, y: 10 },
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

function request(
  power: Power,
  entries: readonly EncounterEntry[],
  overrides: Partial<
    Parameters<typeof executeCharacterDamagePerceptionLineArea>[2]
  > = {},
) {
  const targetIds = entries
    .filter((entry) => entry.kind !== "object")
    .map((entry) => entry.id);
  return {
    actorId: "actor",
    powerId: power.id,
    effectId: "dano",
    origin: { x: 0, y: 0 },
    direction: { x: 1, y: 0 },
    perception: {
      sense: "visual",
      originPerceived: true as const,
      targetEvidence: targetIds.map((targetId) => ({
        targetId,
        sense: "visual",
        targetPointPerceived: true as const,
      })),
    },
    actorCharacter: character("actor", [power]),
    targetCharacters: Object.fromEntries(
      targetIds
        .filter((targetId) => targetId !== "actor")
        .map((targetId) => [targetId, character(targetId)]),
    ),
    ...overrides,
  };
}

const entries = [
  { id: "actor", initiative: 50, position: { x: 0, y: 0 } },
  { id: "endpoint", initiative: 40, position: { x: 60, y: 6 } },
  { id: "outside-width", initiative: 30, position: { x: 30, y: 7 } },
  { id: "blocked", initiative: 20, position: { x: 20, y: 0 } },
  { id: "behind", initiative: 10, position: { x: -1, y: 0 } },
  {
    id: "object",
    initiative: 5,
    position: { x: 10, y: 0 },
    kind: "object" as const,
  },
] as const;

describe("character Damage Perception Line Area integration", () => {
  it("derives Line dimensions and inclusive selection without Dodge", () => {
    const power = perceptionLinePower(3, 1);
    const roll = vi.fn<() => number>().mockReturnValue(1);
    const encounter = encounterWithEntries(entries, "blocked");
    const result = executeCharacterDamagePerceptionLineArea(
      encounter,
      sessionWithEntries(entries),
      request(power, entries),
      roll,
    );
    const byTarget = new Map(
      result.summary.targets.map((target) => [target.targetId, target]),
    );

    expect(
      listCharacterDamagePerceptionLineAreaOptions(character("actor", [power])),
    ).toEqual([
      {
        powerId: power.id,
        effectId: "dano",
        label: "Raio Linear Percebido",
        rank: 5,
        range: "perception",
        areaShape: "line",
        areaApplications: 3,
        widthRank: 1,
        lengthRank: 1,
        widthFeet: 12,
        lengthFeet: 60,
        perceptionSense: "visual",
        perceptionBlockMode: "concealment",
        selective: false,
      },
    ]);
    expect(result.summary).toMatchObject({
      mode: "area-perception-line",
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      areaApplications: 3,
      widthRank: 1,
      lengthRank: 1,
      widthFeet: 12,
      lengthFeet: 60,
      perceptionSense: "visual",
      perceptionBlockMode: "concealment",
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).toHaveBeenCalledTimes(2);
    expect(
      ["actor", "endpoint", "outside-width", "blocked", "behind"].map((id) => [
        id,
        byTarget.get(id)?.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["endpoint", true],
      ["outside-width", false],
      ["blocked", false],
      ["behind", false],
    ]);
    expect(byTarget.get("endpoint")).toMatchObject({
      selected: true,
      resistance: { outcome: "failed" },
    });
    expect(byTarget.get("endpoint")).not.toHaveProperty("dodge");
    expect(byTarget.has("object")).toBe(false);
  });

  it("uses the configured cover blocker while retaining Perception no-Dodge semantics", () => {
    const power = perceptionLinePower(1, undefined, "cover");
    const lineEntries = entries.slice(0, 5);
    const result = executeCharacterDamagePerceptionLineArea(
      encounterWithEntries(lineEntries, "blocked", "cover"),
      sessionWithEntries(lineEntries),
      request(power, lineEntries),
      vi.fn().mockReturnValue(1),
    );

    expect(
      result.summary.targets.find((target) => target.targetId === "blocked"),
    ).toMatchObject({ selected: false });
    expect(
      result.summary.targets.find((target) => target.targetId === "actor"),
    ).toMatchObject({ selected: true });
  });

  it("requires and applies a Selective choice to the derived Line without Dodge", () => {
    const power = perceptionLinePower(3, 1, "concealment", {}, true);
    const roll = vi.fn<() => number>().mockReturnValue(1);
    const selectiveRequest = {
      ...request(power, entries),
      selection: { mode: "selective", targetIds: ["actor", "endpoint"] },
    } as Parameters<typeof executeCharacterDamagePerceptionLineArea>[2];
    const result = executeCharacterDamagePerceptionLineArea(
      encounterWithEntries(entries, "blocked"),
      sessionWithEntries(entries),
      selectiveRequest,
      roll,
    );
    const byTarget = new Map(
      result.summary.targets.map((target) => [target.targetId, target]),
    );

    expect(
      listCharacterDamagePerceptionLineAreaOptions(character("actor", [power])),
    ).toMatchObject([{ selective: true }]);
    expect(
      ["actor", "endpoint", "outside-width", "blocked", "behind"].map((id) => [
        id,
        byTarget.get(id)?.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["endpoint", true],
      ["outside-width", false],
      ["blocked", false],
      ["behind", false],
    ]);
    expect(roll).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects invalid evidence, direction and width allocation before rolling", () => {
    const power = perceptionLinePower(2, 1);
    const roll = vi.fn().mockReturnValue(1);
    const incomplete = request(power, entries, {
      perception: {
        sense: "visual",
        originPerceived: true,
        targetEvidence: [],
      },
    });

    expect(() =>
      executeCharacterDamagePerceptionLineArea(
        encounterWithEntries(entries),
        sessionWithEntries(entries),
        incomplete,
        roll,
      ),
    ).toThrow(/evidence|evidência/i);
    expect(roll).not.toHaveBeenCalled();

    expect(() =>
      executeCharacterDamagePerceptionLineArea(
        encounterWithEntries(entries),
        sessionWithEntries(entries),
        request(power, entries, { direction: { x: 0, y: 0 } }),
        roll,
      ),
    ).toThrow(/direction|direção/i);
    expect(roll).not.toHaveBeenCalled();

    expect(
      listCharacterDamagePerceptionLineAreaOptions(
        character("actor", [perceptionLinePower(2, 2)]),
      ),
    ).toEqual([]);
  });

  it("rejects Include Self because Perception Line Area is not Close Area", () => {
    const power = perceptionLinePower(
      1,
      undefined,
      "concealment",
      {},
      false,
      true,
    );
    const roll = vi.fn().mockReturnValue(1);

    expect(
      listCharacterDamagePerceptionLineAreaOptions(character("actor", [power])),
    ).toEqual([]);
    expect(() =>
      executeCharacterDamagePerceptionLineArea(
        encounterWithEntries(entries),
        sessionWithEntries(entries),
        request(power, entries),
        roll,
      ),
    ).toThrow(/afeta-usuario|include self|supported/i);
    expect(roll).not.toHaveBeenCalled();
  });
});
