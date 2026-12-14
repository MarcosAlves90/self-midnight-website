import type { CharacterBudgetInput } from "@/modules/character-build/domain/types";
import type { CharacterAsset } from "@/modules/character-assets";
import { deriveCanonicalAssetPrice } from "@/modules/character-assets/domain/canonical-asset-pricing";
import { planCanonicalAssetEdit } from "@/modules/character-assets/domain/plan-canonical-asset-edit";
import { getHandbookModifierDefinition } from "@/modules/powers/domain/handbook-modifier-catalog";
import type { Power } from "@/modules/powers/domain/types";
import type { InventionProject } from "@/modules/advantages/domain/invention-project";
import { inspectInventionRecipe, type FrozenInventionBuild } from "./invention-recipe";

export type InventionRemovableMode = "normal" | "easy";
export interface InventionPurchaseQuote {
  projectId: string;
  mode: InventionRemovableMode;
  points: number;
  undiscountedPoints: number;
  assetId: string;
  powerId: string;
}

export function quoteInventionPurchase(
  project: InventionProject, build: FrozenInventionBuild, powerLevel: number,
  mode: InventionRemovableMode, existing: readonly Power[],
) {
  if (project.method === "ritualista" || project.flawedDesign ||
      (project.phase !== "ready" && project.phase !== "spent"))
    throw new Error("Somente um dispositivo concluído e comprovado pode se tornar permanente.");
  if (existing.some((power) =>
      power.id === build.id || power.alternatives?.some((member) => member.id === build.id)))
    throw new Error("A ficha já possui este poder. Não é preciso adquirir uma segunda cópia.");
  if (mode !== "normal" && mode !== "easy")
    throw new Error("Escolha a modalidade de Removível.");
  const temporary = inspectInventionRecipe(build, powerLevel, undefined);
  if (temporary.recipe.auditedPowerPointCost !== project.recipe.auditedPowerPointCost)
    throw new Error("O custo auditado do projeto não corresponde mais à configuração congelada.");
  const powerId = "invention-power-" + project.id;
  const assetId = "invention-device-" + project.id;
  const modifier = getHandbookModifierDefinition("removivel");
  if (!modifier) throw new Error("A regra de Removível não está disponível.");
  const power: Power = { ...temporary.build, id: powerId, modifiers: [
    ...temporary.build.modifiers, { id: "invention-removable-" + project.id,
      modifierId: modifier.id, modifier, options: { removableMode: mode } },
  ] };
  const initial: CharacterAsset = { id: assetId, kind: "device", name: build.name,
    pointCost: 0, linkedPowerIds: [powerId] };
  const derived = deriveCanonicalAssetPrice(initial, { assets: [], powers: [power] });
  if (derived.status !== "derived" || derived.unit !== "PP" || !derived.removability)
    throw new Error("A aquisição não tem um custo canônico em PP.");
  const quote: InventionPurchaseQuote = {
    projectId: project.id, mode, points: derived.points, undiscountedPoints: derived.gross, assetId, powerId,
  };
  return { quote, power, asset: { ...initial, pointCost: derived.points } };
}

export function planInventionPurchase(
  sheet: CharacterBudgetInput, project: InventionProject, build: FrozenInventionBuild,
  approved: InventionPurchaseQuote,
) {
  const { quote, power, asset } = quoteInventionPurchase(project, build, sheet.powerLevel, approved.mode, sheet.powers);
  if (quote.projectId !== approved.projectId || quote.points !== approved.points ||
      quote.assetId !== approved.assetId || quote.powerId !== approved.powerId ||
      quote.undiscountedPoints !== approved.undiscountedPoints)
    throw new Error("O orçamento mudou. Peça uma nova aprovação ao mestre.");
  const plan = planCanonicalAssetEdit(sheet, asset, { unit: "PP", points: quote.points }, { type: "add", power });
  if (plan.status !== "ready")
    throw new Error(plan.reason === "pp-overflow" ? "A ficha não tem PP suficientes para adquirir o dispositivo."
      : "A aquisição precisa de um custo, efeito e NP válidos.");
  return { quote, asset: plan.asset, power };
}
