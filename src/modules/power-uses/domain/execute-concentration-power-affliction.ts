import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applyAfflictionStage,
  type AfflictionStage,
  type AfflictionStageResult,
} from "../../combat-consequences";
import type {
  CharacterSavingThrowModifierRequest,
  SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import { getCurrentTurnKey, getNextTurnKey } from "./execute-power-attack";
import {
  createAfflictionStages,
  getAfflictionConditions,
  removeAfflictionRecoveryConditions,
  type AfflictionResistance,
} from "./execute-power-saving-affliction";
import {
  executePowerSavingThrowWithSession,
  type PowerSavingThrowWithSessionResult,
} from "./execute-power-saving-throw-with-session";
import { hasPowerModifier } from "./power-object-target";
import type { Power } from "../../powers";
import type { SessionEvent, SessionState } from "../../session-state";

export const CONCENTRATION_AFFLICTION_MODIFIER_ID =
  "concentracao-aflicao" as const;

export interface PowerConcentrationAfflictionSeed {
  actorId: string;
  targetId: string;
  power: Power;
  effectId: string;
  effectRank: number;
  conditionInstanceIdPrefix: string;
  resistanceModifiers: readonly CheckModifier[];
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}

export interface PowerConcentrationAffliction extends PowerConcentrationAfflictionSeed {
  encounterId: string;
  lastMaintainedTurnKey: string;
  nextMaintenanceTurnKey: string;
}

export type PowerConcentrationAfflictionStatus = "ended" | "maintained";

export interface PowerConcentrationAfflictionMaintenanceResult {
  request: PowerConcentrationAffliction;
  resistance: SavingThrowResolution;
  stage: AfflictionStage | null;
  application: AfflictionStageResult | null;
  concentration: PowerConcentrationAffliction | null;
  status: PowerConcentrationAfflictionStatus;
  encounter: EncounterState;
  session: SessionState;
  action: EncounterEvent;
  events: readonly SessionEvent[];
}

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateModifiers(
  modifiers: readonly CheckModifier[],
  label: string,
): void {
  if (!Array.isArray(modifiers)) {
    throw new Error(`${label} must be a list`);
  }
  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error(`${label} must contain objects`);
    }
    assertOwnProperties(
      modifier,
      ["label", "value"],
      `${label} fields must be own properties`,
    );
    assertNonEmpty(modifier.label, `${label} label must not be empty`);
    if (!Number.isFinite(modifier.value)) {
      throw new Error(`${label} value must be finite`);
    }
  }
}

function validateSeed(seed: PowerConcentrationAfflictionSeed): void {
  if (typeof seed !== "object" || seed === null) {
    throw new Error("affliction concentration seed must be an object");
  }
  assertOwnProperties(
    seed,
    [
      "actorId",
      "targetId",
      "power",
      "effectId",
      "effectRank",
      "conditionInstanceIdPrefix",
      "resistanceModifiers",
    ],
    "affliction concentration seed fields must be own properties",
  );
  assertNonEmpty(
    seed.actorId,
    "affliction concentration actor id must not be empty",
  );
  assertNonEmpty(
    seed.targetId,
    "affliction concentration target id must not be empty",
  );
  assertNonEmpty(
    seed.effectId,
    "affliction concentration effect id must not be empty",
  );
  assertNonEmpty(
    seed.conditionInstanceIdPrefix,
    "affliction concentration condition instance id prefix must not be empty",
  );
  if (typeof seed.power !== "object" || seed.power === null) {
    throw new Error("affliction concentration power must be an object");
  }
  if (!Number.isInteger(seed.effectRank) || seed.effectRank < 0) {
    throw new Error(
      "affliction concentration effect rank must be a non-negative integer",
    );
  }
  validateModifiers(
    seed.resistanceModifiers,
    "affliction concentration resistance modifiers",
  );
  if (
    !Object.prototype.hasOwnProperty.call(seed, "targetCharacter") &&
    "targetCharacter" in seed
  ) {
    throw new Error(
      "affliction concentration seed fields must be own properties",
    );
  }
  if (
    seed.targetCharacter !== undefined &&
    (typeof seed.targetCharacter !== "object" || seed.targetCharacter === null)
  ) {
    throw new Error(
      "affliction concentration target character must be an object",
    );
  }
}

function validateConcentrationToken(
  concentration: PowerConcentrationAffliction,
): void {
  if (typeof concentration !== "object" || concentration === null) {
    throw new Error("affliction concentration token must be an object");
  }
  assertOwnProperties(
    concentration,
    [
      "encounterId",
      "actorId",
      "targetId",
      "power",
      "effectId",
      "effectRank",
      "conditionInstanceIdPrefix",
      "resistanceModifiers",
      "lastMaintainedTurnKey",
      "nextMaintenanceTurnKey",
    ],
    "affliction concentration token fields must be own properties",
  );
  assertNonEmpty(
    concentration.encounterId,
    "affliction concentration encounter id must not be empty",
  );
  assertNonEmpty(
    concentration.lastMaintainedTurnKey,
    "affliction concentration last turn key must not be empty",
  );
  assertNonEmpty(
    concentration.nextMaintenanceTurnKey,
    "affliction concentration next turn key must not be empty",
  );
  validateSeed(concentration);
  if (concentration.effectId !== "aflicao") {
    throw new Error("power effect is not an affliction");
  }
  if (
    !hasPowerModifier(
      concentration.power,
      concentration.effectId,
      CONCENTRATION_AFFLICTION_MODIFIER_ID,
    )
  ) {
    throw new Error("affliction concentration requires concentration modifier");
  }
}

export function validatePowerConcentrationAffliction(
  concentration: PowerConcentrationAffliction,
): void {
  validateConcentrationToken(concentration);
}

function getHighestAfflictionStage(
  session: SessionState,
  targetId: string,
  source: string | undefined,
): number {
  return getAfflictionConditions(session, targetId, source).reduce(
    (highest, condition) => Math.max(highest, condition.stage ?? 1),
    0,
  );
}

function createMaintenanceRequest(
  concentration: PowerConcentrationAffliction,
  save: AfflictionResistance,
): Parameters<typeof executePowerSavingThrowWithSession>[2] {
  return {
    power: concentration.power,
    actorId: concentration.actorId,
    targetId: concentration.targetId,
    rule: {
      effectId: concentration.effectId,
      actionType: "standard",
      save,
    },
    modifiers: concentration.resistanceModifiers,
    difficulty: {
      label: "CD",
      value: concentration.effectRank + 10,
      kind: "cd",
    },
    ...(concentration.targetCharacter === undefined
      ? {}
      : { targetCharacter: concentration.targetCharacter }),
  };
}

function createMaintainedToken(
  concentration: PowerConcentrationAffliction,
  encounter: EncounterState,
  turnKey: string,
): PowerConcentrationAffliction {
  return {
    ...concentration,
    lastMaintainedTurnKey: turnKey,
    nextMaintenanceTurnKey: getNextTurnKey(encounter, concentration.actorId),
  };
}

function createEndedResult(
  concentration: PowerConcentrationAffliction,
  use: PowerSavingThrowWithSessionResult,
  session: SessionState,
  events: readonly SessionEvent[],
  application: AfflictionStageResult | null,
): PowerConcentrationAfflictionMaintenanceResult {
  return {
    request: concentration,
    resistance: use.execution.resolution,
    stage: application?.stage ?? null,
    application,
    concentration: null,
    status: "ended",
    encounter: use.execution.encounter,
    session,
    action: use.execution.action,
    events,
  };
}

export function createPowerConcentrationAffliction(
  encounter: EncounterState,
  seed: PowerConcentrationAfflictionSeed,
  initialTurnKey: string,
): PowerConcentrationAffliction {
  validateSeed(seed);
  assertNonEmpty(
    initialTurnKey,
    "affliction concentration initial turn key must not be empty",
  );
  if (initialTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error(
      "affliction concentration initial turn key does not match encounter turn",
    );
  }
  const concentration: PowerConcentrationAffliction = {
    ...seed,
    encounterId: encounter.id,
    lastMaintainedTurnKey: initialTurnKey,
    nextMaintenanceTurnKey: getNextTurnKey(encounter, seed.actorId),
    resistanceModifiers: [...seed.resistanceModifiers],
  };
  validateConcentrationToken(concentration);
  return concentration;
}

export function createPowerConcentrationAfflictionFromApplication(
  encounter: EncounterState,
  session: SessionState,
  seed: PowerConcentrationAfflictionSeed,
  application: AfflictionStageResult,
): PowerConcentrationAffliction | undefined {
  if (
    !hasPowerModifier(
      seed.power,
      seed.effectId,
      CONCENTRATION_AFFLICTION_MODIFIER_ID,
    ) ||
    application.stage === null
  ) {
    return undefined;
  }

  const highestStage = getHighestAfflictionStage(
    session,
    seed.targetId,
    application.stage.condition.source,
  );
  if (highestStage >= 3) return undefined;

  return createPowerConcentrationAffliction(
    encounter,
    seed,
    getCurrentTurnKey(encounter),
  );
}

export function executePowerAfflictionConcentrationMaintenance(
  encounter: EncounterState,
  session: SessionState,
  concentration: PowerConcentrationAffliction,
  rollD20?: D20Roller,
): PowerConcentrationAfflictionMaintenanceResult {
  validateConcentrationToken(concentration);
  if (encounter.id !== concentration.encounterId) {
    throw new Error("affliction concentration requires the same scene");
  }
  if (encounter.activeParticipantId !== concentration.actorId) {
    throw new Error(
      "affliction concentration maintenance requires the actor turn",
    );
  }
  const turnKey = getCurrentTurnKey(encounter);
  if (turnKey !== concentration.nextMaintenanceTurnKey) {
    throw new Error(
      "affliction concentration turn key does not match encounter turn",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(
      session.participants,
      concentration.targetId,
    )
  ) {
    throw new Error(
      "affliction concentration target must be a session participant",
    );
  }

  const { save, stages } = createAfflictionStages(
    concentration.power,
    concentration.effectId,
    concentration.targetId,
    concentration.conditionInstanceIdPrefix,
  );
  const source = stages[0]?.condition.source;
  const relatedConditions = getAfflictionConditions(
    session,
    concentration.targetId,
    source,
  );
  if (relatedConditions.length === 0) {
    throw new Error("affliction concentration target has no active condition");
  }
  if (getHighestAfflictionStage(session, concentration.targetId, source) >= 3) {
    throw new Error("affliction concentration cannot maintain third degree");
  }

  const use = executePowerSavingThrowWithSession(
    encounter,
    session,
    createMaintenanceRequest(concentration, save),
    rollD20,
  );
  if (use.execution.resolution.outcome === "resisted") {
    const removed = removeAfflictionRecoveryConditions(
      use.session,
      concentration.targetId,
      relatedConditions,
    );
    return createEndedResult(
      concentration,
      use,
      removed.session,
      [...use.events, ...removed.events],
      null,
    );
  }

  const application = applyAfflictionStage(
    use.session,
    use.execution.resolution,
    stages,
    {
      cumulative: hasPowerModifier(
        concentration.power,
        concentration.effectId,
        "cumulativo",
      ),
    },
  );
  const highestStage = getHighestAfflictionStage(
    application.state,
    concentration.targetId,
    source,
  );
  const events = [...use.events, ...application.events];
  if (highestStage >= 3) {
    return createEndedResult(
      concentration,
      use,
      application.state,
      events,
      application,
    );
  }

  return {
    request: concentration,
    resistance: use.execution.resolution,
    stage: application.stage,
    application,
    concentration: createMaintainedToken(
      concentration,
      use.execution.encounter,
      turnKey,
    ),
    status: "maintained",
    encounter: use.execution.encounter,
    session: application.state,
    action: use.execution.action,
    events,
  };
}
