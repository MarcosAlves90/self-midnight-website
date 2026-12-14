import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getHandbookModifierDefinition } from "@/modules/powers/domain/handbook-modifier-catalog";
import { createInventionWorkPlan } from "@/modules/advantages/domain/invention-work-plan";
import { inspectInventionRecipe } from "./invention-recipe";
import { planInventionPurchase, quoteInventionPurchase } from "./invention-acquisition";
import type { CharacterBudgetInput } from "@/modules/character-build/domain/types";
import type { InventionProject } from "@/modules/advantages/domain/invention-project";
import type { Power } from "@/modules/powers/domain/types";

const immune = EFFECTS.find(({ id }) => id === "imunidade")!;
const removable = getHandbookModifierDefinition("removivel")!;
const root: Power = {
  id: "root", name: "Configuração principal", rank: 10, effects: [immune],
  descriptors: [], modifiers: [{ id: "remove", modifierId: "removivel", modifier: removable }],
};
const alternative: Power = {
  ...root, id: "secondary", name: "Opção original fictícia", rank: 5, modifiers: [],
};
const array = { ...root, alternatives: [alternative] };
const character: CharacterBudgetInput = {
  powerLevel: 10, extraPoints: 0, attributes: [], advantages: [], skills: [], powers: [], assets: [],
  defenses: { aparar: 0, esquiva: 0, resistencia: 0, fortitude: 0, vontade: 0 },
};

describe("audited fictional invention recipes", () => {
  it("freezes one certified whole mode without an alternate fee or any Removable discount", () => {
    const primary = inspectInventionRecipe(array, 10, "root");
    const other = inspectInventionRecipe(array, 10, "secondary");
    expect(primary.recipe.auditedPowerPointCost).toBe(10);
    expect(other.recipe.auditedPowerPointCost).toBe(5);
    expect(other.build).not.toHaveProperty("alternatives");
    expect(primary.build.modifiers).toEqual([]);
    expect(() => inspectInventionRecipe(array, 10)).toThrow(/modo certificado/);
    expect(() => inspectInventionRecipe({ ...root, alternatives: [{ ...alternative, rank: 11 }] }, 10, "secondary"))
      .toThrow(/modo certificado/);
  });

  it("applies audited 10 PP to the existing Inventor and Ritualist work plans", () => {
    const { recipe } = inspectInventionRecipe(root, 10, undefined);
    const cost = recipe.auditedPowerPointCost;
    expect(createInventionWorkPlan({ method: "inventor", step: "design", auditedPowerPointCost: cost }))
      .toMatchObject({ difficulty: 20, work: { amount: 36_000 }, checkVisibility: "gm" });
    expect(createInventionWorkPlan({ method: "inventor", step: "execute", auditedPowerPointCost: cost }).work.amount).toBe(144_000);
    expect(createInventionWorkPlan({ method: "inventor", step: "jury-rig", auditedPowerPointCost: cost }))
      .toMatchObject({ difficulty: 25, work: { unit: "rounds", amount: 10 }, heroPointCost: 1, routineAllowed: false });
    expect(createInventionWorkPlan({ method: "ritualista", step: "design", auditedPowerPointCost: cost }).work.amount).toBe(144_000);
    expect(createInventionWorkPlan({ method: "ritualista", step: "execute", auditedPowerPointCost: cost }).work.amount).toBe(6_000);
  });

  it("keeps the narrow temporary Transform mode but refuses a free-form rate", () => {
    const transform = EFFECTS.find(({ id }) => id === "transformacao")!;
    const narrow: Power = { ...root, effects: [transform], rank: 3, modifiers: [] };
    expect(inspectInventionRecipe(narrow, 10).recipe.auditedPowerPointCost).toBe(6);
    expect(() => inspectInventionRecipe({ ...narrow, effectOptions: { transformacao: { ppCost: 5 } } }, 10))
      .toThrow(/custo/);
  });

  it("allows only an unowned completed device, with exactly the approved removable budget", () => {
    const { recipe, build } = inspectInventionRecipe(root, 10);
    const project: InventionProject = {
      id: "fixture-project", ownerId: "owner", gmId: "gm", recipe, method: "inventor",
      phase: "spent", clock: 180_000, flawedDesign: false, mishapCandidate: false,
      plan: createInventionWorkPlan({ method: "inventor", step: "execute", auditedPowerPointCost: 10 }),
    };
    const { quote } = quoteInventionPurchase(project, build, 10, "normal", []);
    expect(quote).toMatchObject({ points: 8, undiscountedPoints: 10 });
    expect(planInventionPurchase(character, project, build, quote).asset)
      .toMatchObject({ pointCost: 8, deviceRemovability: "removable" });
    expect(quoteInventionPurchase(project, build, 10, "easy", []).quote.points).toBe(6);
    expect(() => planInventionPurchase(character, project, build, { ...quote, points: 1 })).toThrow(/orçamento mudou/);
    expect(() => quoteInventionPurchase({ ...project, method: "ritualista" }, build, 10, "normal", [])).toThrow(/dispositivo/);
    expect(() => quoteInventionPurchase({ ...project, flawedDesign: true }, build, 10, "normal", [])).toThrow(/dispositivo/);
    expect(() => quoteInventionPurchase(project, build, 10, "normal", [array])).toThrow(/segunda cópia/);
  });
});
