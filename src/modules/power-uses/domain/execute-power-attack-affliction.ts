import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { resolveSecondChance } from "@/modules/advantages/domain/second-chance";
import { allowsEncounterSecondChance } from "@/modules/encounter-state/domain/second-chance-approvals";
import { isEncounterMinion } from "../../encounter-state/domain/takedown";
import { hasVerifiedImmunity } from "./immunity-profile";
import type { LinkedResistanceSnapshot } from "./linked-resistance-snapshot";
import { getAfflictionAdvantageContext } from "../../advantages/domain/affliction-advantage-context";
import type { AdvantageInstance } from "../../advantages/domain/types";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applyAfflictionStage,
  type AfflictionStage,
  type AfflictionStageResult,
} from "../../combat-consequences";
import {
  createCharacterSavingThrowModifier,
  getCharacterSavingThrowAutomaticFailureDetails,
  resolveSavingThrow,
  type CharacterSavingThrowModifierRequest,
  type CharacterSavingThrowRequest,
  type SavingThrowRequest,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import { getPowerEffectProfile } from "../../powers";
import { countModifierApplications } from "../../powers/domain/modifier-applications";
import {
  consumeTemporaryModifiersForCheck,
  wakeAfterEffectResistance,
  type AbsentAbilityId,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  getCurrentTurnKey,
  getNextTurnKey,
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import {
  createAfflictionStages,
  type ProgressiveAfflictionSaveRequest,
  type AfflictionResistance,
} from "./execute-power-saving-affliction";
import {
  createPowerConcentrationAfflictionFromApplication,
  type PowerConcentrationAffliction,
} from "./execute-concentration-power-affliction";
import type { SecondaryAfflictionRequest } from "./execute-secondary-power-attack-affliction";
import { getPowerSavingThrowDifficulty } from "./power-saving-difficulty";
import { hasPowerModifier } from "./power-object-target";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";
import {
  createProgressiveAfflictionSchedule,
  type ProgressiveAfflictionSchedule,
} from "./progressive-affliction-schedule";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface PowerAttackWithAfflictionRequest {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  conditionInstanceIdPrefix: string;
  criticalEffect?: "increased-effect";
  effectRank?: number;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"] & { advantages?: readonly AdvantageInstance[] };
}

export interface PowerHomingAfflictionRequest {
  use: PowerAttackWithAfflictionRequest;
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerAttackWithAfflictionResult {
  request: PowerAttackWithAfflictionRequest;
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  immuneBy?: "fearless" | "immunity";
  stages: readonly AfflictionStage[];
  application: AfflictionStageResult | null;
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
  secondaryEffect?: SecondaryAfflictionRequest;
  secondaryEffectSchedule?: SecondaryEffectSchedule & { kind: "affliction" };
  progressiveAfflictionSchedule?: ProgressiveAfflictionSchedule;
  concentration?: PowerConcentrationAffliction;
  homing?: PowerHomingAfflictionRequest;
}

export interface PowerAttackWithAfflictionAutomaticFailureResult extends Omit<
  PowerAttackWithAfflictionResult,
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

export type PowerAttackWithAfflictionOutcomeResult =
  | { kind: "resolved"; use: PowerAttackWithAfflictionResult }
  | PowerAttackWithAfflictionAutomaticFailureResult;

export interface PowerAfflictionAttackContext {
  powerId: string;
  effectId: string;
  effect: PowerAttackUseResult["effect"];
  request: PowerAttackUseRequest;
  criticalHit: boolean;
  effectRank?: number;
}

export interface PowerAfflictionAfterHitRequest {
  encounter?: EncounterState;
  attack: PowerAfflictionAttackContext;
  request: PowerAttackWithAfflictionRequest;
  save: AfflictionResistance;
  stages: readonly AfflictionStage[];
  session: SessionState;
  resistanceDifficultyBonus?: number;
  rollD20?: D20Roller;
  linkedResistance?: LinkedResistanceSnapshot;
}

export interface PowerAfflictionResolution {
  resistance: SavingThrowResolution;
  application: AfflictionStageResult;
  session: SessionState;
  events: readonly SessionEvent[];
}

export interface PowerAfflictionAutomaticFailureResolution {
  kind: "automatic-failure";
  resistance: null;
  application: null;
  savingThrow: SavingThrowRequest;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  consequence: "not-applied";
  explanation: string;
  session: SessionState;
  events: readonly SessionEvent[];
}

export type PowerAfflictionAfterHitOutcome =
  | { kind: "resolved"; resolution: PowerAfflictionResolution }
  | PowerAfflictionAutomaticFailureResolution;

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

function validateRequest(request: PowerAttackWithAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "resistanceModifiers", "conditionInstanceIdPrefix"],
    "power attack affliction request fields must be own properties",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("affliction resistance modifiers must be a list");
  }
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "condition instance id prefix must not be empty",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "criticalEffect") &&
    "criticalEffect" in request
  ) {
    throw new Error(
      "power attack affliction request fields must be own properties",
    );
  }
  if (
    request.criticalEffect !== undefined &&
    request.criticalEffect !== "increased-effect"
  ) {
    throw new Error("affliction critical effect is invalid");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetCharacter") &&
    "targetCharacter" in request
  ) {
    throw new Error(
      "power attack affliction request fields must be own properties",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "effectRank") &&
    "effectRank" in request
  ) {
    throw new Error(
      "power attack affliction request fields must be own properties",
    );
  }
  if (
    request.effectRank !== undefined &&
    (!Number.isInteger(request.effectRank) ||
      request.effectRank < 0 ||
      request.effectRank > request.use.power.rank)
  ) {
    throw new Error(
      "power attack affliction effect rank must be a non-negative rank within power rank",
    );
  }
  if (
    request.targetCharacter !== undefined &&
    (typeof request.targetCharacter !== "object" ||
      request.targetCharacter === null)
  ) {
    throw new Error("affliction target character must be an object");
  }
}

function createSecondaryEffect(
  request: PowerAttackWithAfflictionRequest,
  save: AfflictionResistance,
  stages: readonly AfflictionStage[],
  attack: PowerAttackUseResult,
): SecondaryAfflictionRequest | undefined {
  if (
    !hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      SECONDARY_EFFECT_MODIFIER_ID,
    )
  ) {
    return undefined;
  }

  return {
    use: request.use,
    resistanceModifiers: request.resistanceModifiers,
    conditionInstanceIdPrefix: request.conditionInstanceIdPrefix,
    ...(request.effectRank === undefined
      ? {}
      : { effectRank: request.effectRank }),
    ...(request.targetCharacter === undefined
      ? {}
      : { targetCharacter: request.targetCharacter }),
    save,
    stages,
    initialTurnKey: `${attack.execution.encounter.round}:${request.use.actorId}`,
  };
}

function createHomingAfflictionRetry(
  request: PowerAttackWithAfflictionRequest,
  attack: PowerAttackUseResult,
): PowerHomingAfflictionRequest | undefined {
  if (attack.homing === undefined) return undefined;
  return {
    use: request,
    attemptsRemaining: attack.homing.attemptsRemaining,
    nextTurnKey: attack.homing.nextTurnKey,
  };
}

function createProgressiveAfflictionSaveRequest(
  request: PowerAttackWithAfflictionRequest,
): ProgressiveAfflictionSaveRequest {
  return {
    power: request.use.power,
    actorId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: request.use.rule.effectId,
    modifiers: request.resistanceModifiers,
    conditionInstanceIdPrefix: request.conditionInstanceIdPrefix,
  };
}

export function createProgressiveAfflictionAgenda(
  request: PowerAttackWithAfflictionRequest,
  initialTurnKey: string,
  application: AfflictionStageResult,
): ProgressiveAfflictionSchedule | undefined {
  if (
    !hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      "progressiva",
    ) ||
    application.stage === null ||
    application.stage.failureDegree >= 3
  ) {
    return undefined;
  }

  return createProgressiveAfflictionSchedule(
    createProgressiveAfflictionSaveRequest(request),
    initialTurnKey,
  );
}

function validateHomingRequest(request: PowerHomingAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "attemptsRemaining", "nextTurnKey"],
    "homing affliction request fields must be own properties",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("homing affliction use must be an object");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing affliction attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing affliction next turn key must not be empty",
  );
}

function createResistanceModifiers(
  session: SessionState,
  request: PowerAttackWithAfflictionRequest,
  save: AfflictionResistance,
  linkedResistance?: LinkedResistanceSnapshot,
): {
  modifiers: readonly CheckModifier[];
  state: SessionState;
  events: readonly SessionEvent[];
} {
  const temporary = linkedResistance
    ? { modifiers: linkedResistance.temporaryModifiers, state: session, events: [] }
    : consumeTemporaryModifiersForCheck(
    session,
    request.use.targetId,
    "salvamento",
    getEffectDescriptors(request.use.power, request.use.rule.effectId),
  );
  const characterModifiers =
    request.targetCharacter === undefined
      ? []
      : [
          createCharacterSavingThrowModifier({
            character: request.targetCharacter,
            save,
            session: linkedResistance?.defenseSession ?? session,
            participantId: request.use.targetId,
          }),
        ];

  return {
    modifiers: [
      ...characterModifiers,
      ...request.resistanceModifiers,
      ...temporary.modifiers,
    ],
    state: temporary.state,
    events: temporary.events,
  };
}

function getAfflictionDifficulty(
  effectRank: number,
  criticalHit: boolean,
  criticalEffect: "increased-effect" | undefined,
  resistanceDifficultyBonus = 0,
) {
  if (
    !Number.isFinite(resistanceDifficultyBonus) ||
    resistanceDifficultyBonus < 0
  ) {
    throw new Error("affliction resistance difficulty bonus is invalid");
  }
  const difficulty = getPowerSavingThrowDifficulty(effectRank);
  const criticalBonus =
    criticalHit && criticalEffect === "increased-effect" ? 5 : 0;
  return {
    ...difficulty,
    value: difficulty.value + criticalBonus + resistanceDifficultyBonus,
  };
}

export function resolvePowerAfflictionAfterHit(
  input: PowerAfflictionAfterHitRequest,
): PowerAfflictionResolution {
  const { attack, request } = input;
  const effectRank = input.attack.effectRank ?? input.attack.effect.rank;
  if (!Number.isInteger(effectRank) || effectRank < 0) {
    throw new Error("affliction effect rank must be a non-negative integer");
  }
  const resistanceModifiers = createResistanceModifiers(
    input.session,
    request,
    input.save,
    input.linkedResistance,
  );
  const { result: resistance } = resolveSecondChance(
    input.encounter !== undefined && input.linkedResistance === undefined &&
      request.use.rule.effectId === "aflicao" &&
      allowsEncounterSecondChance(input.encounter, request.use.targetId, request.targetCharacter, {
        kind: "effect", effectId: "aflicao", sourceDescriptors: getEffectDescriptors(request.use.power, request.use.rule.effectId),
      }),
    () => resolveSavingThrow(
      {
        attackerId: request.use.actorId,
        targetId: request.use.targetId,
        effectId: request.use.rule.effectId,
        save: input.save,
        modifiers: [
          ...resistanceModifiers.modifiers,
          ...getAfflictionAdvantageContext(request.use.power, request.use.rule.effectId, request.targetCharacter?.advantages).modifiers,
        ],
        difficulty: getAfflictionDifficulty(
          effectRank,
          attack.criticalHit,
          request.criticalEffect,
          input.resistanceDifficultyBonus,
        ),
      },
      input.rollD20,
    ),
    (result) => ({ total: result.check.total, failed: result.outcome === "failed" }),
  );
  const wake = wakeAfterEffectResistance(resistanceModifiers.state, request.use.targetId);
  const application = applyAfflictionStage(
    wake.session,
    resistance,
    input.stages,
    {
      resistanceDescriptors: getEffectDescriptors(request.use.power, request.use.rule.effectId),
      ...(input.encounter && isEncounterMinion(input.encounter, request.use.targetId)
        ? { forcedFailureDegree: 3 }
        : { cumulative: hasPowerModifier(request.use.power, request.use.rule.effectId, "cumulativo") }),
    },
  );

  return {
    resistance,
    application,
    session: application.state,
    events: [...resistanceModifiers.events, ...wake.events, ...application.events],
  };
}

export function resolvePowerAfflictionAfterHitOutcome(
  input: PowerAfflictionAfterHitRequest,
): PowerAfflictionAfterHitOutcome {
  const { attack, request } = input;
  const effectRank = input.attack.effectRank ?? input.attack.effect.rank;
  if (!Number.isInteger(effectRank) || effectRank < 0) {
    throw new Error("affliction effect rank must be a non-negative integer");
  }

  if (request.targetCharacter !== undefined) {
    const preflightSavingThrow: SavingThrowRequest = {
      attackerId: request.use.actorId,
      targetId: request.use.targetId,
      effectId: request.use.rule.effectId,
      save: input.save,
      modifiers: request.resistanceModifiers,
      difficulty: getAfflictionDifficulty(
        effectRank,
        attack.criticalHit,
        request.criticalEffect,
        input.resistanceDifficultyBonus,
      ),
    };
    const automaticFailure = getCharacterSavingThrowAutomaticFailureDetails({
      ...preflightSavingThrow,
      character: request.targetCharacter,
      session: input.linkedResistance?.defenseSession ?? input.session,
      participantId: request.use.targetId,
    } satisfies CharacterSavingThrowRequest);

    if (automaticFailure !== undefined) {
      const resistanceModifiers = createResistanceModifiers(
        input.session,
        request,
        input.save,
        input.linkedResistance,
      );
      return {
        kind: "automatic-failure",
        resistance: null,
        application: null,
        savingThrow: {
          ...preflightSavingThrow,
          modifiers: resistanceModifiers.modifiers,
        },
        ...automaticFailure,
        consequence: "not-applied",
        session: resistanceModifiers.state,
        events: resistanceModifiers.events,
      };
    }
  }

  return {
    kind: "resolved",
    resolution: resolvePowerAfflictionAfterHit(input),
  };
}

export function executePowerAttackWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithAfflictionRequest,
  rollD20?: D20Roller,
): PowerAttackWithAfflictionResult {
  validateRequest(request);
  const { save, stages } = createAfflictionStages(
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    request.conditionInstanceIdPrefix,
  );
  const attack = executePowerAttack(encounter, request.use, rollD20, session);

  if (attack.execution.resolution.outcome === "miss") {
    const homing = createHomingAfflictionRetry(request, attack);
    return {
      request,
      attack,
      resistance: null,
      stages,
      application: null,
      encounter: attack.execution.encounter,
      session,
      events: [],
      ...(homing === undefined ? {} : { homing }),
    };
  }

  if (hasVerifiedImmunity({ encounter, session, targetId: request.use.targetId, targetPowers: request.targetCharacter?.powers,
    cause: "affliction", descriptors: getEffectDescriptors(request.use.power, request.use.rule.effectId) })) {
    return { request, attack, resistance: null, immuneBy: "immunity", stages, application: null,
      encounter: attack.execution.encounter, session, events: [] };
  }

  if (getAfflictionAdvantageContext(
    request.use.power, request.use.rule.effectId, request.targetCharacter?.advantages,
  ).fearless) {
    return {
      request, attack, resistance: null, immuneBy: "fearless", stages, application: null,
      encounter: attack.execution.encounter, session, events: [],
    };
  }

  const attackContext: PowerAfflictionAttackContext = {
    powerId: attack.powerId,
    effectId: attack.effectId,
    effect: attack.effect,
    request: attack.request,
    criticalHit: attack.execution.criticalHit,
    ...(request.effectRank === undefined
      ? {}
      : { effectRank: request.effectRank }),
  };
  const resolution = resolvePowerAfflictionAfterHit({
    encounter,
    attack: attackContext,
    request,
    save,
    stages,
    session,
    rollD20,
  });
  const secondaryEffect = createSecondaryEffect(request, save, stages, attack);
  const initialTurnKey = `${attack.execution.encounter.round}:${request.use.actorId}`;
  const effectiveRequest =
    request.effectRank === undefined
      ? request
      : {
          ...request,
          use: {
            ...request.use,
            power: { ...request.use.power, rank: request.effectRank },
          },
        };
  const progressiveAfflictionSchedule = createProgressiveAfflictionAgenda(
    effectiveRequest,
    initialTurnKey,
    resolution.application,
  );
  const concentration = createPowerConcentrationAfflictionFromApplication(
    attack.execution.encounter,
    resolution.session,
    {
      actorId: request.use.actorId,
      targetId: request.use.targetId,
      power: effectiveRequest.use.power,
      effectId: request.use.rule.effectId,
      effectRank: request.effectRank ?? attack.effect.rank,
      conditionInstanceIdPrefix: request.conditionInstanceIdPrefix,
      resistanceModifiers: request.resistanceModifiers,
    },
    resolution.application,
  );

  return {
    request,
    attack,
    resistance: resolution.resistance,
    stages,
    application: resolution.application,
    encounter: attack.execution.encounter,
    session: resolution.session,
    events: resolution.events,
    ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
    ...(secondaryEffect === undefined
      ? {}
      : {
          secondaryEffectSchedule: createSecondaryEffectSchedule(
            "affliction",
            secondaryEffect,
          ),
        }),
    ...(progressiveAfflictionSchedule === undefined
      ? {}
      : { progressiveAfflictionSchedule }),
    ...(concentration === undefined ? {} : { concentration }),
  };
}

export function executePowerAttackWithAfflictionOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithAfflictionRequest,
  rollD20?: D20Roller,
): PowerAttackWithAfflictionOutcomeResult {
  validateRequest(request);
  if (request.targetCharacter === undefined) {
    return {
      kind: "resolved",
      use: executePowerAttackWithAffliction(
        encounter,
        session,
        request,
        rollD20,
      ),
    };
  }

  const effect = getPowerEffectProfile(
    request.use.power,
    request.use.rule.effectId,
  );
  const effectRank = request.effectRank ?? effect.rank;
  const { save, stages } = createAfflictionStages(
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    request.conditionInstanceIdPrefix,
  );
  const preflightSavingThrow: SavingThrowRequest = {
    attackerId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: request.use.rule.effectId,
    save,
    modifiers: request.resistanceModifiers,
    difficulty: getPowerSavingThrowDifficulty(effectRank),
  };
  const automaticFailure = getCharacterSavingThrowAutomaticFailureDetails({
    ...preflightSavingThrow,
    character: request.targetCharacter,
    session,
    participantId: request.use.targetId,
  } satisfies CharacterSavingThrowRequest);

  if (automaticFailure === undefined || getAfflictionAdvantageContext(
    request.use.power, request.use.rule.effectId, request.targetCharacter?.advantages,
  ).fearless) {
    return {
      kind: "resolved",
      use: executePowerAttackWithAffliction(
        encounter,
        session,
        request,
        rollD20,
      ),
    };
  }

  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.execution.resolution.outcome === "miss") {
    const homing = createHomingAfflictionRetry(request, attack);
    return {
      kind: "resolved",
      use: {
        request,
        attack,
        resistance: null,
        stages,
        application: null,
        encounter: attack.execution.encounter,
        session,
        events: [],
        ...(homing === undefined ? {} : { homing }),
      },
    };
  }

  const resistanceModifiers = createResistanceModifiers(session, request, save);
  return {
    kind: "automatic-failure",
    request,
    attack,
    resistance: null,
    stages,
    application: null,
    encounter: attack.execution.encounter,
    session: resistanceModifiers.state,
    events: resistanceModifiers.events,
    savingThrow: {
      ...preflightSavingThrow,
      modifiers: resistanceModifiers.modifiers,
      difficulty: getAfflictionDifficulty(
        effectRank,
        attack.execution.criticalHit,
        request.criticalEffect,
      ),
    },
    ...automaticFailure,
    consequence: "not-applied",
  };
}

export function executeHomingPowerAttackWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingAfflictionRequest,
  rollD20?: D20Roller,
): PowerAttackWithAfflictionResult {
  validateHomingRequest(request);
  validateRequest(request.use);
  if (request.use.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== request.use.use.actorId) {
    throw new Error(
      "homing affliction retry actor must be the active participant",
    );
  }
  if (request.nextTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  const configuredAttempts = countModifierApplications(
    request.use.use.power.modifiers,
    request.use.use.rule.effectId,
    "teleguiado",
  );
  if (configuredAttempts === 0) {
    throw new Error("homing retry requires teleguiado modifier");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error("homing attempts remaining exceed configured applications");
  }

  const retryRequest: PowerAttackWithAfflictionRequest = {
    ...request.use,
    use: {
      ...request.use.use,
      rule: { ...request.use.use.rule, actionType: "free" },
    },
  };
  const result = executePowerAttackWithAffliction(
    encounter,
    session,
    retryRequest,
    rollD20,
  );
  const attemptsRemaining = request.attemptsRemaining - 1;
  if (
    attemptsRemaining === 0 ||
    result.attack.execution.resolution.outcome !== "miss"
  ) {
    const { homing: _ignored, ...withoutHoming } = result;
    return withoutHoming;
  }

  return {
    ...result,
    homing: {
      use: retryRequest,
      attemptsRemaining,
      nextTurnKey:
        result.attack.homing?.nextTurnKey ??
        getNextTurnKey(
          result.attack.execution.encounter,
          retryRequest.use.actorId,
        ),
    },
  };
}
