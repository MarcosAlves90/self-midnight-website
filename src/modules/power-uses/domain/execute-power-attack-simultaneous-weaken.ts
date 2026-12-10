import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  resolveSavingThrow,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  applySessionEvent,
  clampSessionWeakenLoss,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
  type WeakenedTraitRecoveryPolicy,
} from "../../session-state";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import type { ProgressiveSimultaneousPowerWeakenRequest } from "./execute-progressive-simultaneous-weaken";
import {
  createProgressiveSimultaneousWeakenSchedule,
  type ProgressiveSimultaneousWeakenSchedule,
} from "./progressive-simultaneous-weaken-schedule";
import { getNextProgressiveWeakenDueTurnKey } from "./progressive-weaken-schedule";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";
import {
  getWeakenDifficulty,
  getWeakenEffectiveRank,
  getWeakenedTraitId,
  getWeakenLoss,
  getWeakenResistance,
  validateWeakenedTraitRecoveryPolicyField,
  INCURABLE_MODIFIER_ID,
  WEAKEN_EFFECT_ID,
} from "./weaken-resolution";

export interface SimultaneousPowerAttackWithWeakenRequest {
  use: PowerAttackUseRequest;
  traitIds: readonly string[];
  availableTraitIds?: readonly string[];
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
  recoveryPolicy?: WeakenedTraitRecoveryPolicy;
}

export type SimultaneousPowerAttackWithWeakenStatus =
  | "miss"
  | "resisted"
  | "weakened"
  | "capped";

export interface SimultaneousPowerAttackWithWeakenResult {
  request: SimultaneousPowerAttackWithWeakenRequest;
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  weakenedTraits: readonly WeakenedTrait[];
  lostPoints: number;
  status: SimultaneousPowerAttackWithWeakenStatus;
  progressiveSimultaneousWeakenSchedule?: ProgressiveSimultaneousWeakenSchedule;
  session: SessionState;
  events: readonly SessionEvent[];
}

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

function validateRequest(
  request: SimultaneousPowerAttackWithWeakenRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("simultaneous weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "traitIds", "resistanceModifiers"],
    "simultaneous weaken request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "availableTraitIds") &&
    "availableTraitIds" in request
  ) {
    throw new Error(
      "simultaneous weaken request fields must be own properties",
    );
  }
  if (!Array.isArray(request.traitIds) || request.traitIds.length === 0) {
    throw new Error("simultaneous weaken trait ids must be a non-empty list");
  }
  const traitIds = new Set<string>();
  for (const traitId of request.traitIds) {
    assertNonEmpty(traitId, "simultaneous weaken trait id must not be empty");
    if (traitIds.has(traitId)) {
      throw new Error("simultaneous weaken trait ids must be unique");
    }
    traitIds.add(traitId);
  }
  if (request.availableTraitIds !== undefined) {
    if (
      !Array.isArray(request.availableTraitIds) ||
      request.availableTraitIds.length === 0
    ) {
      throw new Error(
        "simultaneous weaken available trait ids must be a non-empty list",
      );
    }
    const availableTraitIds = new Set<string>();
    for (const traitId of request.availableTraitIds) {
      assertNonEmpty(
        traitId,
        "simultaneous weaken available trait id must not be empty",
      );
      if (availableTraitIds.has(traitId)) {
        throw new Error(
          "simultaneous weaken available trait ids must be unique",
        );
      }
      availableTraitIds.add(traitId);
    }
  }
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("simultaneous weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "simultaneous weaken request fields must be own properties",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
  validateWeakenedTraitRecoveryPolicyField(request);
}

function validateTraitSelection(
  request: SimultaneousPowerAttackWithWeakenRequest,
  hasPrecise: boolean,
): void {
  if (hasPrecise && request.availableTraitIds === undefined) {
    throw new Error("precise weaken requires available trait ids");
  }
  if (request.availableTraitIds === undefined) return;

  const availableTraitIds = new Set(request.availableTraitIds);
  if (hasPrecise) {
    if (request.traitIds.some((traitId) => !availableTraitIds.has(traitId))) {
      throw new Error("precise weaken trait ids must be available");
    }
    return;
  }

  if (
    request.traitIds.length !== request.availableTraitIds.length ||
    request.traitIds.some((traitId) => !availableTraitIds.has(traitId))
  ) {
    throw new Error("precise weaken requires complete trait set");
  }
}

function getExistingWeakenedTrait(
  session: SessionState,
  targetId: string,
  weakenedTraitId: string,
): WeakenedTrait | undefined {
  return session.participants[targetId]?.weakenedTraits?.find(
    (weakenedTrait) => weakenedTrait.id === weakenedTraitId,
  );
}

function createProgressiveSimultaneousWeakenScheduleAfterHit(
  request: SimultaneousPowerAttackWithWeakenRequest,
  attack: PowerAttackUseResult,
  status: SimultaneousPowerAttackWithWeakenStatus,
  weakenedTraits: readonly WeakenedTrait[],
): ProgressiveSimultaneousWeakenSchedule | undefined {
  if (
    status !== "weakened" ||
    weakenedTraits.every((trait) => trait.progressive !== true) ||
    !hasPowerModifier(request.use.power, WEAKEN_EFFECT_ID, "progressiva")
  ) {
    return undefined;
  }

  const progressiveRequest: ProgressiveSimultaneousPowerWeakenRequest = {
    power: request.use.power,
    actorId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: WEAKEN_EFFECT_ID,
    traitIds: request.traitIds,
    resistanceModifiers: request.resistanceModifiers,
    ...(request.targetIsInsubstantial === undefined
      ? {}
      : { targetIsInsubstantial: request.targetIsInsubstantial }),
  };
  const initialTurnKey = `${attack.execution.encounter.round}:${request.use.actorId}`;
  const dueTurnKey = getNextProgressiveWeakenDueTurnKey(
    attack.execution.encounter,
    request.use.targetId,
  );
  return createProgressiveSimultaneousWeakenSchedule(
    progressiveRequest,
    initialTurnKey,
    dueTurnKey,
  );
}

export function executePowerAttackWithSimultaneousWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: SimultaneousPowerAttackWithWeakenRequest,
  rollD20?: D20Roller,
): SimultaneousPowerAttackWithWeakenResult {
  validateRequest(request);
  if (request.use.rule.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }
  const resistanceSave = getWeakenResistance(
    request.use.power,
    WEAKEN_EFFECT_ID,
  );
  getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    request.use.power.rank,
    request.targetIsInsubstantial,
  );
  if (!hasPowerModifier(request.use.power, WEAKEN_EFFECT_ID, "amplo")) {
    throw new Error("simultaneous weaken requires amplo modifier");
  }
  if (!hasPowerModifier(request.use.power, WEAKEN_EFFECT_ID, "simultaneo")) {
    throw new Error("simultaneous weaken requires simultaneo modifier");
  }
  validateTraitSelection(
    request,
    hasPowerModifier(
      request.use.power,
      WEAKEN_EFFECT_ID,
      "preciso-enfraquecer",
    ),
  );
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.use.power,
    WEAKEN_EFFECT_ID,
    request.use.targetId,
    "power weaken requires afeta-objetos for object target",
    "power weaken affects only objects",
  );

  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.execution.resolution.outcome === "miss") {
    return {
      request,
      attack,
      resistance: null,
      weakenedTraits: [],
      lostPoints: 0,
      status: "miss",
      session,
      events: [],
    };
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.use.targetId,
    "salvamento",
    getEffectDescriptors(request.use.power, request.use.rule.effectId),
  );
  const effectiveRank = getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    attack.effect.rank,
    request.targetIsInsubstantial,
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.use.actorId,
      targetId: request.use.targetId,
      effectId: WEAKEN_EFFECT_ID,
      save: resistanceSave,
      modifiers: [...request.resistanceModifiers, ...temporary.modifiers],
      difficulty: getWeakenDifficulty(effectiveRank),
    },
    rollD20,
  );

  if (resistance.outcome === "resisted") {
    return {
      request,
      attack,
      resistance,
      weakenedTraits: [],
      lostPoints: 0,
      status: "resisted",
      session: temporary.state,
      events: temporary.events,
    };
  }

  let nextSession = temporary.state;
  const events: SessionEvent[] = [...temporary.events];
  const weakenedTraits: WeakenedTrait[] = [];
  let lostPoints = 0;

  for (const traitId of request.traitIds) {
    const weakenedTraitId = getWeakenedTraitId(
      attack.powerId,
      attack.effectId,
      traitId,
    );
    const current = getExistingWeakenedTrait(
      nextSession,
      request.use.targetId,
      weakenedTraitId,
    );
    const loss = clampSessionWeakenLoss(
      nextSession,
      request.use.targetId,
      traitId,
      getWeakenLoss(
        resistance.check.request.target.value,
        resistance.check.total,
        effectiveRank,
        current?.points ?? 0,
      ),
    );
    if (loss === 0) continue;

    const weakenedTrait: WeakenedTrait = {
      id: weakenedTraitId,
      participantId: request.use.targetId,
      traitId,
      points: (current?.points ?? 0) + loss,
      maximum: effectiveRank,
      source:
        current?.source ?? `power:${attack.powerId}:effect:${attack.effectId}`,
      descriptors: current?.descriptors ?? [
        ...getEffectDescriptors(attack.request.power, attack.request.rule.effectId),
      ],
      ...(current?.incurable ||
      hasPowerModifier(
        attack.request.power,
        attack.effectId,
        INCURABLE_MODIFIER_ID,
      )
        ? { incurable: true }
        : {}),
      ...(current?.progressive ||
      hasPowerModifier(attack.request.power, attack.effectId, "progressiva")
        ? { progressive: true }
        : {}),
      ...(request.recoveryPolicy === undefined &&
      current?.recoveryPolicy === undefined
        ? {}
        : {
            recoveryPolicy: request.recoveryPolicy ?? current?.recoveryPolicy,
          }),
    };
    const event: SessionEvent = {
      type: "apply-weakened-trait",
      weakenedTrait,
    };
    nextSession = applySessionEvent(nextSession, event).state;
    events.push(event);
    weakenedTraits.push(weakenedTrait);
    lostPoints += loss;
  }

  const status = lostPoints === 0 ? "capped" : "weakened";
  const progressiveSimultaneousWeakenSchedule =
    createProgressiveSimultaneousWeakenScheduleAfterHit(
      request,
      attack,
      status,
      weakenedTraits,
    );

  return {
    request,
    attack,
    resistance,
    weakenedTraits,
    lostPoints,
    status,
    ...(progressiveSimultaneousWeakenSchedule === undefined
      ? {}
      : { progressiveSimultaneousWeakenSchedule }),
    session: nextSession,
    events,
  };
}
