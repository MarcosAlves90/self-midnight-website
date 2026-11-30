import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getHandbookModifierDefinition } from "@/modules/powers/domain/handbook-modifier-catalog";
import { inspectImportedBuilds } from "./import-build-report";
import { parseCharacterPack } from "./parse";
import { createCharacterPackTemplate } from "./template";
import { serializeCharacterPack } from "./serialize";

function minimalPlan() {
  const result = parseCharacterPack(
    serializeCharacterPack(createCharacterPackTemplate()),
  );
  if (!result.ok) throw new Error("Invalid template.");
  const data = result.plan.characters[0].data;
  data.status = { powerLevel: 10, extraPoints: 0 };
  data.attributes = data.attributes.map((attr) => ({ ...attr, value: 0 }));
  data.defenses = {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 0,
    vontade: 0,
  };
  data.skills = [];
  data.powers = [];
  data.advantages = [];
  data.assets = [];
  data.identity.complications = [
    { id: "m", name: "Motivação: dever", description: "Proteger as pessoas." },
    { id: "b", name: "Rival", description: "Um antigo aliado." },
  ];
  return result.plan;
}

it("reports no violations in a simple legal build without granting approval", () => {
  const plan = minimalPlan();
  const before = structuredClone(plan);
  expect(inspectImportedBuilds(plan)).toEqual([]);
  expect(plan).toEqual(before);
  expect(plan.characters[0].data).not.toHaveProperty("approval");
});

it("reports an unverifiable inherited power cost without repairing or rejecting the imported data", () => {
  const plan = minimalPlan();
  const damage = EFFECTS.find(({ id }) => id === "dano")!;
  plan.characters[0].data.powers = [{
    id: "legacy", name: "Legado", rank: 2, descriptors: [],
    effects: [{ ...damage, baseCost: 9 }], modifiers: [],
  }];
  const before = structuredClone(plan);
  expect(inspectImportedBuilds(plan)).toContainEqual(expect.objectContaining({
    code: "power.profile-configuration-unverified",
    severity: "not-evaluable",
    path: "characters[0].powers[0]",
  }));
  expect(plan).toEqual(before);
});

it("advises about impossible option/flat prices and unrestricted legacy scope without repricing", () => {
  const plan = minimalPlan();
  const find = (id: string) => ({ ...EFFECTS.find((item) => item.id === id)! });
  const accurate = structuredClone(getHandbookModifierDefinition("acurado")!);
  const broad = structuredClone(getHandbookModifierDefinition("amplo")!);
  delete broad.appliesTo;
  plan.characters[0].data.powers = [{
    id: "legacy", name: "Legado", rank: 2, descriptors: [],
    effects: ["transformacao", "dano", "enfraquecer"].map(find),
    effectOptions: { transformacao: { ppCost: 99 } },
    modifiers: [
      { id: "m", modifierId: "acurado", modifier: accurate, options: { costPerRank: 0 } },
      { id: "b", modifierId: "amplo", modifier: broad },
    ],
  }];
  const before = structuredClone(plan);
  const warnings = inspectImportedBuilds(plan).filter((row) => row.code === "power.profile-configuration-unverified");
  expect(warnings.map(({ message }) => message.split(":")[0])).toEqual(["Transformação", "Acurado", "Amplo"]);
  expect(plan).toEqual(before);
});

it("advises when a legacy Accurate modifier charges only once for two ranks", () => {
  const plan = minimalPlan();
  const modifier = getHandbookModifierDefinition("acurado")!;
  plan.characters[0].data.powers = [{
    id: "legacy-accurate", name: "Golpe legado", rank: 4, descriptors: [],
    effects: [{ ...EFFECTS.find(({ id }) => id === "dano")! }],
    modifiers: [{ id: "m", modifierId: modifier.id, modifier, options: { rank: 2 } }],
  }];
  const before = structuredClone(plan);
  expect(inspectImportedBuilds(plan)).toContainEqual(expect.objectContaining({
    code: "power.profile-configuration-unverified",
    message: expect.stringContaining("deve cobrar 2 PP no total"),
  }));
  expect(plan).toEqual(before);
});

it("reports mechanical budget and PL violations at the original character index", () => {
  const plan = minimalPlan();
  const data = plan.characters[0].data;
  data.status.powerLevel = 1;
  data.defenses!.fortitude = 20;
  const report = inspectImportedBuilds(plan);
  expect(report).toContainEqual(
    expect.objectContaining({
      path: "characters[0].budget.remaining",
      code: "budget.exceeded",
      category: "mechanical",
    }),
  );
  expect(
    report.some(({ path }) => path.startsWith("characters[0].defenses")),
  ).toBe(true);
});

it("includes the ability in the PL limit and maps a hydrated skill to its original pack index", () => {
  const plan = minimalPlan();
  const data = plan.characters[0].data;
  data.attributes = data.attributes.map((attribute) =>
    attribute.id === "FOR" ? { ...attribute, value: 11 } : attribute,
  );
  data.skills = [
    { id: "ACRO", name: "Acrobacia", attribute: "AGI", value: 0 },
    { id: "ATLETISMO", name: "Atletismo", attribute: "FOR", value: 10 },
  ];
  const pack = createCharacterPackTemplate();
  pack.characters[0].skills = [{ id: "ATLETISMO", value: 10, others: 0 }];
  expect(inspectImportedBuilds(plan, pack)).toContainEqual(
    expect.objectContaining({
      code: "skill.limit",
      path: "characters[0].skills[0]",
      actual: 21,
      limit: 20,
    }),
  );
});

it("distinguishes missing complications from mechanical validation", () => {
  const plan = minimalPlan();
  plan.characters[0].data.identity.complications = [];
  expect(inspectImportedBuilds(plan)).toEqual([
    expect.objectContaining({
      path: "characters[0].identity.complications",
      category: "gm",
      severity: "warning",
    }),
  ]);
});

function parseDefenseTradeOffPack({ overflow = true, powerLevel = 10 } = {}) {
  const pack = createCharacterPackTemplate();
  const character = pack.characters[0];
  character.identity.complications = [
    { name: "Motivação: dever", description: "Proteger a cidade." },
    { name: "Rival", description: "Um antigo aliado." },
  ];
  character.status = { powerLevel, extraPoints: 0 };
  character.attributes = {
    ...Object.fromEntries(
      Object.keys(character.attributes).map((id) => [id, 0]),
    ),
    AGI: overflow ? 9 : 8,
    LUT: overflow ? 11 : 10,
    VIG: 4,
  };
  character.defenses = {
    esquiva: 4,
    aparar: 2,
    resistencia: 0,
    fortitude: overflow ? 9 : 8,
    vontade: 8,
  };
  character.skills = [];
  character.assets = [];
  character.powers = [
    {
      id: "armor",
      name: "Armadura",
      rank: 2,
      modifiers: [],
      descriptors: [],
      effects: [
        {
          id: "protecao",
          name: "Proteção",
          baseCost: 1,
          description: "Aumenta Resistência.",
          category: "defesa",
          action: "nenhuma",
          range: "pessoal",
          duration: "permanente",
        },
      ],
    },
  ];
  character.advantages = [
    { id: "roll", advantageId: "rolamento_defensivo", ranks: 2 },
  ];
  const result = parseCharacterPack(serializeCharacterPack(pack));
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}

it("reports every illegal projected pair through the real pack parser without changing the import plan", () => {
  const { plan, pack } = parseDefenseTradeOffPack();
  const before = structuredClone({ plan, pack });
  const issues = inspectImportedBuilds(plan, pack);
  expect(issues).toHaveLength(3);
  expect(issues).toEqual(
    ["esquiva+resistencia", "aparar+resistencia", "fortitude+vontade"].map(
      (pair) =>
        expect.objectContaining({
          category: "mechanical",
          code: "defense.pair-limit",
          severity: "error",
          path: `characters[0].defenses.${pair}`,
          actual: 21,
          limit: 20,
        }),
    ),
  );
  expect({ plan, pack }).toEqual(before);
});

it("allows an inclusive projected defense edge and preserves the separate PP budget notice", () => {
  const legal = parseDefenseTradeOffPack({ overflow: false });
  expect(inspectImportedBuilds(legal.plan, legal.pack)).toEqual([]);

  const cheap = parseDefenseTradeOffPack({ powerLevel: 1 });
  const notices = inspectImportedBuilds(cheap.plan, cheap.pack);
  expect(notices).toContainEqual(
    expect.objectContaining({
      code: "budget.exceeded",
      path: "characters[0].budget.remaining",
      actual: -60,
      limit: 0,
    }),
  );
  expect(
    notices.filter(({ code }) => code === "defense.pair-limit"),
  ).toHaveLength(3);
});

it("suppresses raw-investment false positives when negative AGI offsets the purchased Dodge", () => {
  const source = createCharacterPackTemplate();
  const character = source.characters[0];
  character.identity.complications = [
    { name: "Motivação: dever", description: "Proteger a cidade." },
    { name: "Rival", description: "Um antigo aliado." },
  ];
  character.status = { powerLevel: 10, extraPoints: 0 };
  character.attributes = {
    ...Object.fromEntries(
      Object.keys(character.attributes).map((id) => [id, 0]),
    ),
    AGI: -1,
  };
  character.defenses = {
    esquiva: 21,
    aparar: 0,
    resistencia: 0,
    fortitude: 0,
    vontade: 0,
  };
  character.skills = [];
  character.powers = [];
  character.advantages = [];
  character.assets = [];
  const result = parseCharacterPack(serializeCharacterPack(source));
  if (!result.ok) throw new Error(JSON.stringify(result));
  expect(inspectImportedBuilds(result.plan, result.pack)).toEqual([]);
  expect(result.plan.characters[0].data.defenses?.esquiva).toBe(21);
});
