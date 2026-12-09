import type { CheckModifier, D20Roller } from "../../check-resolution";
import type {
  AfflictionStage,
  AfflictionStageResult,
} from "../../combat-consequences";
import type {
  CharacterSavingThrowModifierRequest,
  SavingThrowRequest,
  SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import { getPowerEffectProfile, type Power } from "../../powers";
import type {
  AbsentAbilityId,
  SessionEvent,
  SessionState,
} from "../../session-state";
import { createAfflictionStages } from "./execute-power-saving-affliction";
import {
  executePowerMultiattack,
  type PowerMultiattackAttackResult,
  type PowerMultiattackTarget,
  type PowerMultiattackUseRequest,
} from "./execute-power-attack-multiattack";
import {
  createProgressiveAfflictionAgenda,
  resolvePowerAfflictionAfterHitOutcome,
  resolvePowerAfflictionAfterHit,
  type PowerAfflictionAttackContext,
  type PowerAfflictionAfterHitOutcome,
  type PowerAttackWithAfflictionRequest,
} from "./execute-power-attack-affliction";
import {
  createPowerHomingMultiTargetAfflictionRequest,
  type PowerHomingMultiTargetAfflictionRequest,
  type PowerHomingMultiTargetAfflictionUse,
} from "./execute-power-attack-homing-multi-target-affliction";
import {
  createPowerConcentrationAfflictionFromApplication,
  type PowerConcentrationAffliction,
} from "./execute-concentration-power-affliction";
import type { ProgressiveAfflictionSchedule } from "./progressive-affliction-schedule";
import type { SecondaryAfflictionRequest } from "./execute-secondary-power-attack-affliction";
import { hasPowerModifier } from "./power-object-target";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";

const GENERIC_CONCENTRATION_MODIFIER_ID = "concentracao";
const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface PowerMultiattackAfflictionTarget extends PowerMultiattackTarget {
  resistanceModifiers: readonly CheckModifier[];
  conditionInstanceIdPrefix: string;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}

export interface PowerMultiattackAfflictionRequest extends Omit<
  PowerMultiattackUseRequest,
  "targets"
> {
  targets: readonly PowerMultiattackAfflictionTarget[];
}

export interface PowerMultiattackAfflictionTargetResult {
  targetId: string;
  attack: PowerMultiattackAttackResult;
  resistance: SavingThrowResolution | null;
  stages: readonly AfflictionStage[];
  application: AfflictionStageResult | null;
  progressiveAfflictionSchedule?: ProgressiveAfflictionSchedule;
  concentration?: PowerConcentrationAffliction;
  secondaryEffect?: SecondaryAfflictionRequest;
  events: readonly SessionEvent[];
}

export interface PowerMultiattackAfflictionTargetAutomaticFailureResult extends Omit<
  PowerMultiattackAfflictionTargetResult,
  "resistance" | "application"
> {
  kind: "automatic-failure";
  resistance: null;
  application: null;
  savingThrow: SavingThrowRequest;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  consequence: "not-applied";
  explanation: string;
}

export type PowerMultiattackAfflictionTargetOutcomeResult =
  | (PowerMultiattackAfflictionTargetResult & { kind: "resolved" })
  | PowerMultiattackAfflictionTargetAutomaticFailureResult;

export interface PowerMultiattackAfflictionResult {
  request: PowerMultiattackAfflictionRequest;
  attacks: readonly PowerMultiattackAfflictionTargetResult[];
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
  secondaryAfflictions: readonly SecondaryAfflictionRequest[];
  secondaryEffectSchedules: readonly (SecondaryEffectSchedule & {
    kind: "affliction";
  })[];
  progressiveAfflictionSchedules: readonly ProgressiveAfflictionSchedule[];
  concentrationAfflictions: readonly PowerConcentrationAffliction[];
  action: ReturnType<typeof executePowerMultiattack>["action"];
  homing?: PowerHomingMultiTargetAfflictionRequest;
}

export interface PowerMultiattackAfflictionOutcomeUse extends Omit<
  PowerMultiattackAfflictionResult,
  "attacks"
> {
  attacks: readonly PowerMultiattackAfflictionTargetOutcomeResult[];
}

export type PowerMultiattackAfflictionOutcomeResult = {
  kind: "resolved";
  use: PowerMultiattackAfflictionOutcomeUse;
};

function assertNonEmpty(value: unknown, message: string): void {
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

function validateTarget(target: PowerMultiattackAfflictionTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("multiattack affliction target must be an object");
  }
  assertOwnProperties(
    target,
    [
      "targetId",
      "targetDefense",
      "resistanceModifiers",
      "conditionInstanceIdPrefix",
    ],
    "multiattack affliction target fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetCharacter") &&
    "targetCharacter" in target
  ) {
    throw new Error(
      "multiattack affliction target fields must be own properties",
    );
  }
  assertNonEmpty(
    target.conditionInstanceIdPrefix,
    "multiattack affliction condition instance id prefix must not be empty",
  );
  if (!Array.isArray(target.resistanceModifiers)) {
    throw new Error(
      "multiattack affliction resistance modifiers must be a list",
    );
  }
  if (
    target.targetCharacter !== undefined &&
    (typeof target.targetCharacter !== "object" ||
      target.targetCharacter === null)
  ) {
    throw new Error(
      "multiattack affliction target character must be an object",
    );
  }
}

function validateRequest(request: PowerMultiattackAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("multiattack affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "multiattack affliction request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "multiattack affliction actor id must not be empty",
  );
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("multiattack affliction power must be an object");
  }
  if (!Array.isArray(request.power.modifiers)) {
    throw new Error("multiattack affliction power modifiers must be a list");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("multiattack affliction modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("multiattack affliction rule must be an object");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("multiattack affliction requires at least two targets");
  }
  const targetIds = new Set<string>();
  for (const target of request.targets) {
    validateTarget(target);
    if (targetIds.has(target.targetId)) {
      throw new Error("multiattack affliction target ids must be unique");
    }
    targetIds.add(target.targetId);
  }
  if (
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      GENERIC_CONCENTRATION_MODIFIER_ID,
    )
  ) {
    throw new Error("multiattack affliction does not support concentration");
  }
}

function toAttackRequest(
  request: PowerMultiattackAfflictionRequest,
): PowerMultiattackUseRequest {
  return {
    power: request.power,
    actorId: request.actorId,
    rule: request.rule,
    modifiers: request.modifiers,
    targets: request.targets.map(({ targetId, targetDefense, modifiers }) => ({
      targetId,
      targetDefense,
      ...(modifiers === undefined ? {} : { modifiers }),
    })),
    ...(request.actionNature === undefined
      ? {}
      : { actionNature: request.actionNature }),
    ...(request.checkTrait === undefined
      ? {}
      : { checkTrait: request.checkTrait }),
    ...(request.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: request.criticalThreatMinimum }),
  };
}

function toAfflictionRequest(
  request: PowerMultiattackAfflictionRequest,
  target: PowerMultiattackAfflictionTarget,
  attack: PowerMultiattackAttackResult,
): PowerAttackWithAfflictionRequest {
  return {
    use: {
      power: request.power,
      actorId: request.actorId,
      targetId: target.targetId,
      rule: request.rule,
      modifiers: attack.resolution.request.modifiers,
      targetDefense: target.targetDefense,
      ...(request.actionNature === undefined
        ? {}
        : { actionNature: request.actionNature }),
      ...(request.checkTrait === undefined
        ? {}
        : { checkTrait: request.checkTrait }),
    ...(request.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: request.criticalThreatMinimum }),
    },
    resistanceModifiers: target.resistanceModifiers,
    conditionInstanceIdPrefix: target.conditionInstanceIdPrefix,
    ...(target.targetCharacter === undefined
      ? {}
      : { targetCharacter: target.targetCharacter }),
  };
}

function toAttackContext(
  request: PowerAttackWithAfflictionRequest,
  criticalHit: boolean,
): PowerAfflictionAttackContext {
  const effect = getPowerEffectProfile(
    request.use.power,
    request.use.rule.effectId,
  );
  return {
    powerId: request.use.power.id,
    effectId: request.use.rule.effectId,
    effect,
    request: request.use,
    criticalHit,
  };
}

function createMissResult(
  attack: PowerMultiattackAttackResult,
  stages: readonly AfflictionStage[],
): PowerMultiattackAfflictionTargetResult {
  return {
    targetId: attack.targetId,
    attack,
    resistance: null,
    stages,
    application: null,
    events: [],
  };
}

function createSecondaryEffect(
  request: PowerMultiattackAfflictionRequest,
  target: PowerMultiattackAfflictionTarget,
  stagePlan: ReturnType<typeof createAfflictionStages>,
  initialTurnKey: string,
): SecondaryAfflictionRequest | undefined {
  if (
    !hasPowerModifier(
      request.power,
      request.rule.effectId,
      SECONDARY_EFFECT_MODIFIER_ID,
    )
  ) {
    return undefined;
  }

  return {
    use: {
      power: request.power,
      actorId: request.actorId,
      targetId: target.targetId,
      rule: request.rule,
      modifiers: request.modifiers,
      targetDefense: target.targetDefense,
    },
    resistanceModifiers: target.resistanceModifiers,
    conditionInstanceIdPrefix: target.conditionInstanceIdPrefix,
    ...(target.targetCharacter === undefined
      ? {}
      : { targetCharacter: target.targetCharacter }),
    save: stagePlan.save,
    stages: stagePlan.stages,
    initialTurnKey,
  };
}

export function executePowerMultiattackWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerMultiattackAfflictionRequest,
  rollD20?: D20Roller,
): PowerMultiattackAfflictionResult {
  validateRequest(request);
  const stagePlans = request.targets.map((target) =>
    createAfflictionStages(
      request.power,
      request.rule.effectId,
      target.targetId,
      target.conditionInstanceIdPrefix,
    ),
  );
  const multiattack = executePowerMultiattack(
    encounter,
    toAttackRequest(request),
    rollD20,
  );
  const effectRank = getPowerEffectProfile(
    request.power,
    request.rule.effectId,
  ).rank;
  const initialTurnKey = `${multiattack.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerMultiattackAfflictionTargetResult[] = [];
  const secondaryAfflictions: SecondaryAfflictionRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "affliction";
  })[] = [];
  const progressiveAfflictionSchedules: ProgressiveAfflictionSchedule[] = [];
  const concentrationAfflictions: PowerConcentrationAffliction[] = [];
  const homingUses: PowerHomingMultiTargetAfflictionUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of multiattack.attacks.entries()) {
    const target = request.targets[index];
    const stagePlan = stagePlans[index];
    if (attack.resolution.outcome === "miss") {
      if (multiattack.homing !== undefined) {
        homingUses.push({ use: toAfflictionRequest(request, target, attack) });
      }
      targetResults.push(createMissResult(attack, stagePlan.stages));
      continue;
    }

    const secondaryEffect = createSecondaryEffect(
      request,
      target,
      stagePlan,
      initialTurnKey,
    );
    if (secondaryEffect !== undefined) {
      secondaryAfflictions.push(secondaryEffect);
      secondaryEffectSchedules.push(
        createSecondaryEffectSchedule("affliction", secondaryEffect),
      );
    }

    const afflictionRequest = toAfflictionRequest(request, target, attack);
    const resolution = resolvePowerAfflictionAfterHit({
      encounter,
      attack: toAttackContext(afflictionRequest, attack.criticalHit),
      request: afflictionRequest,
      save: stagePlan.save,
      stages: stagePlan.stages,
      session: currentSession,
      rollD20,
    });
    currentSession = resolution.session;
    events.push(...resolution.events);
    const progressiveAfflictionSchedule = createProgressiveAfflictionAgenda(
      afflictionRequest,
      initialTurnKey,
      resolution.application,
    );
    if (progressiveAfflictionSchedule !== undefined) {
      progressiveAfflictionSchedules.push(progressiveAfflictionSchedule);
    }
    const concentration = createPowerConcentrationAfflictionFromApplication(
      multiattack.encounter,
      currentSession,
      {
        actorId: request.actorId,
        targetId: target.targetId,
        power: request.power,
        effectId: request.rule.effectId,
        effectRank,
        conditionInstanceIdPrefix: target.conditionInstanceIdPrefix,
        resistanceModifiers: target.resistanceModifiers,
      },
      resolution.application,
    );
    if (concentration !== undefined) {
      concentrationAfflictions.push(concentration);
    }
    targetResults.push({
      targetId: attack.targetId,
      attack,
      resistance: resolution.resistance,
      stages: stagePlan.stages,
      application: resolution.application,
      ...(progressiveAfflictionSchedule === undefined
        ? {}
        : { progressiveAfflictionSchedule }),
      ...(concentration === undefined ? {} : { concentration }),
      ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
      events: resolution.events,
    });
  }

  const homing =
    multiattack.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetAfflictionRequest(
          multiattack.encounter,
          homingUses,
          multiattack.homing.attemptsRemaining,
        );

  return {
    request,
    attacks: targetResults,
    encounter: multiattack.encounter,
    session: currentSession,
    events,
    secondaryAfflictions,
    secondaryEffectSchedules,
    progressiveAfflictionSchedules,
    concentrationAfflictions,
    action: multiattack.action,
    ...(homing === undefined ? {} : { homing }),
  };
}

export function executePowerMultiattackWithAfflictionOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerMultiattackAfflictionRequest,
  rollD20?: D20Roller,
): PowerMultiattackAfflictionOutcomeResult {
  validateRequest(request);
  const stagePlans = request.targets.map((target) =>
    createAfflictionStages(
      request.power,
      request.rule.effectId,
      target.targetId,
      target.conditionInstanceIdPrefix,
    ),
  );
  const multiattack = executePowerMultiattack(
    encounter,
    toAttackRequest(request),
    rollD20,
  );
  const effectRank = getPowerEffectProfile(
    request.power,
    request.rule.effectId,
  ).rank;
  const initialTurnKey = `${multiattack.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerMultiattackAfflictionTargetOutcomeResult[] = [];
  const secondaryAfflictions: SecondaryAfflictionRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "affliction";
  })[] = [];
  const progressiveAfflictionSchedules: ProgressiveAfflictionSchedule[] = [];
  const concentrationAfflictions: PowerConcentrationAffliction[] = [];
  const homingUses: PowerHomingMultiTargetAfflictionUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of multiattack.attacks.entries()) {
    const target = request.targets[index];
    const stagePlan = stagePlans[index];
    if (attack.resolution.outcome === "miss") {
      if (multiattack.homing !== undefined) {
        homingUses.push({ use: toAfflictionRequest(request, target, attack) });
      }
      targetResults.push({
        ...createMissResult(attack, stagePlan.stages),
        kind: "resolved",
      });
      continue;
    }

    const afflictionRequest = toAfflictionRequest(request, target, attack);
    const resolution: PowerAfflictionAfterHitOutcome =
      resolvePowerAfflictionAfterHitOutcome({
      encounter,
        attack: toAttackContext(afflictionRequest, attack.criticalHit),
        request: afflictionRequest,
        save: stagePlan.save,
        stages: stagePlan.stages,
        session: currentSession,
        rollD20,
      });
    currentSession =
      resolution.kind === "resolved"
        ? resolution.resolution.session
        : resolution.session;
    events.push(
      ...(resolution.kind === "resolved"
        ? resolution.resolution.events
        : resolution.events),
    );

    if (resolution.kind === "automatic-failure") {
      targetResults.push({
        kind: "automatic-failure",
        targetId: attack.targetId,
        attack,
        resistance: null,
        stages: stagePlan.stages,
        application: null,
        savingThrow: resolution.savingThrow,
        absentAbilities: resolution.absentAbilities,
        outcome: resolution.outcome,
        consequence: resolution.consequence,
        explanation: resolution.explanation,
        events: resolution.events,
      });
      continue;
    }

    const resolved = resolution.resolution;
    const secondaryEffect = createSecondaryEffect(
      request,
      target,
      stagePlan,
      initialTurnKey,
    );
    if (secondaryEffect !== undefined) {
      secondaryAfflictions.push(secondaryEffect);
      secondaryEffectSchedules.push(
        createSecondaryEffectSchedule("affliction", secondaryEffect),
      );
    }
    const progressiveAfflictionSchedule = createProgressiveAfflictionAgenda(
      afflictionRequest,
      initialTurnKey,
      resolved.application,
    );
    if (progressiveAfflictionSchedule !== undefined) {
      progressiveAfflictionSchedules.push(progressiveAfflictionSchedule);
    }
    const concentration = createPowerConcentrationAfflictionFromApplication(
      multiattack.encounter,
      currentSession,
      {
        actorId: request.actorId,
        targetId: target.targetId,
        power: request.power,
        effectId: request.rule.effectId,
        effectRank,
        conditionInstanceIdPrefix: target.conditionInstanceIdPrefix,
        resistanceModifiers: target.resistanceModifiers,
      },
      resolved.application,
    );
    if (concentration !== undefined) {
      concentrationAfflictions.push(concentration);
    }
    targetResults.push({
      kind: "resolved",
      targetId: attack.targetId,
      attack,
      resistance: resolved.resistance,
      stages: stagePlan.stages,
      application: resolved.application,
      ...(progressiveAfflictionSchedule === undefined
        ? {}
        : { progressiveAfflictionSchedule }),
      ...(concentration === undefined ? {} : { concentration }),
      ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
      events: resolved.events,
    });
  }

  const homing =
    multiattack.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetAfflictionRequest(
          multiattack.encounter,
          homingUses,
          multiattack.homing.attemptsRemaining,
        );

  return {
    kind: "resolved",
    use: {
      request,
      attacks: targetResults,
      encounter: multiattack.encounter,
      session: currentSession,
      events,
      secondaryAfflictions,
      secondaryEffectSchedules,
      progressiveAfflictionSchedules,
      concentrationAfflictions,
      action: multiattack.action,
      ...(homing === undefined ? {} : { homing }),
    },
  };
}

export { executeHomingMultiTargetPowerAttackWithAffliction } from "./execute-power-attack-homing-multi-target-affliction";
export type { PowerHomingMultiTargetAfflictionResult } from "./execute-power-attack-homing-multi-target-affliction";
