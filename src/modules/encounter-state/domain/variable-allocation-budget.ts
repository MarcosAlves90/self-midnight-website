/** Handbook pp. 184–185: 7 PP buy one rank, which provides a 5 PP pool.
 * This table receives committed GM-approved candidates with computed costs,
 * not a cost, descriptor or new power object submitted by the caller. */
export type ApprovedVariableCandidate = Readonly<{
  id: string;
  scope: string;
  computedCost: number;
  legalAtPowerLevel: boolean;
}>;

export function allocateVariablePool(
  rank: number, scope: string, approved: readonly ApprovedVariableCandidate[], selection: readonly string[],
): { readonly available: number; readonly spent: number; readonly ids: readonly string[] } {
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > Math.floor(Number.MAX_SAFE_INTEGER / 7) ||
      !scope || scope !== scope.trim()) throw new Error("A fonte Variável precisa de uma graduação e um escopo válidos.");
  if (selection.length > 20 || new Set(selection).size !== selection.length)
    throw new Error("Selecione opções distintas do repertório de Variável.");
  const budget = rank * 5;
  let spent = 0;
  for (const id of selection) {
    const matches = approved.filter((candidate) => candidate.id === id);
    const option = matches[0];
    if (!id || matches.length !== 1 || option.scope !== scope || option.legalAtPowerLevel !== true ||
        !Number.isSafeInteger(option.computedCost) || option.computedCost < 1)
      throw new Error("A opção não foi aprovada para este escopo ou supera os limites da ficha.");
    if (option.computedCost > budget - spent) throw new Error("A configuração excede o orçamento de Variável.");
    spent += option.computedCost;
  }
  return { available: budget - spent, spent, ids: [...selection] };
}
