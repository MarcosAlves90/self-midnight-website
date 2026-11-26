import { expect, it } from "vitest";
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
