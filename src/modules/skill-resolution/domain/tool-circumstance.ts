import { hasPositiveAdvantage, type AdvantageInstance } from "../../advantages";
import type { CheckModifier } from "../../check-resolution";

export const toolAvailabilityChoices = [
  { value: "adequate", label: "Ferramentas adequadas" },
  { value: "improvised", label: "Ferramentas improvisadas" },
  { value: "none", label: "Nenhuma ferramenta" },
] as const;

export type ToolAvailability = (typeof toolAvailabilityChoices)[number]["value"];

export function isToolAvailability(value: unknown): value is ToolAvailability {
  return toolAvailabilityChoices.some((choice) => choice.value === value);
}

/** Deluxe Handbook, p. 137. Does not replace actual materials or enable impossible tasks. */
export function getToolCircumstanceModifiers(
  availability: ToolAvailability,
  advantages: readonly AdvantageInstance[] = [],
  penaltyLabel = "Sem ferramentas adequadas",
): CheckModifier[] {
  if (availability === "adequate") return [];
  if (!hasPositiveAdvantage(advantages, "ferramentas_improvisadas"))
    return [{ label: penaltyLabel, value: -5 }];
  return availability === "none"
    ? [{ label: "Ferramentas Improvisadas: sem ferramentas", value: -2 }]
    : [];
}
