import type { ConcentrationPowerWeakenRequest } from "./execute-concentration-power-weaken";

export interface ConcentrationWeakenRecord {
  id: string;
  maintenanceGroupId?: string;
  encounterId?: string;
  request: ConcentrationPowerWeakenRequest & { confirmedHitRank: number };
  lastMaintainedRound: number;
  nextMaintenanceRound: number;
}

export function createConcentrationWeakenRecord(
  encounterId: string,
  round: number,
  request: ConcentrationPowerWeakenRequest,
  maintenanceGroupId?: string,
): ConcentrationWeakenRecord {
  if (request.confirmedHitRank === undefined)
    throw new Error(
      "Enfraquecer por Concentração exige um acerto inicial registrado.",
    );
  const id = JSON.stringify([
    encounterId,
    request.actorId,
    request.targetId,
    request.power.id,
    request.effectId,
    request.traitId,
  ]);
  return cloneConcentrationWeakenRecord({
    id,
    ...(maintenanceGroupId === undefined ? {} : { maintenanceGroupId, encounterId }),
    request: { ...request, confirmedHitRank: request.confirmedHitRank },
    lastMaintainedRound: round,
    nextMaintenanceRound: round + 1,
  });
}

export function cloneConcentrationWeakenRecord(
  record: ConcentrationWeakenRecord,
): ConcentrationWeakenRecord {
  const { id, maintenanceGroupId, encounterId, request, lastMaintainedRound, nextMaintenanceRound } = record;
  if (
    typeof id !== "string" ||
    !id ||
    (maintenanceGroupId !== undefined && (typeof maintenanceGroupId !== "string" || !maintenanceGroupId.trim() ||
      typeof encounterId !== "string" || !encounterId.trim())) ||
    !Number.isSafeInteger(lastMaintainedRound) ||
    lastMaintainedRound < 1 ||
    !Number.isSafeInteger(nextMaintenanceRound) ||
    nextMaintenanceRound !== lastMaintainedRound + 1 ||
    typeof request?.power?.id !== "string" ||
    !request.power.id ||
    request.effectId !== "enfraquecer" ||
    !request.actorId ||
    !request.targetId ||
    !request.traitId ||
    !Number.isSafeInteger(request.confirmedHitRank) ||
    request.confirmedHitRank < 1 ||
    !Array.isArray(request.resistanceModifiers)
  )
    throw new Error("Registro inválido de Enfraquecer por Concentração.");
  return structuredClone({
    id,
    ...(maintenanceGroupId === undefined ? {} : { maintenanceGroupId, encounterId }),
    request: {
      power: request.power,
      actorId: request.actorId,
      targetId: request.targetId,
      effectId: request.effectId,
      traitId: request.traitId,
      confirmedHitRank: request.confirmedHitRank,
      resistanceModifiers: request.resistanceModifiers,
      ...(request.targetIsInsubstantial === undefined
        ? {}
        : { targetIsInsubstantial: request.targetIsInsubstantial }),
      ...(request.recoveryPolicy === undefined
        ? {}
        : { recoveryPolicy: request.recoveryPolicy }),
    },
    lastMaintainedRound,
    nextMaintenanceRound,
  });
}


export function getConcentrationWeakenCommandId(record: ConcentrationWeakenRecord): string {
  return record.maintenanceGroupId === undefined ? record.id : JSON.stringify([
    "group-weaken", record.encounterId, record.request.actorId, record.request.power.id,
    record.request.effectId, record.maintenanceGroupId,
  ]);
}
