import type { CheckModifier, D20Roller } from "../../check-resolution";
import { getWeakenDefenseTargetInvestment } from "../../character-defense/domain/project-character-defenses";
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
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  applySessionEvent,
  clampSessionWeakenLoss,
  consumeTemporaryModifiersForCheck,
  getWeakenedTraitPoints,
  type AbsentAbilityId,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
  type WeakenedTraitRecoveryPolicy,
} from "../../session-state";
import {
  getCurrentTurnKey,
  getNextTurnKey,
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";
import { getMultiattackResistanceBonus } from "./multiattack-resolution";
import type { SecondaryWeakenRequest } from "./execute-secondary-power-attack-weaken";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";
import {
  createProgressivePowerWeakenScheduleForEncounter,
  type ProgressivePowerWeakenSchedule,
} from "./progressive-weaken-schedule";
import {
  getWeakenDifficulty,
  getWeakenEffectiveRank,
  getWeakenedTraitId,
  getWeakenLoss,
  getWeakenResistance,
  validateWeakenedTraitRecoveryPolicyField,
  CONCENTRATION_WEAKEN_MODIFIER_ID,
  INCURABLE_MODIFIER_ID,
  WEAKEN_EFFECT_ID,
} from "./weaken-resolution";

export interface PowerAttackWithWeakenRequest {
  use: PowerAttackUseRequest;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  effectRank?: number;
  targetIsInsubstantial?: boolean;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
  recoveryPolicy?: WeakenedTraitRecoveryPolicy;
}

export interface PowerHomingWeakenRequest {
  use: PowerAttackWithWeakenRequest;
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface ProgressivePowerWeakenRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  effectRank?: number;
  targetIsInsubstantial?: boolean;
}

export type ProgressivePowerWeakenStatus = "ended" | "progressed" | "capped";

export interface ProgressivePowerWeakenResult {
  request: ProgressivePowerWeakenRequest;
  resistance: SavingThrowResolution;
  weakenedTrait: WeakenedTrait;
  lostPoints: number;
  status: ProgressivePowerWeakenStatus;
  session: SessionState;
  events: readonly SessionEvent[];
}

export type PowerAttackWithWeakenStatus =
  | "miss"
  | "resisted"
  | "weakened"
  | "capped";

export interface PowerAttackWithWeakenResult {
  request: PowerAttackWithWeakenRequest;
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  weakenedTrait: WeakenedTrait | null;
  lostPoints: number;
  status: PowerAttackWithWeakenStatus;
  secondaryEffect?: SecondaryWeakenRequest;
  secondaryEffectSchedule?: SecondaryEffectSchedule & { kind: "weaken" };
  progressiveWeakenSchedule?: ProgressivePowerWeakenSchedule;
  homing?: PowerHomingWeakenRequest;
  session: SessionState;
  events: readonly SessionEvent[];
}

export interface PowerAttackWithWeakenAutomaticFailureResult extends Omit<
  PowerAttackWithWeakenResult,
  "resistance" | "weakenedTrait" | "lostPoints" | "status"
> {
  kind: "automatic-failure";
  resistance: null;
  weakenedTrait: null;
  lostPoints: 0;
  savingThrow: SavingThrowRequest;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  consequence: "not-applied";
  explanation: string;
}

export type PowerAttackWithWeakenOutcomeResult =
  | { kind: "resolved"; use: PowerAttackWithWeakenResult }
  | PowerAttackWithWeakenAutomaticFailureResult;

export interface PowerWeakenResolution {
  resistance: SavingThrowResolution;
  weakenedTrait: WeakenedTrait | null;
  lostPoints: number;
  status: PowerAttackWithWeakenStatus;
  session: SessionState;
  events: readonly SessionEvent[];
}

export interface PowerWeakenAutomaticFailureResolution {
  kind: "automatic-failure";
  resistance: null;
  savingThrow: SavingThrowRequest;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  consequence: "not-applied";
  explanation: string;
  session: SessionState;
  events: readonly SessionEvent[];
}

export type PowerWeakenAfterHitOutcome =
  | { kind: "resolved"; resolution: PowerWeakenResolution }
  | PowerWeakenAutomaticFailureResolution;

export interface PowerWeakenAttackContext {
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  request: PowerAttackUseRequest;
  effectRank?: number;
}

export interface PowerWeakenAfterHitRequest {
  attack: PowerWeakenAttackContext;
  request: PowerAttackWithWeakenRequest;
  session: SessionState;
  resistanceDifficultyBonus?: number;
  rollD20?: D20Roller;
}

const HOMING_MODIFIER_ID = "teleguiado";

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

function validateHomingWeakenRequest(request: PowerHomingWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "attemptsRemaining", "nextTurnKey"],
    "homing weaken request fields must be own properties",
  );
  if (
    typeof request.use !== "object" ||
    request.use === null ||
    typeof request.use.use !== "object" ||
    request.use.use === null
  ) {
    throw new Error("homing weaken use must be an object");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing weaken attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing weaken next turn key must not be empty",
  );
}

function createHomingWeakenRetry(
  request: PowerAttackWithWeakenRequest,
  attack: PowerAttackUseResult,
): PowerHomingWeakenRequest | undefined {
  if (attack.homing === undefined) return undefined;
  return {
    use: request,
    attemptsRemaining: attack.homing.attemptsRemaining,
    nextTurnKey: attack.homing.nextTurnKey,
  };
}

function createSecondaryEffect(
  request: PowerAttackWithWeakenRequest,
  attack: PowerAttackUseResult,
): SecondaryWeakenRequest | undefined {
  if (
    !hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      "efeito-secundario",
    )
  ) {
    return undefined;
  }

  return {
    use: request.use,
    traitId: request.traitId,
    resistanceModifiers: request.resistanceModifiers,
    ...(request.effectRank === undefined
      ? {}
      : { effectRank: request.effectRank }),
    ...(request.targetIsInsubstantial === undefined
      ? {}
      : { targetIsInsubstantial: request.targetIsInsubstantial }),
    ...(request.targetCharacter === undefined
      ? {}
      : { targetCharacter: request.targetCharacter }),
    ...(request.recoveryPolicy === undefined
      ? {}
      : { recoveryPolicy: request.recoveryPolicy }),
    initialTurnKey: `${attack.execution.encounter.round}:${request.use.actorId}`,
  };
}

function createProgressiveWeakenScheduleAfterHit(
  request: PowerAttackWithWeakenRequest,
  attack: PowerAttackUseResult,
  resolution: PowerWeakenResolution,
): ProgressivePowerWeakenSchedule | undefined {
  if (
    resolution.status !== "weakened" ||
    resolution.weakenedTrait?.progressive !== true ||
    !hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      "progressiva",
    )
  ) {
    return undefined;
  }

  const progressiveRequest: ProgressivePowerWeakenRequest = {
    power: request.use.power,
    actorId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: request.use.rule.effectId,
    traitId: request.traitId,
    resistanceModifiers: request.resistanceModifiers,
    ...(request.effectRank === undefined
      ? {}
      : { effectRank: request.effectRank }),
    ...(request.targetIsInsubstantial === undefined
      ? {}
      : { targetIsInsubstantial: request.targetIsInsubstantial }),
  };
  return createProgressivePowerWeakenScheduleForEncounter(
    progressiveRequest,
    attack.execution.encounter,
  );
}

function validateRequest(request: PowerAttackWithWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "traitId", "resistanceModifiers"],
    "power attack weaken request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "effectRank") &&
    "effectRank" in request
  ) {
    throw new Error(
      "power attack weaken request fields must be own properties",
    );
  }
  if (
    request.effectRank !== undefined &&
    (!Number.isInteger(request.effectRank) ||
      request.effectRank < 0 ||
      request.effectRank > request.use.power.rank)
  ) {
    throw new Error(
      "power attack weaken effect rank must be a non-negative rank within power rank",
    );
  }
  assertNonEmpty(request.traitId, "weakened trait id must not be empty");
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "power attack weaken request fields must be own properties",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetCharacter") &&
    "targetCharacter" in request
  ) {
    throw new Error(
      "power attack weaken request fields must be own properties",
    );
  }
  if (
    request.targetCharacter !== undefined &&
    (typeof request.targetCharacter !== "object" ||
      request.targetCharacter === null)
  ) {
    throw new Error("weaken target character must be an object");
  }
  validateWeakenedTraitRecoveryPolicyField(request);
}

export function validatePowerAttackWithWeakenRequest(
  session: SessionState,
  request: PowerAttackWithWeakenRequest,
): void {
  validateRequest(request);
  if (request.use.rule.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }
  getWeakenDefenseTargetInvestment(
    request.traitId,
    request.targetCharacter,
  );
  getWeakenResistance(request.use.power, request.use.rule.effectId);
  getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    request.effectRank ?? request.use.power.rank,
    request.targetIsInsubstantial,
  );
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    "power weaken requires afeta-objetos for object target",
    "power weaken affects only objects",
  );
}

function validateProgressiveRequest(
  request: ProgressivePowerWeakenRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("progressive weaken request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "effectId",
      "traitId",
      "resistanceModifiers",
    ],
    "progressive weaken request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "progressive weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "progressive weaken target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "progressive weaken effect id must not be empty",
  );
  assertNonEmpty(
    request.traitId,
    "progressive weaken trait id must not be empty",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("progressive weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "effectRank") &&
    "effectRank" in request
  ) {
    throw new Error("progressive weaken request fields must be own properties");
  }
  if (
    request.effectRank !== undefined &&
    (!Number.isInteger(request.effectRank) ||
      request.effectRank < 0 ||
      request.effectRank > request.power.rank)
  ) {
    throw new Error(
      "progressive weaken effect rank must be a non-negative rank within power rank",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error("progressive weaken request fields must be own properties");
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
}

export function resolvePowerWeakenAfterHit(
  input: PowerWeakenAfterHitRequest,
): PowerWeakenResolution {
  const { request, attack } = input;
  const effectRank = input.attack.effectRank ?? attack.effect.rank;
  if (!Number.isInteger(effectRank) || effectRank < 0) {
    throw new Error("weaken effect rank must be a non-negative integer");
  }
  const resistanceSave = getWeakenResistance(
    request.use.power,
    request.use.rule.effectId,
  );
  const effectiveRank = getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    effectRank,
    request.targetIsInsubstantial,
  );
  const resistanceModifiers = createWeakenResistanceModifiers(
    input.session,
    request,
    resistanceSave,
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.use.actorId,
      targetId: request.use.targetId,
      effectId: request.use.rule.effectId,
      save: resistanceSave,
      modifiers: resistanceModifiers.modifiers,
      difficulty: getWeakenDifficulty(
        effectiveRank,
        input.resistanceDifficultyBonus,
      ),
    },
    input.rollD20,
  );

  if (resistance.outcome === "resisted") {
    return {
      resistance,
      weakenedTrait: null,
      lostPoints: 0,
      status: "resisted",
      session: resistanceModifiers.state,
      events: resistanceModifiers.events,
    };
  }

  const defenseTarget = getWeakenDefenseTargetInvestment(
    request.traitId,
    request.targetCharacter,
  );
  const traitId = defenseTarget?.defenseId ?? request.traitId;
  const canonicalWeakenedTraitId = getWeakenedTraitId(
    attack.powerId,
    attack.effectId,
    traitId,
  );
  const source = `power:${attack.powerId}:effect:${attack.effectId}`;
  const legacySourcePrefix = `${source}:trait:`;
  const currentTraits =
    resistanceModifiers.state.participants[request.use.targetId]?.weakenedTraits ??
    [];
  const matchingTraits =
    defenseTarget === undefined
      ? currentTraits.filter(
          (weakenedTrait) => weakenedTrait.id === canonicalWeakenedTraitId,
        )
      : currentTraits.filter(
          (weakenedTrait) =>
            (weakenedTrait.source === source ||
              (weakenedTrait.source === undefined &&
                weakenedTrait.id.startsWith(legacySourcePrefix))) &&
            getWeakenDefenseTargetInvestment(
              weakenedTrait.traitId,
              request.targetCharacter,
            )?.defenseId === defenseTarget.defenseId,
        );
  const current =
    matchingTraits.find(
      (weakenedTrait) => weakenedTrait.id === canonicalWeakenedTraitId,
    ) ?? matchingTraits[0];
  const weakenedTraitId = current?.id ?? canonicalWeakenedTraitId;
  const currentPoints = current?.points ?? 0;
  const alreadyLost =
    defenseTarget === undefined
      ? currentPoints
      : matchingTraits.reduce(
          (total, weakenedTrait) => total + weakenedTrait.points,
          0,
        );
  const resistanceMarginLoss = clampSessionWeakenLoss(
    resistanceModifiers.state,
    request.use.targetId,
    traitId,
    getWeakenLoss(
      resistance.check.request.target.value,
      resistance.check.total,
      effectiveRank,
      alreadyLost,
    ),
  );
  const remainingDefenseInvestment =
    defenseTarget === undefined
      ? resistanceMarginLoss
      : Math.max(
          0,
          defenseTarget.investment -
            getWeakenedTraitPoints(
              resistanceModifiers.state,
              request.use.targetId,
              defenseTarget.defenseId,
            ),
        );
  const loss = Math.min(resistanceMarginLoss, remainingDefenseInvestment);

  if (loss === 0) {
    return {
      resistance,
      weakenedTrait: current ?? null,
      lostPoints: 0,
      status: "capped",
      session: resistanceModifiers.state,
      events: resistanceModifiers.events,
    };
  }

  const weakenedTrait: WeakenedTrait = {
    id: weakenedTraitId,
    participantId: request.use.targetId,
    traitId,
    points: currentPoints + loss,
    maximum: effectiveRank,
    source,
    descriptors: [...attack.request.power.descriptors],
    ...(hasPowerModifier(
      attack.request.power,
      attack.effectId,
      INCURABLE_MODIFIER_ID,
    )
      ? { incurable: true }
      : {}),
    ...(hasPowerModifier(attack.request.power, attack.effectId, "progressiva")
      ? { progressive: true }
      : {}),
    ...(hasPowerModifier(
      attack.request.power,
      attack.effectId,
      CONCENTRATION_WEAKEN_MODIFIER_ID,
    )
      ? { concentration: true }
      : {}),
    ...(request.recoveryPolicy === undefined
      ? {}
      : { recoveryPolicy: request.recoveryPolicy }),
  };
  const event: SessionEvent = {
    type: "apply-weakened-trait",
    weakenedTrait,
  };
  const applied = applySessionEvent(resistanceModifiers.state, event);

  return {
    resistance,
    weakenedTrait,
    lostPoints: loss,
    status: "weakened",
    session: applied.state,
    events: [...resistanceModifiers.events, event],
  };
}

function createWeakenResistanceModifiers(
  session: SessionState,
  request: PowerAttackWithWeakenRequest,
  resistanceSave: ReturnType<typeof getWeakenResistance>,
): {
  modifiers: readonly CheckModifier[];
  state: SessionState;
  events: readonly SessionEvent[];
} {
  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.use.targetId,
    "salvamento",
    request.use.power.descriptors,
  );
  const characterModifiers =
    request.targetCharacter === undefined
      ? []
      : [
          createCharacterSavingThrowModifier({
            character: request.targetCharacter,
            save: resistanceSave,
            session,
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

export function resolvePowerWeakenAfterHitOutcome(
  input: PowerWeakenAfterHitRequest,
): PowerWeakenAfterHitOutcome {
  const targetCharacter = input.request.targetCharacter;
  if (targetCharacter === undefined) {
    return {
      kind: "resolved",
      resolution: resolvePowerWeakenAfterHit(input),
    };
  }

  const { request, attack } = input;
  const effectRank = input.attack.effectRank ?? attack.effect.rank;
  if (!Number.isInteger(effectRank) || effectRank < 0) {
    throw new Error("weaken effect rank must be a non-negative integer");
  }
  const resistanceSave = getWeakenResistance(
    request.use.power,
    request.use.rule.effectId,
  );
  const effectiveRank = getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    effectRank,
    request.targetIsInsubstantial,
  );
  const preflightSavingThrow: SavingThrowRequest = {
    attackerId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: request.use.rule.effectId,
    save: resistanceSave,
    modifiers: request.resistanceModifiers,
    difficulty: getWeakenDifficulty(
      effectiveRank,
      input.resistanceDifficultyBonus,
    ),
  };
  const automaticFailure = getCharacterSavingThrowAutomaticFailureDetails({
    ...preflightSavingThrow,
    character: targetCharacter,
    session: input.session,
    participantId: request.use.targetId,
  } satisfies CharacterSavingThrowRequest);

  if (automaticFailure === undefined) {
    return {
      kind: "resolved",
      resolution: resolvePowerWeakenAfterHit(input),
    };
  }

  const resistanceModifiers = createWeakenResistanceModifiers(
    input.session,
    request,
    resistanceSave,
  );
  return {
    kind: "automatic-failure",
    resistance: null,
    session: resistanceModifiers.state,
    events: resistanceModifiers.events,
    savingThrow: {
      ...preflightSavingThrow,
      modifiers: resistanceModifiers.modifiers,
    },
    ...automaticFailure,
    consequence: "not-applied",
  };
}

export function executePowerAttackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithWeakenRequest,
  rollD20?: D20Roller,
): PowerAttackWithWeakenResult {
  validatePowerAttackWithWeakenRequest(session, request);
  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }

  if (attack.execution.resolution.outcome === "miss") {
    const homing = createHomingWeakenRetry(request, attack);
    return {
      request,
      attack,
      resistance: null,
      weakenedTrait: null,
      lostPoints: 0,
      status: "miss",
      session,
      events: [],
      ...(homing === undefined ? {} : { homing }),
    };
  }

  const multiattackResistanceBonus = getMultiattackResistanceBonus(
    request.use.power,
    request.use.rule.effectId,
    attack.execution.resolution.check.degree,
  );
  const attackContext: PowerWeakenAttackContext = {
    ...attack,
    ...(request.effectRank === undefined
      ? {}
      : { effectRank: request.effectRank }),
  };
  const resolution = resolvePowerWeakenAfterHit({
    attack: attackContext,
    request,
    session,
    resistanceDifficultyBonus: multiattackResistanceBonus,
    rollD20,
  });
  const secondaryEffect = createSecondaryEffect(request, attack);
  const progressiveWeakenSchedule = createProgressiveWeakenScheduleAfterHit(
    request,
    attack,
    resolution,
  );

  return {
    request,
    attack,
    ...resolution,
    ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
    ...(secondaryEffect === undefined
      ? {}
      : {
          secondaryEffectSchedule: createSecondaryEffectSchedule(
            "weaken",
            secondaryEffect,
          ),
        }),
    ...(progressiveWeakenSchedule === undefined
      ? {}
      : { progressiveWeakenSchedule }),
  };
}

export function executePowerAttackWithWeakenOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithWeakenRequest,
  rollD20?: D20Roller,
): PowerAttackWithWeakenOutcomeResult {
  validatePowerAttackWithWeakenRequest(session, request);
  if (request.targetCharacter === undefined) {
    return {
      kind: "resolved",
      use: executePowerAttackWithWeaken(encounter, session, request, rollD20),
    };
  }

  const effect = getPowerEffectProfile(
    request.use.power,
    request.use.rule.effectId,
  );
  const resistanceSave = getWeakenResistance(
    request.use.power,
    request.use.rule.effectId,
  );
  const effectRank = request.effectRank ?? effect.rank;
  const effectiveRank = getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    effectRank,
    request.targetIsInsubstantial,
  );
  const preflightSavingThrow: SavingThrowRequest = {
    attackerId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: request.use.rule.effectId,
    save: resistanceSave,
    modifiers: request.resistanceModifiers,
    difficulty: getWeakenDifficulty(effectiveRank),
  };
  const automaticFailure = getCharacterSavingThrowAutomaticFailureDetails({
    ...preflightSavingThrow,
    character: request.targetCharacter,
    session,
    participantId: request.use.targetId,
  } satisfies CharacterSavingThrowRequest);

  if (automaticFailure === undefined) {
    return {
      kind: "resolved",
      use: executePowerAttackWithWeaken(encounter, session, request, rollD20),
    };
  }

  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.execution.resolution.outcome === "miss") {
    const homing = createHomingWeakenRetry(request, attack);
    return {
      kind: "resolved",
      use: {
        request,
        attack,
        resistance: null,
        weakenedTrait: null,
        lostPoints: 0,
        status: "miss",
        session,
        events: [],
        ...(homing === undefined ? {} : { homing }),
      },
    };
  }

  const resistanceModifiers = createWeakenResistanceModifiers(
    session,
    request,
    resistanceSave,
  );
  return {
    kind: "automatic-failure",
    request,
    attack,
    resistance: null,
    weakenedTrait: null,
    lostPoints: 0,
    session: resistanceModifiers.state,
    events: resistanceModifiers.events,
    savingThrow: {
      ...preflightSavingThrow,
      modifiers: resistanceModifiers.modifiers,
    },
    ...automaticFailure,
    consequence: "not-applied",
  };
}

export function executeHomingPowerAttackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingWeakenRequest,
  rollD20?: D20Roller,
): PowerAttackWithWeakenResult {
  validateHomingWeakenRequest(request);
  if (request.use.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== request.use.use.actorId) {
    throw new Error("homing weaken retry actor must be the active participant");
  }
  if (request.nextTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  const configuredAttempts = countModifierApplications(
    request.use.use.power.modifiers,
    request.use.use.rule.effectId,
    HOMING_MODIFIER_ID,
  );
  if (configuredAttempts === 0) {
    throw new Error("homing retry requires teleguiado modifier");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error("homing attempts remaining exceed configured applications");
  }

  const retryRequest: PowerAttackWithWeakenRequest = {
    ...request.use,
    use: {
      ...request.use.use,
      rule: { ...request.use.use.rule, actionType: "free" },
    },
  };
  const result = executePowerAttackWithWeaken(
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

export function executeProgressivePowerWeaken(
  session: SessionState,
  request: ProgressivePowerWeakenRequest,
  rollD20?: D20Roller,
): ProgressivePowerWeakenResult {
  validateProgressiveRequest(request);
  getWeakenEffectiveRank(
    request.power,
    request.effectId,
    request.effectRank ?? request.power.rank,
    request.targetIsInsubstantial,
  );
  const resistanceSave = getWeakenResistance(request.power, request.effectId);
  if (
    !Object.prototype.hasOwnProperty.call(
      session.participants,
      request.targetId,
    )
  ) {
    throw new Error("progressive weaken target must be a session participant");
  }
  if (!hasPowerModifier(request.power, request.effectId, "progressiva")) {
    throw new Error("progressive weaken requires progressiva modifier");
  }
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.effectId,
    request.targetId,
    "progressive weaken requires afeta-objetos for object target",
    "progressive weaken affects only objects",
  );

  const weakenedTraitId = getWeakenedTraitId(
    request.power.id,
    request.effectId,
    request.traitId,
  );
  const current = session.participants[request.targetId].weakenedTraits?.find(
    (weakenedTrait) => weakenedTrait.id === weakenedTraitId,
  );
  if (current === undefined || !current.progressive) {
    throw new Error("progressive weaken target has no active effect");
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    request.power.descriptors,
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.actorId,
      targetId: request.targetId,
      effectId: request.effectId,
      save: resistanceSave,
      modifiers: [...request.resistanceModifiers, ...temporary.modifiers],
      difficulty: getWeakenDifficulty(current.maximum),
    },
    rollD20,
  );

  if (resistance.outcome === "resisted") {
    const { progressive: _progressive, ...stoppedTrait } = current;
    const event: SessionEvent = {
      type: "apply-weakened-trait",
      weakenedTrait: stoppedTrait,
    };
    const applied = applySessionEvent(temporary.state, event);
    return {
      request,
      resistance,
      weakenedTrait: stoppedTrait,
      lostPoints: 0,
      status: "ended",
      session: applied.state,
      events: [...temporary.events, event],
    };
  }

  const loss = clampSessionWeakenLoss(
    temporary.state,
    request.targetId,
    request.traitId,
    getWeakenLoss(
      resistance.check.request.target.value,
      resistance.check.total,
      current.maximum,
      current.points,
    ),
  );
  if (loss === 0) {
    return {
      request,
      resistance,
      weakenedTrait: current,
      lostPoints: 0,
      status: "capped",
      session: temporary.state,
      events: temporary.events,
    };
  }

  const weakenedTrait: WeakenedTrait = {
    ...current,
    points: current.points + loss,
    progressive: true,
  };
  const event: SessionEvent = {
    type: "apply-weakened-trait",
    weakenedTrait,
  };
  const applied = applySessionEvent(temporary.state, event);
  return {
    request,
    resistance,
    weakenedTrait,
    lostPoints: loss,
    status: "progressed",
    session: applied.state,
    events: [...temporary.events, event],
  };
}
