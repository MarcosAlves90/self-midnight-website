import type { AdvantageInstance } from "./types";

export const FAVORED_ENVIRONMENTS = {
  air: "Em pleno ar", underwater: "Debaixo d’água", space: "No espaço",
  "extreme-heat": "Calor extremo", "extreme-cold": "Frio extremo",
  jungle: "Selva", woodlands: "Floresta",
} as const;

export type FavoredEnvironment = keyof typeof FAVORED_ENVIRONMENTS;
export type FavoredEnvironmentFocus = { environment: FavoredEnvironment } | { environment: "custom"; label: string };
export type FavoredEnvironmentMode = "attack" | "active-defense";

const normal = (label: string) => label.normalize("NFKD").replace(/\p{M}/gu, "").trim()
  .replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

export function parseFavoredEnvironmentFocus(input: unknown): FavoredEnvironmentFocus | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const item = input as Record<string, unknown>;
  if (!Object.hasOwn(item, "environment") || typeof item.environment !== "string") return undefined;
  if (Object.hasOwn(FAVORED_ENVIRONMENTS, item.environment) && Object.keys(item).length === 1)
    return { environment: item.environment as FavoredEnvironment };
  if (item.environment !== "custom" || Object.keys(item).length !== 2 || !Object.hasOwn(item, "label") ||
    typeof item.label !== "string" || item.label.length > 72) return undefined;
  const label = normal(item.label);
  if (label.length < 3 || !/^[\p{L}\p{N}][\p{L}\p{N} -]+$/u.test(label) ||
    ["qualquer lugar", "todos os lugares", "em qualquer lugar", "anywhere", "any environment"].includes(label)) return undefined;
  return { environment: "custom", label: item.label.trim().replace(/\s+/g, " ") };
}

export function hasMatchingEnvironment(advantages: readonly AdvantageInstance[], input: FavoredEnvironmentFocus): boolean {
  const entries = advantages.filter((item) => item.advantageId === "ambiente_favorito");
  const purchased = entries.length === 1 && entries[0].ranks === 1
    ? parseFavoredEnvironmentFocus(entries[0].favoredEnvironmentFocus) : undefined;
  const actual = parseFavoredEnvironmentFocus(input);
  if (!purchased || !actual || purchased.environment !== actual.environment) return false;
  return purchased.environment !== "custom" ||
    (actual.environment === "custom" && normal(purchased.label) === normal(actual.label));
}
