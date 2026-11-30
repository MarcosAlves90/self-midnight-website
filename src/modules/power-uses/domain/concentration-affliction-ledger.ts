import {
  validatePowerConcentrationAffliction,
  type PowerConcentrationAffliction,
} from "./execute-concentration-power-affliction";

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

export function getPowerConcentrationAfflictionIdentity(
  concentration: PowerConcentrationAffliction,
): string {
  return JSON.stringify([
    "power-concentration-affliction",
    concentration.encounterId,
    concentration.actorId,
    concentration.targetId,
    concentration.power.id,
    concentration.effectId,
    concentration.conditionInstanceIdPrefix,
  ]);
}

/** Stable command ID even if a member leaves the encounter before maintenance. */
export function getPowerConcentrationAfflictionCommandId(token: PowerConcentrationAffliction): string {
  return token.maintenanceGroupId === undefined ? getPowerConcentrationAfflictionIdentity(token) :
    JSON.stringify(["group-affliction", token.encounterId, token.actorId, token.power.id, token.effectId,
      token.maintenanceGroupId]);
}

export function validatePowerConcentrationAfflictionLedger(
  concentrations: readonly PowerConcentrationAffliction[],
): void {
  if (!Array.isArray(concentrations)) {
    throw new Error("concentration afflictions must be a list");
  }

  const identities = new Set<string>();
  for (const concentration of concentrations) {
    validatePowerConcentrationAffliction(concentration);
    const identity = getPowerConcentrationAfflictionIdentity(concentration);
    if (identities.has(identity)) {
      throw new Error("concentration affliction occurrences must be unique");
    }
    identities.add(identity);
  }
}

export function clonePowerConcentrationAffliction(
  concentration: PowerConcentrationAffliction,
): PowerConcentrationAffliction {
  validatePowerConcentrationAffliction(concentration);
  // Only transport fields of the public token; never propagate private or
  // unexpected properties that may exist on an older stored token.
  const {
    actorId,
    targetId,
    power,
    effectId,
    effectRank,
    conditionInstanceIdPrefix,
    maintenanceGroupId,
    resistanceModifiers,
    encounterId,
    lastMaintainedTurnKey,
    nextMaintenanceTurnKey,
  } = concentration;
  return structuredClone({
    actorId,
    targetId,
    power,
    effectId,
    effectRank,
    conditionInstanceIdPrefix,
    ...(maintenanceGroupId === undefined ? {} : { maintenanceGroupId }),
    resistanceModifiers,
    encounterId,
    lastMaintainedTurnKey,
    nextMaintenanceTurnKey,
  });
}

export function clonePowerConcentrationAfflictions(
  concentrations: readonly PowerConcentrationAffliction[],
): readonly PowerConcentrationAffliction[] {
  validatePowerConcentrationAfflictionLedger(concentrations);
  return concentrations.map(clonePowerConcentrationAffliction);
}

export function getDuePowerConcentrationAfflictions(
  concentrations: readonly PowerConcentrationAffliction[],
  turnKey: string,
): readonly PowerConcentrationAffliction[] {
  validatePowerConcentrationAfflictionLedger(concentrations);
  assertNonEmpty(
    turnKey,
    "concentration affliction due turn key must not be empty",
  );
  return concentrations
    .filter((concentration) => concentration.nextMaintenanceTurnKey === turnKey)
    .map(clonePowerConcentrationAffliction);
}

export function enqueuePowerConcentrationAfflictions(
  current: readonly PowerConcentrationAffliction[],
  incoming: readonly PowerConcentrationAffliction[],
): readonly PowerConcentrationAffliction[] {
  validatePowerConcentrationAfflictionLedger(current);
  validatePowerConcentrationAfflictionLedger(incoming);

  const reconciled = [...current];
  for (const concentration of incoming) {
    const identity = getPowerConcentrationAfflictionIdentity(concentration);
    const existingIndex = reconciled.findIndex(
      (candidate) =>
        getPowerConcentrationAfflictionIdentity(candidate) === identity,
    );
    if (existingIndex === -1) {
      reconciled.push(concentration);
    } else {
      reconciled[existingIndex] = concentration;
    }
  }
  return reconciled;
}

export function removePowerConcentrationAffliction(
  current: readonly PowerConcentrationAffliction[],
  concentrationId: string,
): readonly PowerConcentrationAffliction[] {
  validatePowerConcentrationAfflictionLedger(current);
  assertNonEmpty(
    concentrationId,
    "concentration affliction id must not be empty",
  );

  const remaining = current.filter(
    (concentration) =>
      getPowerConcentrationAfflictionIdentity(concentration) !==
      concentrationId,
  );
  return remaining.length === current.length ? current : remaining;
}
