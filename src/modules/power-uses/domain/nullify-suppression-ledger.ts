import type { AlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
import type { PowerNullifyConcentration } from "./execute-power-nullify";

export interface NullifySuppression {
  id: string;
  targetPowerId: string;
  targetPowerLabel: string;
  token: PowerNullifyConcentration;
  array?: AlternateArrayMembership;
}

export function cloneNullifySuppression(
  entry: NullifySuppression,
): NullifySuppression {
  const { id, targetPowerId, targetPowerLabel, token, array } = entry;
  if (
    !id ||
    !targetPowerId ||
    !targetPowerLabel ||
    !["protecao", "voo", "velocidade"].includes(token?.effectId) ||
    token?.targetRole !== "user" ||
    token.targetId !== token.effectUserId ||
    !token.nullifierId ||
    !token.encounterId ||
    !token.powerId ||
    !token.lastMaintainedTurnKey ||
    !token.nextMaintenanceTurnKey
  )
    throw new Error("Registro inválido de supressão de poder ativo.");
  if (array !== undefined && (
    !array || typeof array.arrayId !== "string" || !Array.isArray(array.memberIds) ||
    array.memberIds.length < 2 || array.memberIds.length > 200 ||
    array.memberIds[0] !== array.arrayId || !array.memberIds.includes(targetPowerId) ||
    new Set(array.memberIds).size !== array.memberIds.length ||
    array.memberIds.some((member) => typeof member !== "string" || !member.trim() || member.length > 200)
  )) throw new Error("Vínculo inválido de supressão de arranjo.");
  return structuredClone({ id, targetPowerId, targetPowerLabel, token, ...(array ? { array } : {}) });
}

export function createNullifySuppression(
  targetPowerId: string,
  targetPowerLabel: string,
  token: PowerNullifyConcentration,
  array?: AlternateArrayMembership,
): NullifySuppression {
  const id = JSON.stringify([
    token.encounterId,
    token.nullifierId,
    token.targetId,
    targetPowerId,
    token.effectId,
  ]);
  return cloneNullifySuppression({
    id,
    targetPowerId,
    targetPowerLabel,
    token,
    ...(array ? { array } : {}),
  });
}

export function hasSuppressedActivePower(
  suppressions: readonly NullifySuppression[] | undefined,
  participantId: string,
  powerId: string,
): boolean {
  return (
    suppressions?.some(
      (entry) =>
        entry.token.effectUserId === participantId &&
        (entry.targetPowerId === powerId || entry.array?.memberIds.includes(powerId) === true),
    ) === true
  );
}

/** Match the root id, or a current member id from an older single-power ledger. */
export function hasSuppressedArray(
  suppressions: readonly NullifySuppression[] | undefined,
  participantId: string,
  array: AlternateArrayMembership,
): boolean {
  return suppressions?.some((entry) =>
    entry.token.effectUserId === participantId &&
    (entry.array?.arrayId === array.arrayId || array.memberIds.includes(entry.targetPowerId)),
  ) === true;
}

export const hasSuppressedProtection = hasSuppressedActivePower;
