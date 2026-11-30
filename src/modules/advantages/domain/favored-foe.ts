import type { AdvantageInstance } from "./types";

export const FAVORED_FOE_CATEGORIES = {
  animal: "Animais", alien: "Alienígenas", construct: "Construtos", mutant: "Mutantes", undead: "Mortos-vivos",
  soldier: "Soldados", police: "Policiais", yakuza: "Yakuza",
} as const;
export type FavoredFoeCategory = keyof typeof FAVORED_FOE_CATEGORIES;
export type FavoredFoeFocus = { category: FavoredFoeCategory } | { category: "custom"; label: string };

const norm = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g, " ");
const broad = new Set(["humanos", "humanas", "humano", "humana", "human", "humans", "vilao", "viloes",
  "vilas", "villain", "villains", "inimigos", "enemies", "pessoas", "todos", "qualquer pessoa", "all", "everyone"]);

export function parseFavoredFoeFocus(value: unknown): FavoredFoeFocus | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const item = value as Record<string, unknown>;
  if (!Object.hasOwn(item, "category") || typeof item.category !== "string") return undefined;
  if (Object.hasOwn(FAVORED_FOE_CATEGORIES, item.category) && Object.keys(item).length === 1)
    return { category: item.category as FavoredFoeCategory };
  if (item.category !== "custom" || Object.keys(item).length !== 2 || !Object.hasOwn(item, "label") ||
      typeof item.label !== "string" || item.label.length > 72) return undefined;
  const label = norm(item.label);
  if (label.length < 3 || !/^[\p{L}\p{N}][\p{L}\p{N} -]+$/u.test(label) || broad.has(label))
    return undefined;
  return { category: "custom", label: item.label.trim().replace(/\s+/g, " ") };
}

export function hasMatchedFavoredFoe(advantages: readonly AdvantageInstance[], target: FavoredFoeFocus): boolean {
  const validTarget = parseFavoredFoeFocus(target);
  const entries = advantages.filter((item) => item.advantageId === "inimigo_favorito" && item.ranks === 1);
  const configured = entries.length === 1 ? parseFavoredFoeFocus(entries[0].favoredFoeFocus) : undefined;
  if (!configured || !validTarget || configured.category !== validTarget.category) return false;
  return configured.category !== "custom" || (validTarget.category === "custom" && norm(configured.label) === norm(validTarget.label));
}
