import { findBuildTrait, readEnhancedBuildRows } from "@/modules/powers/domain/enhanced-trait-build";
import { CARACTERISTICA_CATEGORIES } from "@/lib/powers/effect-constants";
import { getPowerEffectProfile, type Power } from "../../powers";

export type EnhancedTraitKind = "ability" | "defense" | "skill";

export interface EnhancedTraitSource {
  powerId: string;
  kind: EnhancedTraitKind | "mixed";
  pointsPerRank: 2 | 1 | 0.5 | 0;
  additions: readonly { traitId: string; rank: number; kind?: EnhancedTraitKind }[];
}

const initialKinds = { habilidades: "ability", defesas: "defense", pericias: "skill" } as const;
const manualSkills = new Set(["COMBATE_DISTANCIA", "COMBATE_CORPO_A_CORPO", "ESPECIALIDADE"]);

export function isSupportedEnhancedTrait(kind: EnhancedTraitKind, traitId: string): boolean {
  return Object.entries(initialKinds).some(([id, candidate]) => candidate === kind &&
    CARACTERISTICA_CATEGORIES.some((category) => category.id === id &&
      category.items.some((item) => item.id === traitId))) &&
    traitId !== "INICIATIVA" && (kind !== "skill" || !manualSkills.has(traitId));
}

/** Deluxe pp.158–159. Each purchased rank enhances one resolved base trait.
 * A category name alone, a specialty family or unrelated traits are not grants.
 */
export function readBasicEnhancedTraitSource(power: Power): EnhancedTraitSource | undefined {
  const effectId = "caracteristica-aumentada";
  if (power.effects.length !== 1 || power.effects[0].id !== effectId ||
    power.modifiers.length || power.alternatives?.length || power.primaryArrangementName !== undefined) return;
  const options = power.effectOptions?.[effectId];
  if (options?.enhancedTraitRows !== undefined) {
    let profile;
    try { profile = getPowerEffectProfile(power, effectId); } catch { return; }
    if (profile.action !== "livre" || profile.range !== "pessoal" || profile.duration !== "sustentado") return;
    const rows = readEnhancedBuildRows(options);
    if (!rows) return;
    const changes = rows.flatMap(({ traitId, rank, reductions }) => [
      { traitId, rank },
      ...reductions.map((loss) => ({ traitId: loss.traitId, rank: -loss.rank })),
    ]);
    const additions: EnhancedTraitSource["additions"][number][] = [];
    if (changes.length > 24) return;
    for (const change of changes) {
      const trait = findBuildTrait(change.traitId);
      if (!trait || trait.kind === "advantage" || trait.specialty ||
          !isSupportedEnhancedTrait(trait.kind, trait.id)) return;
      additions.push({ ...change, kind: trait.kind });
    }
    return { powerId: power.id, kind: "mixed", pointsPerRank: 0, additions };
  }
  if (!options || Object.keys(power.effectOptions ?? {}).length !== 1 ||
    Object.keys(options).some((key) => !["rank", "selections", "ppCost", "sub"].includes(key))) return;
  try {
    const profile = getPowerEffectProfile(power, effectId);
    const rank = profile.rank;
    if (profile.action !== "livre" || profile.range !== "pessoal" ||
        profile.duration !== "sustentado" || !Number.isSafeInteger(rank) || rank < 1) return;
    const raw = options.selections;
    if (raw !== undefined && (raw === null || typeof raw !== "object" || Array.isArray(raw))) return;
    let pairs = raw ? Object.entries(raw) as [string, unknown][] : [];
    if (!pairs.length && typeof options.sub === "string" && options.sub) pairs = [[options.sub, rank]];
    else if (options.sub !== undefined && options.sub !== "") return;
    if (!pairs.length || pairs.length > 20 || pairs.some(([, delta]) =>
        typeof delta !== "number" || !Number.isSafeInteger(delta) || delta < 1 || delta > rank)) return;
    const additions = pairs.map(([traitId, delta]) => ({ traitId, rank: delta as number }));
    if (additions.reduce((total, row) => total + row.rank, 0) !== rank) return;
    for (const category of CARACTERISTICA_CATEGORIES) {
      if (!Object.hasOwn(initialKinds, category.id) ||
          !additions.every(({ traitId }) => category.items.some((item) => item.id === traitId))) continue;
      const kind = initialKinds[category.id as keyof typeof initialKinds];
      if (additions.some(({ traitId }) => !isSupportedEnhancedTrait(kind, traitId))) return;
      const cost = category.cost;
      if ((cost !== 2 && cost !== 1 && cost !== 0.5) ||
          (options.ppCost ?? power.effects[0].baseCost) !== cost) return;
      return { powerId: power.id, kind, pointsPerRank: cost, additions };
    }
  } catch {
    // Report unsupported profiles rather than silently enabling corrupted data.
  }
}

export function equalEnhancedTraitAllocation(left: EnhancedTraitSource, right: EnhancedTraitSource): boolean {
  return left.powerId === right.powerId && left.kind === right.kind &&
    left.pointsPerRank === right.pointsPerRank && left.additions.length === right.additions.length &&
    left.additions.every((entry) => right.additions.some(({ traitId, rank, kind }) => entry.traitId === traitId && entry.rank === rank && entry.kind === kind));
}
