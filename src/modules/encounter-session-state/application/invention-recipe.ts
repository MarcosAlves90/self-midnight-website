import { getPowerEffectProfile } from "@/modules/powers/domain/power-effect-profile";
import { deriveCanonicalAssetPrice, deriveCanonicalTemporaryPowerCost } from "@/modules/character-assets/domain/canonical-asset-pricing";
import { calculatePowerCostDomain, isRemovableModifier } from "@/modules/powers/domain/power-cost";
import type { Power } from "@/modules/powers/domain/types";
import {
  attackEffectFitsPowerLevel, getPowerLimitEvaluations, inventionEffectNeedsReview,
  getPowerReactionActionViolations, getPowerReactionTriggerViolations,
} from "@/modules/powers/domain/power-validation";

export type FrozenInventionBuild = Pick<Power,
  "id" | "name" | "effects" | "modifiers" | "effectOptions" | "rank" | "descriptors" | "effectDescriptors">;

export function inventionRecipeReview(build: FrozenInventionBuild) {
  const names = new Map(build.effects.map(({ id, name }) => [id, name]));
  return {
    descriptors: [...build.descriptors],
    effects: build.effects.map(({ id, name }) => {
      const profile = getPowerEffectProfile(build, id);
      const options = build.effectOptions?.[id];
      return {
        id, label: name, rank: profile.rank, action: profile.action, range: profile.range, duration: profile.duration,
        descriptors: [...(build.effectDescriptors?.[id] ?? [])],
        ...(options?.customName ? { customName: options.customName } : {}),
        ...(options?.description ? { description: options.description } : {}),
        ...(typeof options?.sub === "string" && options.sub ? { sub: options.sub } : {}),
        ...(options?.attackProfileSkillId ? { attackProfileSkillId: options.attackProfileSkillId } : {}),
      };
    }),
    modifiers: build.modifiers.map((entry) => {
      const scope = entry.appliesTo ?? entry.modifier.appliesTo;
      return {
        id: entry.id, label: entry.modifier.name,
        rank: typeof entry.options?.rank === "number" ? entry.options.rank : 1,
        scope: scope === undefined ? null : scope.flatMap((id) => names.has(id) ? [names.get(id)!] : []),
        ...(entry.customDescription ? { description: entry.customDescription } : {}),
      };
    }),
  };
}


function canonicalPrice(power: Power) {
  return deriveCanonicalAssetPrice({
    id: "invention-quote-only", name: power.name, kind: "device", pointCost: 0, linkedPowerIds: [power.id],
  }, { assets: [], powers: [power] });
}

/** A verified array can supply one independent build. No array switch,
 * discount, other member or inherited Removable enters the frozen recipe. */
export function selectInventionMode(power: Power, modeId?: string): Power | undefined {
  if (!Array.isArray(power.effects) || !Array.isArray(power.modifiers) ||
      (power.alternatives !== undefined && !Array.isArray(power.alternatives))) return;
  if (!power.alternatives?.length) return modeId === undefined ? power : undefined;
  if (modeId === undefined || canonicalPrice(power).status !== "derived") return;
  const picked = modeId === power.id ? power : power.alternatives.find(({ id }) => id === modeId);
  if (!picked) return;
  const { alternatives: _alternates, primaryArrangementName, ...member } = picked;
  return {
    ...member,
    name: modeId === power.id && primaryArrangementName?.trim() ? primaryArrangementName : member.name,
    modifiers: member.modifiers.filter(({ modifierId }) =>
      modifierId !== "efeito-alternativo-dinamico" && modifierId !== "efeito-alternativo"),
  };
}

export function inspectInventionRecipe(
  input: Power | undefined, powerLevel: number, modeId?: string,
  options?: { approvedAttackBonuses?: Readonly<Record<string, number>> },
) {
  const power = input && selectInventionMode(input, modeId);
  if (!power || !Number.isSafeInteger(powerLevel) || powerLevel < 1 || !power.effects.length ||
      getPowerReactionActionViolations(power).length || getPowerReactionTriggerViolations(power).length)
    throw new Error("Escolha uma configuração válida; arranjos exigem um modo certificado.");
  const build: FrozenInventionBuild = structuredClone({
    id: power.id, name: power.name, effects: power.effects,
    modifiers: power.modifiers.filter((modifier) => !isRemovableModifier(modifier)),
    ...(power.effectOptions === undefined ? {} : { effectOptions: power.effectOptions }),
    ...(power.effectDescriptors === undefined ? {} : { effectDescriptors: power.effectDescriptors }),
    rank: power.rank, descriptors: power.descriptors,
  });
  const evaluations = getPowerLimitEvaluations(build, powerLevel);
  const attackBonuses: { effectId: string; label: string }[] = [];
  for (const effect of evaluations) {
    if (!Number.isSafeInteger(effect.rank) || effect.rank < 1)
      throw new Error("A graduação auditada do efeito não é válida.");
    if (effect.status === "exceeded")
      throw new Error("O efeito excede o limite de nível da série.");
    if (inventionEffectNeedsReview(effect, powerLevel))
      throw new Error("Não foi possível auditar o limite de NP deste efeito para a construção.");
    if (effect.status !== "not-evaluable" || effect.reason !== "attack-profile") continue;
    const approved = options?.approvedAttackBonuses;
    if (approved !== undefined && (!Object.hasOwn(approved, effect.effectId) ||
        !attackEffectFitsPowerLevel(effect.rank, approved[effect.effectId], powerLevel)))
      throw new Error("O mestre deve validar o bônus de ataque mais a graduação no limite de NP.");
    attackBonuses.push({
      effectId: effect.effectId,
      label: build.effects.find(({ id }) => id === effect.effectId)?.name ?? effect.effectId,
    });
  }
  const canonical = deriveCanonicalTemporaryPowerCost(build);
  const cost = calculatePowerCostDomain(build.effects, build.modifiers, build.effectOptions ?? {}, build.rank, false);
  if (!Number.isSafeInteger(cost) || cost < 1 || canonical !== cost)
    throw new Error("O custo em pontos de poder não pôde ser auditado.");
  const effects = evaluations.map(({ effectId, rank }) => ({
    label: build.effects.find(({ id }) => id === effectId)?.name ?? effectId,
    rank,
  }));
  return { recipe: { id: build.id, label: build.name, auditedPowerPointCost: cost },
    build, attackBonuses, effects };
}
