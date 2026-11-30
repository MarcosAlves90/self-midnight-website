/** Assessment, Deluxe p. 132. Only this projection reaches the owner.
 * Totals, opposed dice and both sheets stay in the GM's adjudication. */
export type RelativeBonus = "lower" | "equal" | "higher";
type BonusComparison = Readonly<{ id: string; label: string; own: number; opponent: number }>;
export interface AssessmentInput {
  comparisons: readonly BonusComparison[];
  outcome: "success" | "failure";
  degree: number;
  exactBonusIds?: readonly string[];
  misdirection?: readonly { id: string; relative: RelativeBonus }[];
}
export type AssessmentReport =
  | { kind: "nothing-learned" }
  | { kind: "comparison"; bonuses: readonly { id: string; label: string; relative: RelativeBonus; exact?: number }[] };

export function projectAssessmentReport(input: AssessmentInput): AssessmentReport {
  const { comparisons, degree, outcome, exactBonusIds = [], misdirection = [] } = input;
  if (!Number.isSafeInteger(degree) || degree < 1 || !Array.isArray(comparisons) ||
    comparisons.length > 24 || comparisons.some(({ id, label, own, opponent }) =>
      !id.trim() || !label.trim() || !Number.isSafeInteger(own) || !Number.isSafeInteger(opponent)) ||
    new Set(comparisons.map(({ id }) => id)).size !== comparisons.length)
    throw new Error("Comparações de Avaliação inválidas.");
  const exact = new Set(exactBonusIds);
  const trustedIds = new Set(comparisons.map(({ id }) => id));
  if (exact.size !== exactBonusIds.length || [...exact].some((id) => !trustedIds.has(id)) ||
    (outcome === "success" ? exact.size > degree - 1 : exact.size !== 0))
    throw new Error("A graduação do teste não permite revelar estes bônus exatos.");
  const guessed = new Map(misdirection.map(({ id, relative }) => [id, relative]));
  if (guessed.size !== misdirection.length ||
    [...guessed].some(([id, relative]) => !trustedIds.has(id) ||
      (relative !== "lower" && relative !== "equal" && relative !== "higher")) ||
    (guessed.size > 0 && (outcome !== "failure" || degree < 2)))
    throw new Error("Apenas o mestre pode aplicar a informação falsa numa falha de dois graus ou mais.");
  if (outcome === "failure") {
    if (!guessed.size) return { kind: "nothing-learned" };
    const bonuses = comparisons.flatMap(({ id, label }) => {
      const relative = guessed.get(id);
      return relative === undefined ? [] : [{ id, label, relative }];
    });
    return { kind: "comparison", bonuses };
  }
  if (outcome !== "success") throw new Error("Resultado de Avaliação inválido.");
  return { kind: "comparison", bonuses: comparisons.map(({ id, label, own, opponent }) => ({
    id, label, relative: opponent < own ? "lower" : opponent > own ? "higher" : "equal",
    ...(exact.has(id) ? { exact: opponent } : {}),
  })) };
}
