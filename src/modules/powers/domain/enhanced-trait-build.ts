import { CARACTERISTICA_CATEGORIES } from "@/lib/powers/effect-constants";
import { advantageCatalog } from "@/modules/advantages/catalog";
import type { EffectOptions } from "./types";

export const ENHANCED_TRAIT_ID = "caracteristica-aumentada";
export const REDUCED_TRAIT_ID = "caracteristica-diminuida";
export type BuildTraitKind = "ability" | "defense" | "skill" | "advantage";

const categories = {
  habilidades: "ability",
  defesas: "defense",
  pericias: "skill",
} as const;
const specialtySkills = new Set([
  "COMBATE_DISTANCIA",
  "COMBATE_CORPO_A_CORPO",
  "ESPECIALIDADE",
]);
const specialtyAdvantages = new Set([
  "esforco_supremo",
  "maestria_em_pericia",
  "inimigo_favorito",
  "ambiente_favorito",
  "beneficio",
  "fascinar",
  "segunda_chance",
  "critico_aprimorado",
  "ataque_preciso",
  "atordoar",
  "linguista",
]);

const oneRankPerSpecialty = new Set([
  "esforco_supremo",
  "maestria_em_pericia",
  "segunda_chance",
]);

export const buildTraits = [
  ...CARACTERISTICA_CATEGORIES.flatMap(({ id, items, cost }) => {
    if (id !== "habilidades" && id !== "defesas" && id !== "pericias")
      return [];
    return items
      .filter(({ id }) => id !== "INICIATIVA")
      .map((item) => ({
        ...item,
        kind: categories[id],
        cost,
        maxRank: 20,
        specialty: specialtySkills.has(item.id),
      }));
  }),
  ...Object.values(advantageCatalog).flatMap((advantage) =>
    advantage
      ? [
          {
            id: advantage.id,
            label: advantage.name,
            kind: "advantage" as const,
            cost: 1,
            maxRank:
              advantage.ranked && !oneRankPerSpecialty.has(advantage.id)
                ? (advantage.maxRanks ?? 20)
                : 1,
            specialty: specialtyAdvantages.has(advantage.id),
          },
        ]
      : [],
  ),
];

export const findBuildTrait = (id: string) =>
  buildTraits.find((trait) => trait.id === id);

export interface EnhancedBuildRow {
  id?: string;
  traitId: string;
  rank: number;
  specialty?: string;
  reductions: readonly ReducedBuildRow[];
}

export interface ReducedBuildRow {
  traitId: string;
  rank: number;
}

const specialtyKey = (value: string) =>
  value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR");

export function enhancedTraitScopeKey({
  id,
  traitId,
  specialty,
}: EnhancedBuildRow) {
  if (id) return "row:" + id;
  return specialty?.trim() ? traitId + ":" + specialtyKey(specialty) : traitId;
}

export const MAX_ENHANCED_ROWS = 24;

const validRank = (value: unknown, maxRank: number): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 1 &&
  value <= maxRank;

export function readEnhancedBuildRows(
  options: EffectOptions,
  draft = false,
): EnhancedBuildRow[] | undefined {
  const input = options.enhancedTraitRows;
  if (
    !Array.isArray(input) ||
    (!draft && input.length === 0) ||
    input.length > MAX_ENHANCED_ROWS
  )
    return;
  const gained = new Set<string>();
  const gainKeys = new Set<string>();
  const rowKeys = new Set<string>();
  const lost = new Set<string>();
  const rows: EnhancedBuildRow[] = [];
  for (const value of input) {
    if (
      !value ||
      typeof value !== "object" ||
      typeof value.traitId !== "string"
    )
      return;
    const {
      id,
      traitId,
      rank,
      specialty,
      reductions = [],
    } = value as EnhancedBuildRow;
    const trait = findBuildTrait(traitId);
    if (
      !trait ||
      !validRank(rank, trait.maxRank) ||
      (id !== undefined &&
        (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(id))) ||
      (!trait.specialty && gained.has(traitId)) ||
      (trait.specialty
        ? !(draft && specialty === undefined) &&
          (typeof specialty !== "string" ||
            (!draft && !specialty.trim()) ||
            specialty.length > 120)
        : specialty !== undefined) ||
      !Array.isArray(reductions) ||
      reductions.length > MAX_ENHANCED_ROWS
    )
      return;
    const verifiedSpecialty =
      typeof specialty === "string" ? specialtyKey(specialty) : "";
    const gainKey = traitId + ":" + verifiedSpecialty;
    if (!draft && gainKeys.has(gainKey)) return;
    gainKeys.add(gainKey);
    const rowKey = enhancedTraitScopeKey({
      id,
      traitId,
      rank,
      specialty,
      reductions,
    });
    if (rowKeys.has(rowKey)) return;
    rowKeys.add(rowKey);
    gained.add(traitId);
    const checked: ReducedBuildRow[] = [];
    for (const loss of reductions) {
      if (!loss || typeof loss !== "object" || typeof loss.traitId !== "string")
        return;
      const reduced = findBuildTrait(loss.traitId);
      if (
        !reduced ||
        reduced.specialty ||
        !validRank(loss.rank, reduced.maxRank) ||
        lost.has(loss.traitId)
      )
        return;
      lost.add(loss.traitId);
      checked.push({ traitId: loss.traitId, rank: loss.rank });
    }
    rows.push({
      ...(id === undefined ? {} : { id }),
      traitId,
      rank,
      reductions: checked,
      ...(specialty === undefined
        ? {}
        : { specialty: draft ? specialty : specialty.trim() }),
    });
  }
  if ([...lost].some((id) => gained.has(id))) return;
  return rows;
}

/** Use the handbook PP:rank ladder with the project's existing 1:5 default floor. */
export function priceEnhancedRank(
  base: number,
  rank: number,
  step = 0,
): number {
  const position = base >= 1 ? base - 1 : 1 - 1 / base;
  const adjusted = position + step;
  return adjusted >= 0
    ? (adjusted + 1) * rank
    : rank / Math.min(5, 1 - adjusted);
}

export function getReducedTraitDiscount(row: EnhancedBuildRow): number {
  return Math.floor(
    row.reductions.reduce(
      (total, item) =>
        total + (findBuildTrait(item.traitId)?.cost ?? 0) * item.rank,
      0,
    ),
  );
}
