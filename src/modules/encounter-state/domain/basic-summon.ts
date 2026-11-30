/**
 * The base Summon case in the Handbook, pp. 180–182. The submitted budget
 * must be calculated from a GM-approved template, never from a claimed total.
 */
export interface ApprovedSummonTemplate {
  readonly id: string;
  readonly powerLevel: number;
  readonly spentPowerPoints: number;
  readonly hasMinions: boolean;
}

export function assertSummonBudget(rank: number, template: ApprovedSummonTemplate): void {
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > Math.floor(Number.MAX_SAFE_INTEGER / 15))
    throw new Error("Graduação de Invocar inválida.");
  if (!template.id || !Number.isSafeInteger(template.powerLevel) || template.powerLevel < 0 ||
      template.powerLevel > rank || !Number.isSafeInteger(template.spentPowerPoints) ||
      template.spentPowerPoints < 0 || template.spentPowerPoints > rank * 15 || template.hasMinions !== false) {
    throw new Error("O capanga precisa de uma ficha sem subordinados próprios, dentro do NP e dos pontos de Invocar.");
  }
}

export type BasicSummonSnapshot =
  | { readonly kind: "present"; readonly token: string; readonly createdRound: number; readonly lastMaintainedRound: number }
  | { readonly kind: "absent"; readonly canReturn: boolean };

export function summonCanAct(snapshot: BasicSummonSnapshot, round: number): boolean {
  return snapshot.kind === "present" && Number.isSafeInteger(round) && round > snapshot.createdRound;
}

export function removeBasicSummon(snapshot: BasicSummonSnapshot, incapacitated: boolean): BasicSummonSnapshot {
  if (snapshot.kind === "absent") return snapshot;
  return { kind: "absent", canReturn: !incapacitated };
}

/** Do not treat opening a new turn or deploying a fresh copy as recovery. */
export function acknowledgeSummonRecovery(
  snapshot: BasicSummonSnapshot, recovered: boolean,
): BasicSummonSnapshot {
  return snapshot.kind === "absent" && !snapshot.canReturn && recovered
    ? { kind: "absent", canReturn: true }
    : snapshot;
}

export function canSustainBasicSummon(
  snapshot: BasicSummonSnapshot, currentRound: number, sourceCanSustain: boolean, ownerCompletedRound?: number,
): boolean {
  return snapshot.kind === "present" && sourceCanSustain && Number.isSafeInteger(currentRound) &&
    snapshot.lastMaintainedRound <= currentRound && currentRound <= snapshot.lastMaintainedRound + 1 &&
    (ownerCompletedRound === undefined || ownerCompletedRound <= snapshot.lastMaintainedRound);
}
