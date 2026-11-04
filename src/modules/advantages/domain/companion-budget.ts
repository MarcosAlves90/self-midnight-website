export type CompanionAdvantageId = "capanga" | "sidekick";
export type CompanionKind = "minion" | "sidekick";

export interface CompanionPowerPointBudget {
  advantageId: CompanionAdvantageId;
  kind: CompanionKind;
  pointsPerRank: 5 | 15;
  powerPoints: number;
}

const COMPANION_BUDGETS: Readonly<
  Record<CompanionAdvantageId, Omit<CompanionPowerPointBudget, "powerPoints">>
> = {
  capanga: {
    advantageId: "capanga",
    kind: "minion",
    pointsPerRank: 15,
  },
  sidekick: {
    advantageId: "sidekick",
    kind: "sidekick",
    pointsPerRank: 5,
  },
};

export function getCompanionPowerPointBudget(
  advantageId: string,
  rank: number,
): CompanionPowerPointBudget | undefined {
  const budget = COMPANION_BUDGETS[advantageId as CompanionAdvantageId];
  if (budget === undefined || !Number.isInteger(rank) || rank < 1) {
    return undefined;
  }

  return {
    ...budget,
    powerPoints: rank * budget.pointsPerRank,
  };
}
