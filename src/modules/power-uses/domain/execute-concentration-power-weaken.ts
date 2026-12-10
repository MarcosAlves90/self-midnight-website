import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { countAttackConcentrationApplications } from "./attack-concentration-profile";
import { resolveWeakenTraitBudget, type WeakenDefenseSheet } from "./weaken-trait-budget";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import type { SavingThrowExecutionResult } from "../../combat-actions";
import { consumeEncounterAction } from "../../combat-actions/domain/consume-encounter-action";
import { resolveSavingThrow } from "../../combat-resolution";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import { getPowerEffectProfile, type Power } from "../../powers";
import {
  applySessionEvent,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
  type WeakenedTraitRecoveryPolicy,
} from "../../session-state";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";
import {
  getWeakenDifficulty,
  getWeakenEffectiveRank,
  getWeakenLoss,
  getWeakenResistance,
  INCURABLE_MODIFIER_ID,
  WEAKEN_EFFECT_ID,
} from "./weaken-resolution";
import type {
  PowerAttackWithWeakenRequest,
  PowerWeakenResolution,
} from "./execute-power-attack-weaken";

export interface ConcentrationPowerWeakenRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
  /** Present only in a continuation built by the resolver of an initial hit. */
  confirmedHitRank?: number;
  recoveryPolicy?: WeakenedTraitRecoveryPolicy;
}

export type ConcentrationPowerWeakenStatus = "resisted" | "maintained" | "capped";

export interface ConcentrationPowerWeakenResult {
  request: ConcentrationPowerWeakenRequest;
  resistance: SavingThrowExecutionResult["resolution"];
  weakenedTrait: WeakenedTrait | null;
  lostPoints: number;
  status: ConcentrationPowerWeakenStatus;
  encounter: EncounterState;
  session: SessionState;
  action: EncounterEvent;
  events: readonly SessionEvent[];
}

export function createConcentrationPowerWeakenRequest(
  request: PowerAttackWithWeakenRequest,
  resolution: Pick<
    PowerWeakenResolution,
    "status" | "lostPoints" | "weakenedTrait"
  >,
  options: { confirmedInitialHit?: boolean } = {},
): ConcentrationPowerWeakenRequest | undefined {
  if (
    resolution.status === "miss" ||
    (!options.confirmedInitialHit &&
      (resolution.status !== "weakened" || resolution.lostPoints <= 0 ||
        resolution.weakenedTrait?.concentration !== true)) ||
    countAttackConcentrationApplications(request.use.power, request.use.rule.effectId) !== 1
  ) {
    return undefined;
  }

  return {
    power: request.use.power,
    actorId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: request.use.rule.effectId,
    traitId: request.traitId,
    ...(options.confirmedInitialHit ? {
      confirmedHitRank: resolution.weakenedTrait?.maximum ?? getWeakenEffectiveRank(
        request.use.power,
        request.use.rule.effectId,
        request.effectRank ?? getPowerEffectProfile(request.use.power, request.use.rule.effectId).rank,
        request.targetIsInsubstantial,
      ),
    } : {}),
    ...(request.recoveryPolicy === undefined ? {} : { recoveryPolicy: request.recoveryPolicy }),
    resistanceModifiers: [...request.resistanceModifiers],
    ...(request.targetIsInsubstantial === undefined
      ? {}
      : { targetIsInsubstantial: request.targetIsInsubstantial }),
  };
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

function validateRequest(request: ConcentrationPowerWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("concentration weaken request must be an object");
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
    "concentration weaken request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "concentration weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "concentration weaken target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "concentration weaken effect id must not be empty",
  );
  assertNonEmpty(
    request.traitId,
    "concentration weaken trait id must not be empty",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("concentration weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "concentration weaken request fields must be own properties",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
}

type WeakenMaintenanceTarget = Readonly<{
  request: ConcentrationPowerWeakenRequest;
  character?: WeakenDefenseSheet;
}>;

function prepareWeakenMaintenanceTarget(
  session: SessionState, { request, character: targetCharacter }: WeakenMaintenanceTarget,
) {
  validateRequest(request);
  if (request.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }
  if (
    countAttackConcentrationApplications(request.power, request.effectId) !== 1
  ) {
    throw new Error("concentration weaken requires concentration modifier");
  }
  if (
    !Object.prototype.hasOwnProperty.call(
      session.participants,
      request.targetId,
    )
  ) {
    throw new Error(
      "concentration weaken target must be a session participant",
    );
  }
  getWeakenEffectiveRank(
    request.power,
    request.effectId,
    request.power.rank,
    request.targetIsInsubstantial,
  );
  const resistanceSave = getWeakenResistance(request.power, request.effectId);
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.effectId,
    request.targetId,
    "power weaken requires afeta-objetos for object target",
    "power weaken affects only objects",
  );

  const budget = resolveWeakenTraitBudget({
    session,
    targetId: request.targetId,
    requestedTraitId: request.traitId,
    targetCharacter,
    powerId: request.power.id,
    effectId: request.effectId,
  });
  const { current } = budget;
  const effectiveRank = request.confirmedHitRank ?? current?.maximum;
  if (request.confirmedHitRank === undefined && !current?.concentration) {
    throw new Error("concentration weaken target has no active effect");
  }
  if (effectiveRank === undefined || !Number.isSafeInteger(effectiveRank) || effectiveRank < 1)
    throw new Error("concentration weaken requires a valid initial hit rank");

  return { request, budget, effectiveRank, resistanceSave };
}

function resolvePaidWeakenMaintenance(
  session: SessionState,
  { request, budget, effectiveRank, resistanceSave }: ReturnType<typeof prepareWeakenMaintenanceTarget>,
  paid: ReturnType<typeof consumeEncounterAction>,
  rollD20?: D20Roller,
): ConcentrationPowerWeakenResult {
  const { current, traitId, weakenedTraitId, source } = budget;
  const temporary = consumeTemporaryModifiersForCheck(
    session, request.targetId, "salvamento", getEffectDescriptors(request.power, request.effectId),
  );
  const resistance = resolveSavingThrow({
    attackerId: request.actorId,
    targetId: request.targetId,
    effectId: request.effectId,
    save: resistanceSave,
    modifiers: [...request.resistanceModifiers, ...temporary.modifiers],
    difficulty: getWeakenDifficulty(effectiveRank),
  }, rollD20);

  if (resistance.outcome === "resisted") {
    return {
      request,
      resistance,
      weakenedTrait: current ?? null,
      lostPoints: 0,
      status: "resisted",
      encounter: paid.encounter,
      session: temporary.state,
      action: paid.action,
      events: temporary.events,
    };
  }

  const loss = budget.clampLoss(
    getWeakenLoss(
      resistance.check.request.target.value,
      resistance.check.total,
      effectiveRank,
      budget.alreadyLost,
    ),
  );
  if (loss === 0) {
    return {
      request,
      resistance,
      weakenedTrait: current ?? null,
      lostPoints: 0,
      status: "capped",
      encounter: paid.encounter,
      session: temporary.state,
      action: paid.action,
      events: temporary.events,
    };
  }

  const weakenedTrait: WeakenedTrait = {
    ...(current ?? {
      id: weakenedTraitId,
      participantId: request.targetId,
      source,
      descriptors: [...getEffectDescriptors(request.power, request.effectId)],
      ...(hasPowerModifier(request.power, request.effectId, INCURABLE_MODIFIER_ID) ? { incurable: true } : {}),
      ...(request.recoveryPolicy === undefined ? {} : { recoveryPolicy: request.recoveryPolicy }),
    }),
    traitId,
    maximum: Math.max(effectiveRank, current?.maximum ?? 0),
    points: (current?.points ?? 0) + loss,
    concentration: true,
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
    status: "maintained",
    encounter: paid.encounter,
    session: applied.state,
    action: paid.action,
    events: [...temporary.events, event],
  };
}


/** Applies the one standard action to the source, not separately to each hit target (Deluxe p. 187).
 * The encounter manager supplies only records belonging to this activation. */
export function executeConcentrationPowerWeakenGroup(
  encounter: EncounterState,
  session: SessionState,
  targets: readonly WeakenMaintenanceTarget[],
  rollD20?: D20Roller,
): readonly ConcentrationPowerWeakenResult[] {
  const first = targets[0]?.request;
  if (!first || new Set(targets.map(({ request }) => request.targetId)).size !== targets.length ||
    targets.some(({ request }) => request.actorId !== first.actorId ||
      request.power.id !== first.power.id || request.effectId !== first.effectId)) {
    throw new Error("weaken concentration targets must belong to one active use");
  }
  const plans = targets.map((target) => prepareWeakenMaintenanceTarget(session, target));
  const paid = consumeEncounterAction(encounter, first.actorId, "standard", session);
  let current = session;
  return plans.map((plan) => {
    const result = resolvePaidWeakenMaintenance(current, plan, paid, rollD20);
    current = result.session;
    return result;
  });
}

export function executeConcentrationPowerWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: ConcentrationPowerWeakenRequest,
  rollD20?: D20Roller,
  targetCharacter?: WeakenDefenseSheet,
): ConcentrationPowerWeakenResult {
  return executeConcentrationPowerWeakenGroup(encounter, session,
    [{ request, character: targetCharacter }], rollD20)[0]!;
}
