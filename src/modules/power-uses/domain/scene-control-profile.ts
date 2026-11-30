import type { SceneEnvironmentKind, SceneEnvironmentTier } from "../../encounter-state/domain/scene-environment-field";
import { getEnvironmentRadiusFeet } from "../../encounter-state/domain/scene-environment-field";
import { getPowerEffectProfile } from "../../powers/domain/power-effect-profile";
import type { Power } from "../../powers/domain/types";

type BasicScenePower = { readonly powerId: string; readonly rank: number };
export type SceneControlProfile = BasicScenePower & (
  | { readonly kind: "environment"; readonly mode: SceneEnvironmentKind; readonly tier: SceneEnvironmentTier }
  | { readonly kind: "summon"; readonly templateId: string }
  | { readonly kind: "variable"; readonly scope: string }
);

const environmentKinds = ["heat", "cold", "light", "visibility", "impeded-movement"] as const;
const validKey = (value: unknown): value is string => typeof value === "string" &&
  value.length > 0 && value.length <= 320 && value.trim() === value && !/[\/\p{C}]/u.test(value);

/** Reviews the purchased basic effect only. Templates and allowed Variable
 * candidates are a separate trusted GM record; never derived from client text. */
export function readSceneControlProfile(power: Power): SceneControlProfile | undefined {
  const id = power.effects[0]?.id;
  if ((id !== "ambiente" && id !== "invocar" && id !== "variavel") ||
      !validKey(power.id) || power.effects.length !== 1 || power.modifiers.length || power.alternatives?.length) return;
  let base;
  try { base = getPowerEffectProfile(power, id); } catch { return; }
  if (!Number.isSafeInteger(base.rank) || base.rank < 1 || base.rank > Math.floor(Number.MAX_SAFE_INTEGER / 15) ||
      base.action !== "padrao" || base.duration !== "sustentado" || base.reactionTrigger) return;
  const scope = power.effectOptions && Object.hasOwn(power.effectOptions, id) ? power.effectOptions[id] : undefined;
  const price = scope?.ppCost ?? base.effect.baseCost;
  const shared = { powerId: power.id, rank: base.rank };
  if (id === "ambiente" && base.range === "graduacao" && getEnvironmentRadiusFeet(base.rank) !== undefined) {
    const mode = environmentKinds.find((candidate) => candidate === scope?.sceneEnvironmentMode);
    return mode && (price === 1 || price === 2) ? { ...shared, kind: "environment", mode, tier: price } : undefined;
  }
  if (id === "invocar" && base.range === "perto" && price === 2 && validKey(scope?.summonTemplateId))
    return { ...shared, kind: "summon", templateId: scope.summonTemplateId };
  if (id === "variavel" && base.range === "pessoal" && price === 7 && validKey(scope?.variableScope))
    return { ...shared, kind: "variable", scope: scope.variableScope };
}
