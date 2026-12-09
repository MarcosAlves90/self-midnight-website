import type { CheckModifier, D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import { getPowerEffectProfile, type Power } from "../../powers";
import type {
  SessionEvent,
  SessionState,
  WeakenedTrait,
  WeakenedTraitRecoveryPolicy,
} from "../../session-state";
import type { SavingThrowResolution } from "../../combat-resolution";
import {
  executePowerMultiattack,
  type PowerMultiattackAttackResult,
  type PowerMultiattackTarget,
  type PowerMultiattackUseRequest,
} from "./execute-power-attack-multiattack";
import {
  createPowerHomingMultiTargetWeakenRequest,
  type PowerHomingMultiTargetWeakenRequest,
  type PowerHomingMultiTargetWeakenUse,
} from "./execute-power-attack-homing-multi-target-weaken";
import {
  resolvePowerWeakenAfterHit,
  resolvePowerWeakenAfterHitOutcome,
  validatePowerAttackWithWeakenRequest,
  type PowerAttackWithWeakenAutomaticFailureResult,
  type PowerAttackWithWeakenRequest,
  type PowerAttackWithWeakenStatus,
  type PowerWeakenAttackContext,
} from "./execute-power-attack-weaken";
import {
  createProgressivePowerWeakenScheduleForEncounter,
  type ProgressivePowerWeakenSchedule,
} from "./progressive-weaken-schedule";
import type { SecondaryWeakenRequest } from "./execute-secondary-power-attack-weaken";
import {
  createConcentrationPowerWeakenRequest,
  type ConcentrationPowerWeakenRequest,
} from "./execute-concentration-power-weaken";
import { hasPowerModifier } from "./power-object-target";
import { validateWeakenedTraitRecoveryPolicyField } from "./weaken-resolution";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";

const PROGRESSIVE_MODIFIER_ID = "progressiva";
const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface PowerMultiattackWeakenTarget extends PowerMultiattackTarget {
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
  targetCharacter?: PowerAttackWithWeakenRequest["targetCharacter"];
  recoveryPolicy?: WeakenedTraitRecoveryPolicy;
}

export interface PowerMultiattackWeakenRequest extends Omit<
  PowerMultiattackUseRequest,
  "targets"
> {
  targets: readonly PowerMultiattackWeakenTarget[];
}

export interface PowerMultiattackWeakenTargetResult {
  targetId: string;
  attack: PowerMultiattackAttackResult;
  resistance: SavingThrowResolution | null;
  weakenedTrait: WeakenedTrait | null;
  lostPoints: number;
  status: PowerAttackWithWeakenStatus;
  secondaryEffect?: SecondaryWeakenRequest;
  progressiveWeakenSchedule?: ProgressivePowerWeakenSchedule;
  concentration?: ConcentrationPowerWeakenRequest;
  events: readonly SessionEvent[];
}

export interface PowerMultiattackWeakenTargetAutomaticFailureResult extends Omit<
  PowerMultiattackWeakenTargetResult,
  "resistance" | "weakenedTrait" | "lostPoints" | "status"
> {
  kind: "automatic-failure";
  resistance: null;
  weakenedTrait: null;
  lostPoints: 0;
  savingThrow: PowerAttackWithWeakenAutomaticFailureResult["savingThrow"];
  absentAbilities: PowerAttackWithWeakenAutomaticFailureResult["absentAbilities"];
  outcome: "failed";
  consequence: "not-applied";
  explanation: string;
}

export type PowerMultiattackWeakenTargetOutcomeResult =
  | (PowerMultiattackWeakenTargetResult & { kind: "resolved" })
  | PowerMultiattackWeakenTargetAutomaticFailureResult;

export interface PowerMultiattackWeakenResult {
  request: PowerMultiattackWeakenRequest;
  attacks: readonly PowerMultiattackWeakenTargetResult[];
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
  secondaryWeakens: readonly SecondaryWeakenRequest[];
  secondaryEffectSchedules: readonly (SecondaryEffectSchedule & {
    kind: "weaken";
  })[];
  progressiveWeakenSchedules: readonly ProgressivePowerWeakenSchedule[];
  concentrationWeakens: readonly ConcentrationPowerWeakenRequest[];
  homing?: PowerHomingMultiTargetWeakenRequest;
  action: ReturnType<typeof executePowerMultiattack>["action"];
}

export interface PowerMultiattackWeakenOutcomeUse extends Omit<
  PowerMultiattackWeakenResult,
  "attacks"
> {
  attacks: readonly PowerMultiattackWeakenTargetOutcomeResult[];
}

export type PowerMultiattackWeakenOutcomeResult = {
  kind: "resolved";
  use: PowerMultiattackWeakenOutcomeUse;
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

function validateTarget(target: PowerMultiattackWeakenTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("multiattack weaken target must be an object");
  }
  assertOwnProperties(
    target,
    ["targetId", "targetDefense", "traitId", "resistanceModifiers"],
    "multiattack weaken target fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in target
  ) {
    throw new Error("multiattack weaken target fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetCharacter") &&
    "targetCharacter" in target
  ) {
    throw new Error("multiattack weaken target fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(target, "modifiers") &&
    "modifiers" in target
  ) {
    throw new Error("multiattack weaken target fields must be own properties");
  }
  assertNonEmpty(
    target.traitId,
    "multiattack weaken trait id must not be empty",
  );
  if (!Array.isArray(target.resistanceModifiers)) {
    throw new Error("multiattack weaken resistance modifiers must be a list");
  }
  if (
    target.targetIsInsubstantial !== undefined &&
    typeof target.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error(
      "multiattack weaken target insubstantial flag must be boolean",
    );
  }
  if (
    target.targetCharacter !== undefined &&
    (typeof target.targetCharacter !== "object" ||
      target.targetCharacter === null)
  ) {
    throw new Error("multiattack weaken target character must be an object");
  }
  validateWeakenedTraitRecoveryPolicyField(target);
}

function validateRequest(
  session: SessionState,
  request: PowerMultiattackWeakenRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("multiattack weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "multiattack weaken request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "multiattack weaken actor id must not be empty",
  );
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("multiattack weaken power must be an object");
  }
  if (!Array.isArray(request.power.modifiers)) {
    throw new Error("multiattack weaken power modifiers must be a list");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("multiattack weaken modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("multiattack weaken rule must be an object");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("multiattack weaken requires at least two targets");
  }
  const targetIds = new Set<string>();
  for (const target of request.targets) {
    validateTarget(target);
    if (targetIds.has(target.targetId)) {
      throw new Error("multiattack weaken target ids must be unique");
    }
    targetIds.add(target.targetId);
  }
  for (const target of request.targets) {
    validatePowerAttackWithWeakenRequest(session, {
      use: {
        power: request.power,
        actorId: request.actorId,
        targetId: target.targetId,
        rule: request.rule,
        modifiers: request.modifiers,
        targetDefense: target.targetDefense,
      },
      traitId: target.traitId,
      resistanceModifiers: target.resistanceModifiers,
      ...(target.targetIsInsubstantial === undefined
        ? {}
        : { targetIsInsubstantial: target.targetIsInsubstantial }),
      ...(target.targetCharacter === undefined
        ? {}
        : { targetCharacter: target.targetCharacter }),
      ...(target.recoveryPolicy === undefined
        ? {}
        : { recoveryPolicy: target.recoveryPolicy }),
    });
  }
}

function toAttackRequest(
  request: PowerMultiattackWeakenRequest,
): PowerMultiattackUseRequest {
  return {
    power: request.power,
    actorId: request.actorId,
    rule: request.rule,
    modifiers: request.modifiers,
    ...(request.criticalThreatMinimum === undefined
      ? {}
      : { criticalThreatMinimum: request.criticalThreatMinimum }),
    targets: request.targets.map(({ targetId, targetDefense, modifiers }) => ({
      targetId,
      targetDefense,
      ...(modifiers === undefined ? {} : { modifiers }),
    })),
  };
}

function toWeakenRequest(
  request: PowerMultiattackWeakenRequest,
  target: PowerMultiattackWeakenTarget,
  attack: PowerMultiattackAttackResult,
): PowerAttackWithWeakenRequest {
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
    traitId: target.traitId,
    resistanceModifiers: target.resistanceModifiers,
    ...(target.targetIsInsubstantial === undefined
      ? {}
      : { targetIsInsubstantial: target.targetIsInsubstantial }),
    ...(target.targetCharacter === undefined
      ? {}
      : { targetCharacter: target.targetCharacter }),
    ...(target.recoveryPolicy === undefined
      ? {}
      : { recoveryPolicy: target.recoveryPolicy }),
  };
}

function createMissResult(
  attack: PowerMultiattackAttackResult,
): PowerMultiattackWeakenTargetResult {
  return {
    targetId: attack.targetId,
    attack,
    resistance: null,
    weakenedTrait: null,
    lostPoints: 0,
    status: "miss",
    events: [],
  };
}

function toAttackContext(
  request: PowerAttackWithWeakenRequest,
): PowerWeakenAttackContext {
  return {
    powerId: request.use.power.id,
    effectId: request.use.rule.effectId,
    effect: getPowerEffectProfile(request.use.power, request.use.rule.effectId),
    request: request.use,
  };
}

function createSecondaryEffect(
  request: PowerMultiattackWeakenRequest,
  target: PowerMultiattackWeakenTarget,
  initialTurnKey: string,
): SecondaryWeakenRequest | undefined {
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
    traitId: target.traitId,
    resistanceModifiers: target.resistanceModifiers,
    ...(target.targetIsInsubstantial === undefined
      ? {}
      : { targetIsInsubstantial: target.targetIsInsubstantial }),
    ...(target.targetCharacter === undefined
      ? {}
      : { targetCharacter: target.targetCharacter }),
    ...(target.recoveryPolicy === undefined
      ? {}
      : { recoveryPolicy: target.recoveryPolicy }),
    initialTurnKey,
  };
}

export function executePowerMultiattackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerMultiattackWeakenRequest,
  rollD20?: D20Roller,
): PowerMultiattackWeakenResult {
  validateRequest(session, request);
  const multiattack = executePowerMultiattack(
    encounter,
    toAttackRequest(request),
    rollD20,
  );
  const initialTurnKey = `${multiattack.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerMultiattackWeakenTargetResult[] = [];
  const secondaryWeakens: SecondaryWeakenRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "weaken";
  })[] = [];
  const progressiveWeakenSchedules: ProgressivePowerWeakenSchedule[] = [];
  const concentrationWeakens: ConcentrationPowerWeakenRequest[] = [];
  const homingUses: PowerHomingMultiTargetWeakenUse[] = [];
  const events: SessionEvent[] = [];
  const effectRank = getPowerEffectProfile(
    request.power,
    request.rule.effectId,
  ).rank;

  for (const [index, attack] of multiattack.attacks.entries()) {
    const target = request.targets[index];
    if (attack.resolution.outcome === "miss") {
      if (multiattack.homing !== undefined) {
        homingUses.push({
          use: toWeakenRequest(request, target, attack),
          effectRank,
        });
      }
      targetResults.push(createMissResult(attack));
      continue;
    }

    const secondaryEffect = createSecondaryEffect(
      request,
      target,
      initialTurnKey,
    );
    if (secondaryEffect !== undefined) {
      secondaryWeakens.push(secondaryEffect);
      secondaryEffectSchedules.push(
        createSecondaryEffectSchedule("weaken", secondaryEffect),
      );
    }

    const weakenRequest = toWeakenRequest(request, target, attack);
    const resolution = resolvePowerWeakenAfterHit({
      encounter,
      attack: toAttackContext(weakenRequest),
      request: weakenRequest,
      session: currentSession,
      resistanceDifficultyBonus: 0,
      rollD20,
    });
    currentSession = resolution.session;
    events.push(...resolution.events);
    const progressiveWeakenSchedule =
      resolution.status === "weakened" &&
      resolution.weakenedTrait?.progressive === true &&
      hasPowerModifier(
        request.power,
        request.rule.effectId,
        PROGRESSIVE_MODIFIER_ID,
      )
        ? createProgressivePowerWeakenScheduleForEncounter(
            {
              power: request.power,
              actorId: request.actorId,
              targetId: target.targetId,
              effectId: request.rule.effectId,
              traitId: target.traitId,
              resistanceModifiers: target.resistanceModifiers,
              ...(target.targetIsInsubstantial === undefined
                ? {}
                : { targetIsInsubstantial: target.targetIsInsubstantial }),
            },
            multiattack.encounter,
          )
        : undefined;
    if (progressiveWeakenSchedule !== undefined) {
      progressiveWeakenSchedules.push(progressiveWeakenSchedule);
    }
    const concentration = createConcentrationPowerWeakenRequest(
      weakenRequest,
      resolution,
    );
    if (concentration !== undefined) {
      concentrationWeakens.push(concentration);
    }
    targetResults.push({
      targetId: attack.targetId,
      attack,
      resistance: resolution.resistance,
      weakenedTrait: resolution.weakenedTrait,
      lostPoints: resolution.lostPoints,
      status: resolution.status,
      ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
      ...(progressiveWeakenSchedule === undefined
        ? {}
        : { progressiveWeakenSchedule }),
      ...(concentration === undefined ? {} : { concentration }),
      events: resolution.events,
    });
  }

  const homing =
    multiattack.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetWeakenRequest(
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
    secondaryWeakens,
    secondaryEffectSchedules,
    progressiveWeakenSchedules,
    concentrationWeakens,
    ...(homing === undefined ? {} : { homing }),
    action: multiattack.action,
  };
}

export function executePowerMultiattackWithWeakenOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerMultiattackWeakenRequest,
  rollD20?: D20Roller,
): PowerMultiattackWeakenOutcomeResult {
  validateRequest(session, request);
  const multiattack = executePowerMultiattack(
    encounter,
    toAttackRequest(request),
    rollD20,
  );
  const initialTurnKey = `${multiattack.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerMultiattackWeakenTargetOutcomeResult[] = [];
  const secondaryWeakens: SecondaryWeakenRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "weaken";
  })[] = [];
  const progressiveWeakenSchedules: ProgressivePowerWeakenSchedule[] = [];
  const concentrationWeakens: ConcentrationPowerWeakenRequest[] = [];
  const homingUses: PowerHomingMultiTargetWeakenUse[] = [];
  const events: SessionEvent[] = [];
  const effectRank = getPowerEffectProfile(
    request.power,
    request.rule.effectId,
  ).rank;

  for (const [index, attack] of multiattack.attacks.entries()) {
    const target = request.targets[index];
    if (attack.resolution.outcome === "miss") {
      if (multiattack.homing !== undefined) {
        homingUses.push({
          use: toWeakenRequest(request, target, attack),
          effectRank,
        });
      }
      targetResults.push({
        ...createMissResult(attack),
        kind: "resolved",
      });
      continue;
    }

    const weakenRequest = toWeakenRequest(request, target, attack);
    const resolution = resolvePowerWeakenAfterHitOutcome({
      encounter,
      attack: toAttackContext(weakenRequest),
      request: weakenRequest,
      session: currentSession,
      resistanceDifficultyBonus: 0,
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
        weakenedTrait: null,
        lostPoints: 0,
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
      initialTurnKey,
    );
    if (secondaryEffect !== undefined) {
      secondaryWeakens.push(secondaryEffect);
      secondaryEffectSchedules.push(
        createSecondaryEffectSchedule("weaken", secondaryEffect),
      );
    }
    const progressiveWeakenSchedule =
      resolved.status === "weakened" &&
      resolved.weakenedTrait?.progressive === true &&
      hasPowerModifier(
        request.power,
        request.rule.effectId,
        PROGRESSIVE_MODIFIER_ID,
      )
        ? createProgressivePowerWeakenScheduleForEncounter(
            {
              power: request.power,
              actorId: request.actorId,
              targetId: target.targetId,
              effectId: request.rule.effectId,
              traitId: target.traitId,
              resistanceModifiers: target.resistanceModifiers,
              ...(target.targetIsInsubstantial === undefined
                ? {}
                : { targetIsInsubstantial: target.targetIsInsubstantial }),
            },
            multiattack.encounter,
          )
        : undefined;
    if (progressiveWeakenSchedule !== undefined) {
      progressiveWeakenSchedules.push(progressiveWeakenSchedule);
    }
    const concentration = createConcentrationPowerWeakenRequest(
      weakenRequest,
      resolved,
    );
    if (concentration !== undefined) {
      concentrationWeakens.push(concentration);
    }
    targetResults.push({
      kind: "resolved",
      targetId: attack.targetId,
      attack,
      resistance: resolved.resistance,
      weakenedTrait: resolved.weakenedTrait,
      lostPoints: resolved.lostPoints,
      status: resolved.status,
      ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
      ...(progressiveWeakenSchedule === undefined
        ? {}
        : { progressiveWeakenSchedule }),
      ...(concentration === undefined ? {} : { concentration }),
      events: resolved.events,
    });
  }

  const homing =
    multiattack.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetWeakenRequest(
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
      secondaryWeakens,
      secondaryEffectSchedules,
      progressiveWeakenSchedules,
      concentrationWeakens,
      ...(homing === undefined ? {} : { homing }),
      action: multiattack.action,
    },
  };
}

export { executeHomingMultiTargetPowerAttackWithWeaken } from "./execute-power-attack-homing-multi-target-weaken";
export type { PowerHomingMultiTargetWeakenResult } from "./execute-power-attack-homing-multi-target-weaken";
