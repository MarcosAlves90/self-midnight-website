import type { PowerNullifyConcentration } from "./execute-power-nullify";

export interface NullifySuppression {
  id: string;
  targetPowerId: string;
  targetPowerLabel: string;
  token: PowerNullifyConcentration;
}

export function cloneNullifySuppression(
  entry: NullifySuppression,
): NullifySuppression {
  const { id, targetPowerId, targetPowerLabel, token } = entry;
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
  return structuredClone({ id, targetPowerId, targetPowerLabel, token });
}

export function createNullifySuppression(
  targetPowerId: string,
  targetPowerLabel: string,
  token: PowerNullifyConcentration,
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
        entry.targetPowerId === powerId,
    ) === true
  );
}

export const hasSuppressedProtection = hasSuppressedActivePower;
