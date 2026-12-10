import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  resolveSavingThrow,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { Power } from "../../powers";
import {
  applySessionEvent,
  clampSessionWeakenLoss,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
} from "../../session-state";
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
  WEAKEN_EFFECT_ID,
} from "./weaken-resolution";

export interface ProgressiveSimultaneousPowerWeakenRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  traitIds: readonly string[];
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
}

export type ProgressiveSimultaneousPowerWeakenStatus =
  | "ended"
  | "progressed"
  | "capped";

export interface ProgressiveSimultaneousPowerWeakenResult {
  request: ProgressiveSimultaneousPowerWeakenRequest;
  resistance: SavingThrowResolution;
  weakenedTraits: readonly WeakenedTrait[];
  lostPoints: number;
  status: ProgressiveSimultaneousPowerWeakenStatus;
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
  request: ProgressiveSimultaneousPowerWeakenRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "progressive simultaneous weaken request must be an object",
    );
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "effectId",
      "traitIds",
      "resistanceModifiers",
    ],
    "progressive simultaneous weaken request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "progressive simultaneous weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "progressive simultaneous weaken target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "progressive simultaneous weaken effect id must not be empty",
  );
  if (!Array.isArray(request.traitIds) || request.traitIds.length === 0) {
    throw new Error(
      "progressive simultaneous weaken trait ids must be a non-empty list",
    );
  }
  const traitIds = new Set<string>();
  for (const traitId of request.traitIds) {
    assertNonEmpty(
      traitId,
      "progressive simultaneous weaken trait id must not be empty",
    );
    if (traitIds.has(traitId)) {
      throw new Error(
        "progressive simultaneous weaken trait ids must be unique",
      );
    }
    traitIds.add(traitId);
  }
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error(
      "progressive simultaneous weaken resistance modifiers must be a list",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "progressive simultaneous weaken request fields must be own properties",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
}

function getCurrentTraits(
  session: SessionState,
  request: ProgressiveSimultaneousPowerWeakenRequest,
): WeakenedTrait[] {
  const participant = session.participants[request.targetId];
  if (participant === undefined) return [];

  return request.traitIds.map((traitId) => {
    const weakenedTraitId = getWeakenedTraitId(
      request.power.id,
      request.effectId,
      traitId,
    );
    const current = participant.weakenedTraits?.find(
      (weakenedTrait) => weakenedTrait.id === weakenedTraitId,
    );
    if (current === undefined || !current.progressive) {
      throw new Error(
        "progressive simultaneous weaken target has no active effect",
      );
    }
    return current;
  });
}

export function executeProgressiveSimultaneousPowerWeaken(
  session: SessionState,
  request: ProgressiveSimultaneousPowerWeakenRequest,
  rollD20?: D20Roller,
): ProgressiveSimultaneousPowerWeakenResult {
  validateRequest(request);
  if (request.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }
  if (!hasPowerModifier(request.power, request.effectId, "amplo")) {
    throw new Error("progressive simultaneous weaken requires amplo modifier");
  }
  if (!hasPowerModifier(request.power, request.effectId, "simultaneo")) {
    throw new Error(
      "progressive simultaneous weaken requires simultaneo modifier",
    );
  }
  if (!hasPowerModifier(request.power, request.effectId, "progressiva")) {
    throw new Error(
      "progressive simultaneous weaken requires progressiva modifier",
    );
  }
  getWeakenEffectiveRank(
    request.power,
    request.effectId,
    request.power.rank,
    request.targetIsInsubstantial,
  );
  const resistanceSave = getWeakenResistance(request.power, request.effectId);
  if (
    !Object.prototype.hasOwnProperty.call(
      session.participants,
      request.targetId,
    )
  ) {
    throw new Error(
      "progressive simultaneous weaken target must be a session participant",
    );
  }
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.effectId,
    request.targetId,
    "progressive weaken requires afeta-objetos for object target",
    "progressive weaken affects only objects",
  );

  const currentTraits = getCurrentTraits(session, request);
  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    getEffectDescriptors(request.power, request.effectId),
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.actorId,
      targetId: request.targetId,
      effectId: request.effectId,
      save: resistanceSave,
      modifiers: [...request.resistanceModifiers, ...temporary.modifiers],
      difficulty: getWeakenDifficulty(currentTraits[0].maximum),
    },
    rollD20,
  );

  if (resistance.outcome === "resisted") {
    let nextSession = temporary.state;
    const events: SessionEvent[] = [...temporary.events];
    const weakenedTraits: WeakenedTrait[] = [];
    for (const current of currentTraits) {
      const { progressive: _progressive, ...stoppedTrait } = current;
      const event: SessionEvent = {
        type: "apply-weakened-trait",
        weakenedTrait: stoppedTrait,
      };
      nextSession = applySessionEvent(nextSession, event).state;
      events.push(event);
      weakenedTraits.push(stoppedTrait);
    }
    return {
      request,
      resistance,
      weakenedTraits,
      lostPoints: 0,
      status: "ended",
      session: nextSession,
      events,
    };
  }

  let nextSession = temporary.state;
  const events: SessionEvent[] = [...temporary.events];
  const weakenedTraits: WeakenedTrait[] = [];
  let lostPoints = 0;
  for (const current of currentTraits) {
    const loss = clampSessionWeakenLoss(
      nextSession,
      request.targetId,
      current.traitId,
      getWeakenLoss(
        resistance.check.request.target.value,
        resistance.check.total,
        current.maximum,
        current.points,
      ),
    );
    if (loss === 0) continue;

    const weakenedTrait: WeakenedTrait = {
      ...current,
      points: current.points + loss,
      progressive: true,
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

  return {
    request,
    resistance,
    weakenedTraits,
    lostPoints,
    status: lostPoints === 0 ? "capped" : "progressed",
    session: nextSession,
    events,
  };
}
