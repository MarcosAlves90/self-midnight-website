import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterAfflictionArea,
  listCharacterAfflictionAreaOptions,
} from "./execute-character-affliction-area";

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

const afflictionEffect = (overrides: Partial<Effect> = {}): Effect => ({
  id: "aflicao",
  name: "Aflição",
  baseCost: 1,
  description: "Impõe condições.",
  category: "controle",
  action: "padrao",
  range: "percepcao",
  duration: "instantaneo",
  ...overrides,
});

function areaModifier(
  options: Record<string, unknown> = {
    areaShape: "burst",
    perceptionSense: "visual",
    perceptionBlockMode: "cover",
  },
): ModifierInstance {
  return {
    id: "area-1",
    modifierId: "area",
    modifier: {
      id: "area",
      name: "Área",
      type: "extra",
      costPerRank: 1,
      description: "",
      appliesTo: ["aflicao"],
    },
    appliesTo: ["aflicao"],
    options,
  };
}

function areaPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "area-affliction",
    name: "Pulso de Aflição",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [areaModifier()],
    effects: [afflictionEffect()],
    ...overrides,
  };
}

function character(id: string, powers: Power[]): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes,
    skills: [],
    powers,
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

function encounter(options: { omitPosition?: string } = {}) {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 50],
    ["near", 40],
    ["second", 30],
    ["blocked", 20],
    ["far", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }

  const positions: Record<string, { x: number; y: number }> = {
    actor: { x: 1000, y: 0 },
    near: { x: 10, y: 0 },
    second: { x: 5, y: 0 },
    blocked: { x: 20, y: 0 },
    far: { x: 100, y: 0 },
  };
  for (const [participantId, position] of Object.entries(positions)) {
    if (participantId === options.omitPosition) continue;
    state = applyEncounterEvent(state, {
      type: "set-position",
      participantId,
      position,
    }).state;
  }
  state = applyEncounterEvent(state, {
    type: "add-line-of-effect-blocker",
    blocker: {
      id: "wall",
      start: { x: 15, y: -10 },
      end: { x: 15, y: 10 },
    },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "near", "second", "blocked", "far"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  state = applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: "near-smoke",
      participantId: "near",
      conditionId: "oculto",
      label: "Oculto",
      components: ["condition"],
    },
  }).state;
  return state;
}

function request(
  overrides: Partial<Parameters<typeof executeCharacterAfflictionArea>[2]> = {},
) {
  const targetIds = ["actor", "near", "second", "blocked", "far"];
  return {
    actorId: "actor",
    powerId: "area-affliction",
    effectId: "aflicao",
    origin: { x: 0, y: 0 },
    perception: {
      sense: "visual",
      originPerceived: true as const,
      targetEvidence: targetIds.map((targetId) => ({
        targetId,
        sense: "visual",
        targetPointPerceived: true as const,
      })),
    },
    actorCharacter: character("actor", [areaPower()]),
    targetCharacters: Object.fromEntries(
      targetIds
        .filter((targetId) => targetId !== "actor")
        .map((targetId) => [targetId, character(targetId, [])]),
    ),
    ...overrides,
  };
}

describe("character Affliction Area Perception integration", () => {
  it("lists only the bounded Burst Perception Area profile", () => {
    expect(
      listCharacterAfflictionAreaOptions({
        powers: [
          areaPower(),
          areaPower({
            id: "ordinary-affliction",
            modifiers: [],
            effects: [afflictionEffect({ range: "perto" })],
          }),
        ],
      }),
    ).toEqual([
      expect.objectContaining({
        powerId: "area-affliction",
        effectId: "aflicao",
        range: "perception",
        areaShape: "burst",
        perceptionSense: "visual",
        perceptionBlockMode: "cover",
      }),
    ]);
  });

  it("derives Burst selection and blocking server-side, then rolls only selected targets", () => {
    const roll = vi
      .fn<() => number>()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(6);

    const result = executeCharacterAfflictionArea(
      encounter(),
      session(),
      request(),
      roll,
    );
    const byTarget = new Map(
      result.summary.targets.map((target) => [target.targetId, target]),
    );

    expect(roll).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant.actor?.standard).toBe(0);
    expect(result.summary).toMatchObject({
      mode: "area-perception",
      origin: { x: 0, y: 0 },
      radiusFeet: 30,
      perceptionSense: "visual",
      perceptionBlockMode: "cover",
    });
    expect(byTarget.get("near")).toMatchObject({
      selected: true,
      outcome: "resisted",
    });
    expect(byTarget.get("second")).toMatchObject({
      selected: true,
      outcome: "failed",
      appliedStage: 1,
    });
    expect(byTarget.get("blocked")).toMatchObject({
      selected: false,
      outcome: "not-selected",
    });
    expect(byTarget.get("far")).toMatchObject({
      selected: false,
      outcome: "not-selected",
    });
    expect(byTarget.get("near")?.outcome).not.toBe("not-selected");
  });

  it("rejects incomplete perception evidence or missing positions before rolling", () => {
    const roll = vi.fn(() => 20);
    const incomplete = request({
      perception: {
        sense: "visual",
        originPerceived: true,
        targetEvidence: [
          {
            targetId: "near",
            sense: "visual",
            targetPointPerceived: true,
          },
        ],
      },
    });

    expect(() =>
      executeCharacterAfflictionArea(encounter(), session(), incomplete, roll),
    ).toThrow(/evidence|evidência/i);
    expect(roll).not.toHaveBeenCalled();

    expect(() =>
      executeCharacterAfflictionArea(
        encounter({ omitPosition: "far" }),
        session(),
        request(),
        roll,
      ),
    ).toThrow(/position|posição/i);
    expect(roll).not.toHaveBeenCalled();
  });
});

it("maintains the original verified Area targets, not the blocked or out-of-range characters", async () => {
  const base = areaPower();
  const power = areaPower({ modifiers: [...base.modifiers, {
    id: "concentration", modifierId: "concentracao-aflicao",
    modifier: { id: "concentracao-aflicao", name: "Concentração", type: "extra", costPerRank: 1,
      appliesTo: ["aflicao"], description: "" },
  }] });
  const input = request({ actorCharacter: character("actor", [power]), maintenanceOccurrenceId: "area:version:12" });
  const initial = executeCharacterAfflictionArea(encounter(), session(), input,
    vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(6));
  const { getPowerConcentrationAfflictionCommandId } =
    await import("@/modules/power-uses/domain/concentration-affliction-ledger");
  const tokens = initial.encounter.concentrationAfflictions ?? [];
  expect(tokens.map(({ targetId }) => targetId)).toEqual(["near", "second"]);
  expect(new Set(tokens.map(getPowerConcentrationAfflictionCommandId)).size).toBe(1);
  expect(tokens.map(({ effectRank }) => effectRank)).toEqual([power.rank, power.rank]);
  expect(initial.summary.targets.find(({ targetId }) => targetId === "near")?.outcome).toBe("resisted");
});

describe("contextual immunity and memory in perceptual areas (Deluxe pp. 135–136)", () => {
  it("skips only the Fearless target without consuming a save or the ability of other subjects to roll", () => {
    const base = request();
    const fearless = { ...base.targetCharacters.near, advantages: [
      { id: "fearless", advantageId: "impassivel", ranks: 1 },
    ] };
    const roll = vi.fn(() => 8);
    const effect = areaPower({ effectOptions: {
      aflicao: { aflicaoContextualNature: "fear" },
    } });
    const result = executeCharacterAfflictionArea(encounter(), session(), {
      ...base, actorCharacter: character("actor", [effect]),
      targetCharacters: { ...base.targetCharacters, near: fearless },
    }, roll);
    expect(result.summary.targets.find(({ targetId }) => targetId === "near"))
      .toMatchObject({ outcome: "immune", selected: true, appliedStage: null });
    expect(result.summary.targets.find(({ targetId }) => targetId === "second")?.outcome).not.toBe("immune");
    expect(result.session.participants.near.conditions.map(({ id }) => id)).toEqual(["near-smoke"]);
    expect(roll.mock.calls.length).toBe(result.engine.targets.filter((entry) => entry.kind === "resolved").length);
  });

  it("adds +5 only for the target with Eidetic Memory and only for explicit memory alteration", () => {
    const base = request();
    const targetCharacters = { ...base.targetCharacters, near: { ...base.targetCharacters.near,
      advantages: [{ id: "eidetic", advantageId: "memoria_eidetica", ranks: 1 }],
    } };
    const effect = areaPower({ effectOptions: { aflicao: { aflicaoContextualNature: "memory-alteration" } } });
    const result = executeCharacterAfflictionArea(encounter(), session(), {
      ...base, actorCharacter: character("actor", [effect]), targetCharacters,
    }, () => 11);
    const near = result.engine.targets.find(({ targetId }) => targetId === "near");
    expect(near?.savingThrow?.modifiers).toContainEqual({ label: "Memória Eidética (resistência)", value: 5 });
    const unrelated = result.engine.targets.find(({ targetId }) => targetId === "second");
    expect(unrelated?.savingThrow?.modifiers).not.toContainEqual({ label: "Memória Eidética (resistência)", value: 5 });
  });
});
