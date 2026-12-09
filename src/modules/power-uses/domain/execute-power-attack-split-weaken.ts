import type { CheckModifier, D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import { getPowerEffectProfile } from "../../powers";
import type {
  SessionEvent,
  SessionState,
  WeakenedTrait,
  WeakenedTraitRecoveryPolicy,
} from "../../session-state";
import type { SavingThrowResolution } from "../../combat-resolution";
import {
  executePowerSplitAttack,
  type PowerSplitAttackRequest,
  type PowerSplitAttackResult,
  type PowerSplitTarget,
} from "./execute-power-attack-split";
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
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";
import { validateWeakenedTraitRecoveryPolicyField } from "./weaken-resolution";

const PROGRESSIVE_MODIFIER_ID = "progressiva";
const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface PowerSplitWeakenTarget extends PowerSplitTarget {
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
  targetCharacter?: PowerAttackWithWeakenRequest["targetCharacter"];
  recoveryPolicy?: WeakenedTraitRecoveryPolicy;
}

export interface PowerSplitWeakenRequest extends Omit<
  PowerSplitAttackRequest,
  "targets"
> {
  targets: readonly PowerSplitWeakenTarget[];
}

export interface PowerSplitWeakenTargetResult {
  targetId: string;
  rank: number;
  attack: PowerSplitAttackResult;
  resistance: SavingThrowResolution | null;
  weakenedTrait: WeakenedTrait | null;
  lostPoints: number;
  status: PowerAttackWithWeakenStatus;
  secondaryEffect?: SecondaryWeakenRequest;
  progressiveWeakenSchedule?: ProgressivePowerWeakenSchedule;
  concentration?: ConcentrationPowerWeakenRequest;
  events: readonly SessionEvent[];
}

export interface PowerSplitWeakenTargetAutomaticFailureResult extends Omit<
  PowerSplitWeakenTargetResult,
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

export type PowerSplitWeakenTargetOutcomeResult =
  | (PowerSplitWeakenTargetResult & { kind: "resolved" })
  | PowerSplitWeakenTargetAutomaticFailureResult;

export interface PowerSplitWeakenResult {
  request: PowerSplitWeakenRequest;
  attacks: readonly PowerSplitWeakenTargetResult[];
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
  action: ReturnType<typeof executePowerSplitAttack>["action"];
}

export interface PowerSplitWeakenOutcomeUse extends Omit<
  PowerSplitWeakenResult,
  "attacks"
> {
  attacks: readonly PowerSplitWeakenTargetOutcomeResult[];
}

export type PowerSplitWeakenOutcomeResult = {
  kind: "resolved";
  use: PowerSplitWeakenOutcomeUse;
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

function validateTarget(target: PowerSplitWeakenTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("split weaken target must be an object");
  }
  assertOwnProperties(
    target,
    ["targetId", "targetDefense", "rank", "traitId", "resistanceModifiers"],
    "split weaken target fields must be own properties",
  );
  assertNonEmpty(target.traitId, "split weaken trait id must not be empty");
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in target
  ) {
    throw new Error("split weaken target fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetCharacter") &&
    "targetCharacter" in target
  ) {
    throw new Error("split weaken target fields must be own properties");
  }
  if (
    target.targetIsInsubstantial !== undefined &&
    typeof target.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("split weaken target insubstantial flag must be boolean");
  }
  if (
    target.targetCharacter !== undefined &&
    (typeof target.targetCharacter !== "object" ||
      target.targetCharacter === null)
  ) {
    throw new Error("split weaken target character must be an object");
  }
  validateWeakenedTraitRecoveryPolicyField(target);
}

function validateRequest(
  session: SessionState,
  request: PowerSplitWeakenRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("split weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "split weaken request fields must be own properties",
  );
  assertNonEmpty(request.actorId, "split weaken actor id must not be empty");
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("split weaken power must be an object");
  }
  if (!Array.isArray(request.power.modifiers)) {
    throw new Error("split weaken power modifiers must be a list");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("split weaken modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("split weaken rule must be an object");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("split weaken requires at least two targets");
  }
  for (const target of request.targets) {
    validateTarget(target);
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

function toWeakenRequest(
  request: PowerSplitWeakenRequest,
  target: PowerSplitWeakenTarget,
  attack: PowerSplitAttackResult,
): PowerAttackWithWeakenRequest {
  return {
    use: {
      power: request.power,
      actorId: request.actorId,
      targetId: target.targetId,
      rule: request.rule,
      modifiers: request.modifiers,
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

function toAttackContext(
  request: PowerAttackWithWeakenRequest,
  rank: number,
): PowerWeakenAttackContext {
  return {
    powerId: request.use.power.id,
    effectId: request.use.rule.effectId,
    effect: getPowerEffectProfile(request.use.power, request.use.rule.effectId),
    effectRank: rank,
    request: request.use,
  };
}

function createMissResult(
  attack: PowerSplitAttackResult,
): PowerSplitWeakenTargetResult {
  return {
    targetId: attack.targetId,
    rank: attack.rank,
    attack,
    resistance: null,
    weakenedTrait: null,
    lostPoints: 0,
    status: "miss",
    events: [],
  };
}

function createSecondaryEffect(
  request: PowerSplitWeakenRequest,
  target: PowerSplitWeakenTarget,
  attack: PowerSplitAttackResult,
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
    effectRank: attack.rank,
  };
}

export function executePowerSplitWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSplitWeakenRequest,
  rollD20?: D20Roller,
): PowerSplitWeakenResult {
  validateRequest(session, request);
  const split = executePowerSplitAttack(encounter, request, rollD20);
  const initialTurnKey = `${split.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerSplitWeakenTargetResult[] = [];
  const secondaryWeakens: SecondaryWeakenRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "weaken";
  })[] = [];
  const progressiveWeakenSchedules: ProgressivePowerWeakenSchedule[] = [];
  const concentrationWeakens: ConcentrationPowerWeakenRequest[] = [];
  const homingUses: PowerHomingMultiTargetWeakenUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of split.attacks.entries()) {
    const target = request.targets[index];
    if (attack.resolution.outcome === "miss") {
      if (split.homing !== undefined) {
        homingUses.push({
          use: toWeakenRequest(request, target, attack),
          effectRank: attack.rank,
        });
      }
      targetResults.push(createMissResult(attack));
      continue;
    }

    const secondaryEffect = createSecondaryEffect(
      request,
      target,
      attack,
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
      attack: toAttackContext(weakenRequest, attack.rank),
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
              power: { ...request.power, rank: attack.rank },
              actorId: request.actorId,
              targetId: target.targetId,
              effectId: request.rule.effectId,
              traitId: target.traitId,
              resistanceModifiers: target.resistanceModifiers,
              ...(target.targetIsInsubstantial === undefined
                ? {}
                : { targetIsInsubstantial: target.targetIsInsubstantial }),
            },
            split.encounter,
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
      rank: attack.rank,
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
    split.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetWeakenRequest(
          split.encounter,
          homingUses,
          split.homing.attemptsRemaining,
        );

  return {
    request,
    attacks: targetResults,
    encounter: split.encounter,
    session: currentSession,
    events,
    secondaryWeakens,
    secondaryEffectSchedules,
    progressiveWeakenSchedules,
    concentrationWeakens,
    ...(homing === undefined ? {} : { homing }),
    action: split.action,
  };
}

export function executePowerSplitWithWeakenOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSplitWeakenRequest,
  rollD20?: D20Roller,
): PowerSplitWeakenOutcomeResult {
  validateRequest(session, request);
  const split = executePowerSplitAttack(encounter, request, rollD20);
  const initialTurnKey = `${split.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerSplitWeakenTargetOutcomeResult[] = [];
  const secondaryWeakens: SecondaryWeakenRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "weaken";
  })[] = [];
  const progressiveWeakenSchedules: ProgressivePowerWeakenSchedule[] = [];
  const concentrationWeakens: ConcentrationPowerWeakenRequest[] = [];
  const homingUses: PowerHomingMultiTargetWeakenUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of split.attacks.entries()) {
    const target = request.targets[index];
    if (attack.resolution.outcome === "miss") {
      if (split.homing !== undefined) {
        homingUses.push({
          use: toWeakenRequest(request, target, attack),
          effectRank: attack.rank,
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
      attack: toAttackContext(weakenRequest, attack.rank),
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
        rank: attack.rank,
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
      attack,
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
              power: { ...request.power, rank: attack.rank },
              actorId: request.actorId,
              targetId: target.targetId,
              effectId: request.rule.effectId,
              traitId: target.traitId,
              resistanceModifiers: target.resistanceModifiers,
              ...(target.targetIsInsubstantial === undefined
                ? {}
                : { targetIsInsubstantial: target.targetIsInsubstantial }),
            },
            split.encounter,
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
      rank: attack.rank,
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
    split.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetWeakenRequest(
          split.encounter,
          homingUses,
          split.homing.attemptsRemaining,
        );

  return {
    kind: "resolved",
    use: {
      request,
      attacks: targetResults,
      encounter: split.encounter,
      session: currentSession,
      events,
      secondaryWeakens,
      secondaryEffectSchedules,
      progressiveWeakenSchedules,
      concentrationWeakens,
      ...(homing === undefined ? {} : { homing }),
      action: split.action,
    },
  };
}

export { executeHomingMultiTargetPowerAttackWithWeaken } from "./execute-power-attack-homing-multi-target-weaken";
export type { PowerHomingMultiTargetWeakenResult } from "./execute-power-attack-homing-multi-target-weaken";
