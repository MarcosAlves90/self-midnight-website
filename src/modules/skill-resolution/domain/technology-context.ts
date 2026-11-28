import type { CheckModifier } from "../../check-resolution";

export type TechnologyUse = "operate-device" | "build-item" | "repair-item";
export type TechnologyOptions = {
  complexity: 0 | 1 | 2 | 3;
  noTools: boolean;
  hurry: boolean;
};

export const defaultTechnologyOptions: TechnologyOptions = {
  complexity: 0,
  noTools: false,
  hurry: false,
};

export function buildTechnologyDifficulty(
  use: TechnologyUse,
  options = defaultTechnologyOptions,
): { dc: number; time?: string; modifiers: CheckModifier[] } {
  const modifiers: CheckModifier[] = [];
  if (options.noTools)
    modifiers.push({ label: "Sem ferramentas adequadas", value: -5 });
  if (use === "operate-device")
    return { dc: 10 + 5 * options.complexity, modifiers };

  if (options.hurry)
    modifiers.push({ label: "Reduzir o tempo em uma graduação", value: -5 });
  const repair = use === "repair-item";
  const timeRank = 10 + 2 * options.complexity - (repair ? 2 : 0) - (options.hurry ? 1 : 0);
  const timeByRank: Record<number, string> = {
    7: "15 minutos", 8: "30 minutos", 9: "1 hora", 10: "2 horas",
    11: "4 horas", 12: "8 horas", 13: "16 horas", 14: "24 horas",
    15: "2 dias", 16: "4 dias",
  };
  return { dc: (repair ? 10 : 15) + 5 * options.complexity, time: timeByRank[timeRank], modifiers };
}
