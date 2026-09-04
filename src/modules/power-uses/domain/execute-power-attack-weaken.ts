import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  resolveSavingThrow,
  type SavingThrowKind,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  applySessionEvent,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
} from "../../session-state";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";

const WEAKEN_EFFECT_ID = "enfraquecer";
const INCURABLE_MODIFIER_ID = "incuravel";
const DEFAULT_RESISTANCE: SavingThrowKind = "fortitude";

export interface PowerAttackWithWeakenRequest {
  use: PowerAttackUseRequest;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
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

function validateRequest(request: PowerAttackWithWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "traitId", "resistanceModifiers"],
    "power attack weaken request fields must be own properties",
  );
  assertNonEmpty(request.traitId, "weakened trait id must not be empty");
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("weaken resistance modifiers must be a list");
  }
}

function getResistance(power: PowerAttackUseResult): SavingThrowKind {
  const options = power.request.power.effectOptions?.[power.effectId];
  const configured = options?.enfraquecerResistencia;
  if (configured === undefined) return DEFAULT_RESISTANCE;
  if (configured !== "fortitude" && configured !== "vontade") {
    throw new Error("weaken resistance must be fortitude or vontade");
  }
  return configured;
}

function getDifficulty(rank: number) {
  if (!Number.isInteger(rank) || rank <= 0) {
    throw new Error("weaken rank must be a positive integer");
  }
  return {
    label: "CD de Enfraquecer",
    value: rank + 10,
    kind: "cd" as const,
  };
}

function getWeakenedTraitId(
  power: PowerAttackUseResult,
  traitId: string,
): string {
  return `power:${power.powerId}:effect:${power.effectId}:trait:${traitId}`;
}

function hasPowerModifier(
  power: PowerAttackUseResult["request"]["power"],
  effectId: string,
  modifierId: string,
): boolean {
  return power.modifiers.some((modifier) => {
    if (modifier.modifierId !== modifierId) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
}

export function executePowerAttackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithWeakenRequest,
  rollD20?: D20Roller,
): PowerAttackWithWeakenResult {
  validateRequest(request);
  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }

  if (attack.execution.resolution.outcome === "miss") {
    return {
      request,
      attack,
      resistance: null,
      weakenedTrait: null,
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
    request.use.power.descriptors,
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.use.actorId,
      targetId: request.use.targetId,
      effectId: request.use.rule.effectId,
      save: getResistance(attack),
      modifiers: [...request.resistanceModifiers, ...temporary.modifiers],
      difficulty: getDifficulty(attack.effect.rank),
    },
    rollD20,
  );

  if (resistance.outcome === "resisted") {
    return {
      request,
      attack,
      resistance,
      weakenedTrait: null,
      lostPoints: 0,
      status: "resisted",
      session: temporary.state,
      events: temporary.events,
    };
  }

  const weakenedTraitId = getWeakenedTraitId(attack, request.traitId);
  const current = temporary.state.participants[
    request.use.targetId
  ]?.weakenedTraits?.find(
    (weakenedTrait) => weakenedTrait.id === weakenedTraitId,
  );
  const maximum = attack.effect.rank;
  const alreadyLost = current?.points ?? 0;
  const loss = Math.min(
    Math.max(0, resistance.check.request.target.value - resistance.check.total),
    Math.max(0, maximum - alreadyLost),
  );

  if (loss === 0) {
    return {
      request,
      attack,
      resistance,
      weakenedTrait: current ?? null,
      lostPoints: 0,
      status: "capped",
      session: temporary.state,
      events: temporary.events,
    };
  }

  const weakenedTrait: WeakenedTrait = {
    id: weakenedTraitId,
    participantId: request.use.targetId,
    traitId: request.traitId,
    points: alreadyLost + loss,
    maximum,
    source: `power:${attack.powerId}:effect:${attack.effectId}`,
    descriptors: [...attack.request.power.descriptors],
    ...(hasPowerModifier(
      attack.request.power,
      attack.effectId,
      INCURABLE_MODIFIER_ID,
    )
      ? { incurable: true }
      : {}),
  };
  const event: SessionEvent = {
    type: "apply-weakened-trait",
    weakenedTrait,
  };
  const applied = applySessionEvent(temporary.state, event);

  return {
    request,
    attack,
    resistance,
    weakenedTrait,
    lostPoints: loss,
    status: "weakened",
    session: applied.state,
    events: [...temporary.events, event],
  };
}
