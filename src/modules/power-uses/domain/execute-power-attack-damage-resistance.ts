import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applyDamageResistanceConsequences,
  DAMAGE_RESISTANCE_SOURCE,
  type DamageResistanceConsequenceResult,
  executeMoribundFortitudeCheck,
  type MoribundFortitudeCheckResult,
} from "../../combat-consequences";
import {
  resolveSavingThrow,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import { getPowerEffectProfile, type Power } from "../../powers";
import {
  collectTemporaryModifiers,
  type SessionState,
} from "../../session-state";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";

export interface PowerAttackWithDamageResistanceRequest {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  moribundFortitudeModifiers?: readonly CheckModifier[];
}

export interface PowerAttackWithDamageResistanceResult {
  request: PowerAttackWithDamageResistanceRequest;
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  consequence: DamageResistanceConsequenceResult | null;
  moribundFortitude: MoribundFortitudeCheckResult | null;
  session: SessionState;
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
  request: PowerAttackWithDamageResistanceRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack damage resistance request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "resistanceModifiers"],
    "power attack damage resistance request fields must be own properties",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("damage resistance modifiers must be a list");
  }
  if (
    request.moribundFortitudeModifiers !== undefined &&
    !Array.isArray(request.moribundFortitudeModifiers)
  ) {
    throw new Error("moribund fortitude modifiers must be a list");
  }
}

function validateMoribundFortitudeRoller(
  rollMoribundFortitude: D20Roller | undefined,
): void {
  if (
    rollMoribundFortitude !== undefined &&
    typeof rollMoribundFortitude !== "function"
  ) {
    throw new Error("moribund fortitude roller must be a function");
  }
}

function createsMoribundo(
  consequence: DamageResistanceConsequenceResult,
  targetId: string,
): boolean {
  return consequence.events.some(
    (event) =>
      event.type === "apply-condition" &&
      event.condition.participantId === targetId &&
      event.condition.conditionId === "moribundo" &&
      event.condition.source === DAMAGE_RESISTANCE_SOURCE,
  );
}

function getDifficulty(rank: number) {
  if (!Number.isInteger(rank) || rank < 0) {
    throw new Error("damage resistance rank must be a non-negative integer");
  }
  return {
    label: "CD de Resistência",
    value: rank + 15,
    kind: "cd" as const,
  };
}

function validateDamageEffect(power: Power, effectId: string): void {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("power effect is not damage");
  }
}

export function executePowerAttackWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithDamageResistanceRequest,
  rollD20?: D20Roller,
  rollMoribundFortitude?: D20Roller,
): PowerAttackWithDamageResistanceResult {
  validateRequest(request);
  validateMoribundFortitudeRoller(rollMoribundFortitude);
  validateDamageEffect(request.use.power, request.use.rule.effectId);

  const attack = executePowerAttack(encounter, request.use, rollD20);
  if (attack.execution.resolution.outcome === "miss") {
    return {
      request,
      attack,
      resistance: null,
      consequence: null,
      moribundFortitude: null,
      session,
    };
  }

  const resistance = resolveSavingThrow(
    {
      attackerId: request.use.actorId,
      targetId: request.use.targetId,
      effectId: request.use.rule.effectId,
      save: "resistencia",
      modifiers: [
        ...request.resistanceModifiers,
        ...collectTemporaryModifiers(
          session,
          request.use.targetId,
          "salvamento",
          DAMAGE_RESISTANCE_SOURCE,
        ),
      ],
      difficulty: getDifficulty(attack.effect.rank),
    },
    rollD20,
  );
  const consequence = applyDamageResistanceConsequences(
    session,
    resistance,
    encounter.activeParticipantId,
  );
  const moribundFortitudeModifiers = request.moribundFortitudeModifiers;
  const moribundFortitude =
    moribundFortitudeModifiers !== undefined &&
    createsMoribundo(consequence, request.use.targetId)
      ? executeMoribundFortitudeCheck(
          consequence.state,
          {
            participantId: request.use.targetId,
            modifiers: moribundFortitudeModifiers,
          },
          rollMoribundFortitude,
        )
      : null;

  return {
    request,
    attack,
    resistance,
    consequence,
    moribundFortitude,
    session: moribundFortitude?.session ?? consequence.state,
  };
}
