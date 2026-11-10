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
import { getPowerEffectProfile } from "../../powers";
import type {
  AbsentAbilityId,
  SessionEvent,
  SessionState,
} from "../../session-state";
import { createAfflictionStages } from "./execute-power-saving-affliction";
import {
  executePowerSplitAttack,
  type PowerSplitAttackRequest,
  type PowerSplitAttackResult,
  type PowerSplitTarget,
} from "./execute-power-attack-split";
import {
  createProgressiveAfflictionAgenda,
  resolvePowerAfflictionAfterHit,
  resolvePowerAfflictionAfterHitOutcome,
  type PowerAfflictionAttackContext,
  type PowerAfflictionAfterHitOutcome,
  type PowerAttackWithAfflictionRequest,
} from "./execute-power-attack-affliction";
import {
  createPowerHomingSplitAfflictionRequest,
  type PowerHomingSplitAfflictionRequest,
  type PowerHomingSplitAfflictionUse,
} from "./execute-power-attack-homing-split-affliction";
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

export interface PowerSplitAfflictionTarget extends PowerSplitTarget {
  resistanceModifiers: readonly CheckModifier[];
  conditionInstanceIdPrefix: string;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}

export interface PowerSplitAfflictionRequest extends Omit<
  PowerSplitAttackRequest,
  "targets"
> {
  targets: readonly PowerSplitAfflictionTarget[];
}

export interface PowerSplitAfflictionTargetResult {
  targetId: string;
  rank: number;
  attack: PowerSplitAttackResult;
  resistance: SavingThrowResolution | null;
  stages: readonly AfflictionStage[];
  application: AfflictionStageResult | null;
  progressiveAfflictionSchedule?: ProgressiveAfflictionSchedule;
  concentration?: PowerConcentrationAffliction;
  secondaryEffect?: SecondaryAfflictionRequest;
  events: readonly SessionEvent[];
}

export interface PowerSplitAfflictionResult {
  request: PowerSplitAfflictionRequest;
  attacks: readonly PowerSplitAfflictionTargetResult[];
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
  secondaryAfflictions: readonly SecondaryAfflictionRequest[];
  secondaryEffectSchedules: readonly (SecondaryEffectSchedule & {
    kind: "affliction";
  })[];
  progressiveAfflictionSchedules: readonly ProgressiveAfflictionSchedule[];
  concentrationAfflictions: readonly PowerConcentrationAffliction[];
  action: ReturnType<typeof executePowerSplitAttack>["action"];
  homing?: PowerHomingSplitAfflictionRequest;
}

export interface PowerSplitAfflictionTargetAutomaticFailureResult extends Omit<
  PowerSplitAfflictionTargetResult,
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

export type PowerSplitAfflictionTargetOutcomeResult =
  | (PowerSplitAfflictionTargetResult & { kind: "resolved" })
  | PowerSplitAfflictionTargetAutomaticFailureResult;

export interface PowerSplitAfflictionOutcomeUse extends Omit<
  PowerSplitAfflictionResult,
  "attacks"
> {
  attacks: readonly PowerSplitAfflictionTargetOutcomeResult[];
}

export type PowerSplitAfflictionOutcomeResult = {
  kind: "resolved";
  use: PowerSplitAfflictionOutcomeUse;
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

function validateModifiers(modifiers: readonly CheckModifier[]): void {
  if (!Array.isArray(modifiers)) {
    throw new Error("split affliction resistance modifiers must be a list");
  }
  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error("split affliction resistance modifier must be an object");
    }
    assertOwnProperties(
      modifier,
      ["label", "value"],
      "split affliction resistance modifier fields must be own properties",
    );
    assertNonEmpty(
      modifier.label,
      "split affliction resistance modifier label must be a non-empty string",
    );
    if (!Number.isFinite(modifier.value)) {
      throw new Error(
        "split affliction resistance modifier value must be finite",
      );
    }
  }
}

function validateTarget(target: PowerSplitAfflictionTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("split affliction target must be an object");
  }
  assertOwnProperties(
    target,
    [
      "targetId",
      "targetDefense",
      "rank",
      "resistanceModifiers",
      "conditionInstanceIdPrefix",
    ],
    "split affliction target fields must be own properties",
  );
  validateModifiers(target.resistanceModifiers);
  assertNonEmpty(
    target.conditionInstanceIdPrefix,
    "split affliction condition instance id prefix must not be empty",
  );
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetCharacter") &&
    "targetCharacter" in target
  ) {
    throw new Error("split affliction target fields must be own properties");
  }
  if (
    target.targetCharacter !== undefined &&
    (typeof target.targetCharacter !== "object" ||
      target.targetCharacter === null)
  ) {
    throw new Error("split affliction target character must be an object");
  }
}

function validateRequest(request: PowerSplitAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("split affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "split affliction request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "split affliction actor id must not be empty",
  );
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("split affliction power must be an object");
  }
  if (!Array.isArray(request.power.modifiers)) {
    throw new Error("split affliction power modifiers must be a list");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("split affliction modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("split affliction rule must be an object");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("split affliction requires at least two targets");
  }
  for (const target of request.targets) validateTarget(target);
  if (
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      GENERIC_CONCENTRATION_MODIFIER_ID,
    )
  ) {
    throw new Error("split affliction does not support concentration");
  }
}

function toAfflictionRequest(
  request: PowerSplitAfflictionRequest,
  target: PowerSplitAfflictionTarget,
  attack: PowerSplitAttackResult,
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
  rank: number,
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
    effectRank: rank,
    request: request.use,
    criticalHit,
  };
}

function createMissResult(
  attack: PowerSplitAttackResult,
  stages: readonly AfflictionStage[],
): PowerSplitAfflictionTargetResult {
  return {
    targetId: attack.targetId,
    rank: attack.rank,
    attack,
    resistance: null,
    stages,
    application: null,
    events: [],
  };
}

function createSecondaryEffect(
  request: PowerSplitAfflictionRequest,
  target: PowerSplitAfflictionTarget,
  stagePlan: ReturnType<typeof createAfflictionStages>,
  attack: PowerSplitAttackResult,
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
      modifiers: attack.resolution.request.modifiers,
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
    effectRank: attack.rank,
  };
}

export function executePowerSplitWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSplitAfflictionRequest,
  rollD20?: D20Roller,
): PowerSplitAfflictionResult {
  validateRequest(request);
  const stagePlans = request.targets.map((target) =>
    createAfflictionStages(
      request.power,
      request.rule.effectId,
      target.targetId,
      target.conditionInstanceIdPrefix,
    ),
  );
  const split = executePowerSplitAttack(encounter, request, rollD20);
  const initialTurnKey = `${split.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerSplitAfflictionTargetResult[] = [];
  const secondaryAfflictions: SecondaryAfflictionRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "affliction";
  })[] = [];
  const progressiveAfflictionSchedules: ProgressiveAfflictionSchedule[] = [];
  const concentrationAfflictions: PowerConcentrationAffliction[] = [];
  const homingUses: PowerHomingSplitAfflictionUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of split.attacks.entries()) {
    const target = request.targets[index];
    const stagePlan = stagePlans[index];
    if (attack.resolution.outcome === "miss") {
      if (split.homing !== undefined) {
        homingUses.push({
          use: toAfflictionRequest(request, target, attack),
          effectRank: attack.rank,
        });
      }
      targetResults.push(createMissResult(attack, stagePlan.stages));
      continue;
    }

    const secondaryEffect = createSecondaryEffect(
      request,
      target,
      stagePlan,
      attack,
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
      attack: toAttackContext(
        afflictionRequest,
        attack.rank,
        attack.criticalHit,
      ),
      request: afflictionRequest,
      save: stagePlan.save,
      stages: stagePlan.stages,
      session: currentSession,
      rollD20,
    });
    currentSession = resolution.session;
    events.push(...resolution.events);
    const progressiveAfflictionSchedule = createProgressiveAfflictionAgenda(
      {
        ...afflictionRequest,
        use: {
          ...afflictionRequest.use,
          power: { ...request.power, rank: attack.rank },
        },
      },
      initialTurnKey,
      resolution.application,
    );
    if (progressiveAfflictionSchedule !== undefined) {
      progressiveAfflictionSchedules.push(progressiveAfflictionSchedule);
    }
    const concentration = createPowerConcentrationAfflictionFromApplication(
      split.encounter,
      currentSession,
      {
        actorId: request.actorId,
        targetId: target.targetId,
        power: { ...request.power, rank: attack.rank },
        effectId: request.rule.effectId,
        effectRank: attack.rank,
        conditionInstanceIdPrefix: target.conditionInstanceIdPrefix,
        resistanceModifiers: target.resistanceModifiers,
        ...(target.targetCharacter === undefined
          ? {}
          : { targetCharacter: target.targetCharacter }),
      },
      resolution.application,
    );
    if (concentration !== undefined) {
      concentrationAfflictions.push(concentration);
    }
    targetResults.push({
      targetId: attack.targetId,
      rank: attack.rank,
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
    split.homing === undefined
      ? undefined
      : createPowerHomingSplitAfflictionRequest(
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
    secondaryAfflictions,
    secondaryEffectSchedules,
    progressiveAfflictionSchedules,
    concentrationAfflictions,
    action: split.action,
    ...(homing === undefined ? {} : { homing }),
  };
}

export function executePowerSplitWithAfflictionOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSplitAfflictionRequest,
  rollD20?: D20Roller,
): PowerSplitAfflictionOutcomeResult {
  validateRequest(request);
  const stagePlans = request.targets.map((target) =>
    createAfflictionStages(
      request.power,
      request.rule.effectId,
      target.targetId,
      target.conditionInstanceIdPrefix,
    ),
  );
  const split = executePowerSplitAttack(encounter, request, rollD20);
  const initialTurnKey = `${split.encounter.round}:${request.actorId}`;
  let currentSession = session;
  const targetResults: PowerSplitAfflictionTargetOutcomeResult[] = [];
  const secondaryAfflictions: SecondaryAfflictionRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "affliction";
  })[] = [];
  const progressiveAfflictionSchedules: ProgressiveAfflictionSchedule[] = [];
  const concentrationAfflictions: PowerConcentrationAffliction[] = [];
  const homingUses: PowerHomingSplitAfflictionUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of split.attacks.entries()) {
    const target = request.targets[index];
    const stagePlan = stagePlans[index];
    if (attack.resolution.outcome === "miss") {
      if (split.homing !== undefined) {
        homingUses.push({
          use: toAfflictionRequest(request, target, attack),
          effectRank: attack.rank,
        });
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
        attack: toAttackContext(
          afflictionRequest,
          attack.rank,
          attack.criticalHit,
        ),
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
        rank: attack.rank,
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
      attack,
      initialTurnKey,
    );
    if (secondaryEffect !== undefined) {
      secondaryAfflictions.push(secondaryEffect);
      secondaryEffectSchedules.push(
        createSecondaryEffectSchedule("affliction", secondaryEffect),
      );
    }
    const progressiveAfflictionSchedule = createProgressiveAfflictionAgenda(
      {
        ...afflictionRequest,
        use: {
          ...afflictionRequest.use,
          power: { ...request.power, rank: attack.rank },
        },
      },
      initialTurnKey,
      resolved.application,
    );
    if (progressiveAfflictionSchedule !== undefined) {
      progressiveAfflictionSchedules.push(progressiveAfflictionSchedule);
    }
    const concentration = createPowerConcentrationAfflictionFromApplication(
      split.encounter,
      currentSession,
      {
        actorId: request.actorId,
        targetId: target.targetId,
        power: { ...request.power, rank: attack.rank },
        effectId: request.rule.effectId,
        effectRank: attack.rank,
        conditionInstanceIdPrefix: target.conditionInstanceIdPrefix,
        resistanceModifiers: target.resistanceModifiers,
        ...(target.targetCharacter === undefined
          ? {}
          : { targetCharacter: target.targetCharacter }),
      },
      resolved.application,
    );
    if (concentration !== undefined) {
      concentrationAfflictions.push(concentration);
    }
    targetResults.push({
      kind: "resolved",
      targetId: attack.targetId,
      rank: attack.rank,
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
    split.homing === undefined
      ? undefined
      : createPowerHomingSplitAfflictionRequest(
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
      secondaryAfflictions,
      secondaryEffectSchedules,
      progressiveAfflictionSchedules,
      concentrationAfflictions,
      action: split.action,
      ...(homing === undefined ? {} : { homing }),
    },
  };
}

export { executeHomingSplitAffliction } from "./execute-power-attack-homing-split-affliction";
export type { PowerHomingSplitAfflictionResult } from "./execute-power-attack-homing-split-affliction";
