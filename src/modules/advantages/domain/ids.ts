import type { AdvantageInstance } from "./types";

export const TEAMWORK_ADVANTAGE_ID = "trabalho_em_equipe" as const;

export function hasPositiveAdvantage(
  advantages: readonly AdvantageInstance[] | undefined,
  advantageId: string,
): boolean {
  return (
    advantages?.some(
      (advantage) =>
        advantage.advantageId === advantageId && advantage.ranks > 0,
    ) ?? false
  );
}
