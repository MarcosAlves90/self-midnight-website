import { describe, expect, it } from "vitest";
import { EFFECTS, COMMON_EXTRAS } from "@/lib/powers";
import type { Power } from "@/modules/powers/domain/types";
import {
  exportCharacterPack,
  parseCharacterPack,
} from "@/lib/character-exchange";
import type { CharacterDocument } from "@/lib/types/character";
import { validateCharacterBuild } from "./validation";
import type { CharacterBudgetInput } from "./types";

const damage = EFFECTS.find((effect) => effect.id === "dano")!;
const ranged: Power = {
  id: "blast",
  name: "Solar Beam",
  effects: [damage],
  rank: 12,
  descriptors: [],
  modifiers: [],
  effectOptions: {
    dano: { range: "distancia", attackProfileSkillId: "solar" },
  },
};

const solar = {
  id: "solar",
  parentId: "COMBATE_DISTANCIA",
  attribute: "DES",
  specialization: "Solar",
  value: 5,
};
const budget: CharacterBudgetInput = {
  powerLevel: 10,
  extraPoints: 0,
  attributes: [
    { id: "DES", value: 3 },
    { id: "LUT", value: 3 },
  ],
  defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
  advantages: [],
  skills: [solar],
  powers: [ranged],
};
const powerAlerts = (input: CharacterBudgetInput) =>
  validateCharacterBuild(input).violations.filter(({ code }) =>
    code.startsWith("power."),
  );

describe("sheet attack profile limits", () => {
  it("validates a linked ranged specialty exactly at the PL limit", () => {
    expect(powerAlerts(budget)).toEqual([]);
  });

  it("recomputes when the purchased specialty changes, even though the effect is untouched", () => {
    expect(
      powerAlerts({ ...budget, skills: [{ ...solar, value: 6 }] }),
    ).toEqual([
      expect.objectContaining({
        code: "power.rank-limit",
        severity: "error",
        actual: 21,
        limit: 20,
      }),
    ]);
  });

  it.each([undefined, "other", ""])(
    "does not guess an omitted or invalid link (%s)",
    (attackProfileSkillId) => {
      const power = {
        ...ranged,
        effectOptions: {
          dano: { range: "distancia" as const, attackProfileSkillId },
        },
      };
      expect(powerAlerts({ ...budget, powers: [power] })).toEqual([
        expect.objectContaining({ code: "power.attack-profile-missing" }),
      ]);
    },
  );

  it.each([
    { skills: [] },
    { skills: [{ ...solar, parentId: "COMBATE_CORPO_A_CORPO" }] },
    { skills: [{ ...solar, isTemplate: true }] },
    { skills: [solar, solar] },
  ])(
    "retains the warning for deleted, mismatched, or ambiguous skills ($skills)",
    ({ skills }) => {
      expect(powerAlerts({ ...budget, skills })).toEqual([
        expect.objectContaining({ code: "power.attack-profile-missing" }),
      ]);
    },
  );

  it("adds Accurate and the purchased general attack advantage but ignores unrelated skills", () => {
    const accurate = COMMON_EXTRAS.find(({ id }) => id === "acurado")!;
    const power = {
      ...ranged,
      modifiers: [
        {
          id: "acc",
          modifierId: "acurado",
          modifier: accurate,
          appliesTo: ["dano"],
          options: { rank: 2 },
        },
      ],
    };
    expect(
      powerAlerts({
        ...budget,
        powers: [power],
        skills: [
          { ...solar, value: 1 },
          { ...solar, id: "unrelated", value: 10 },
        ],
        advantages: [{ id: "a", advantageId: "ataque_a_distancia", ranks: 1 }],
      }),
    ).toEqual([expect.objectContaining({ actual: 21, limit: 20 })]);
  });

  it("allows explicitly checking a base-only attack without using the sheet's specialty", () => {
    const power = {
      ...ranged,
      effectOptions: {
        dano: { range: "distancia" as const, attackProfileSkillId: null },
      },
    };
    expect(powerAlerts({ ...budget, powers: [power] })).toEqual([]);
  });

  it.each(["area", "percepcao"])(
    "does not substitute the attack cap for the %s resistance cap",
    (mode) => {
      const area = COMMON_EXTRAS.find(({ id }) => id === "area")!;
      const power: Power =
        mode === "area"
          ? {
              ...ranged,
              modifiers: [{ id: "area", modifierId: "area", modifier: area }],
            }
          : {
              ...ranged,
              effectOptions: {
                dano: { range: "percepcao", attackProfileSkillId: "solar" },
              },
            };
      expect(powerAlerts({ ...budget, powers: [power] })).toEqual([
        expect.objectContaining({
          code: "power.rank-limit",
          actual: 12,
          limit: 10,
        }),
      ]);
    },
  );

  it("uses the alternate power's own link and rank", () => {
    const linked = { ...ranged, id: "alternate", rank: 13 };
    const parent = { ...ranged, rank: 9, alternatives: [linked] };
    expect(powerAlerts({ ...budget, powers: [parent] })).toEqual([
      expect.objectContaining({
        actual: 21,
        path: "powers[0].alternatives[0].effects[0]",
      }),
    ]);
  });

  it("round-trips the portable skill ID and rejects a numeric bonus disguised as a link", () => {
    const source: CharacterDocument = {
      id: "hero",
      userId: "user",
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      identity: {
        name: "Hero",
        heroName: "Solar",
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
        favoriteColor: "#1e3a8a",
        history: "",
        complications: [],
      },
      attributes: [
        {
          id: "DES",
          abbreviation: "DES",
          name: "Dexterity",
          color: "",
          type: "attribute",
          value: 3,
        },
      ],
      skills: [{ ...solar, name: "Solar" }],
      advantages: [],
      powers: [ranged],
      status: { powerLevel: 10, extraPoints: 0 },
      customDescriptors: [],
    };
    const pack = exportCharacterPack({ characters: [source], folders: [] });
    const parsed = parseCharacterPack(JSON.stringify(pack));
    if (!parsed.ok) throw Error(JSON.stringify(parsed.errors));
    const sheet = parsed.plan.characters[0].data;
    expect(
      powerAlerts({
        ...sheet,
        powerLevel: 10,
        extraPoints: 0,
        defenses: budget.defenses,
      }),
    ).toEqual([]);
    Object.assign(pack.characters[0].powers[0].effectOptions!.dano, {
      attackProfileSkillId: 8,
    });
    expect(parseCharacterPack(JSON.stringify(pack))).toMatchObject({
      ok: false,
    });
  });
});
