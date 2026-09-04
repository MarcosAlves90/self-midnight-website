import type { D20Roller } from "../../check-resolution";
import type { SavingThrowResolution } from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import { countModifierApplications } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  getDamageResistanceRank,
  getTargetImpervious,
  hasPowerModifier,
  resolvePowerDamageResistance,
  validateDamageEffect,
  type DamageResistanceResolution,
  type SecondaryDamageResistanceRequest,
} from "./execute-power-attack-damage-resistance";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";
const PENETRATING_MODIFIER_ID = "penetrante";

export interface SecondaryPowerAttackWithDamageResistanceResult extends Omit<
  DamageResistanceResolution,
  "resistance" | "consequence"
> {
  request: SecondaryDamageResistanceRequest;
  resistance: SavingThrowResolution | null;
  consequence: DamageResistanceResolution["consequence"] | null;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: SecondaryDamageResistanceRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("secondary damage resistance request must be an object");
  }
  const candidate = request as unknown as Record<string, unknown>;
  for (const field of ["use", "resistanceModifiers", "initialTurnKey"]) {
    if (!Object.prototype.hasOwnProperty.call(candidate, field)) {
      throw new Error(
        "secondary damage resistance request fields must be own properties",
      );
    }
  }
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("secondary damage resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "damageRank") &&
    "damageRank" in request
  ) {
    throw new Error(
      "secondary damage resistance request fields must be own properties",
    );
  }
  if (
    request.damageRank !== undefined &&
    (!Number.isInteger(request.damageRank) || request.damageRank < 0)
  ) {
    throw new Error(
      "secondary damage resistance rank must be a non-negative integer",
    );
  }
  assertNonEmpty(
    request.initialTurnKey,
    "secondary damage resistance initial turn key must not be empty",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("secondary damage resistance use must be an object");
  }
  assertNonEmpty(
    request.use.actorId,
    "secondary damage resistance actor id must not be empty",
  );
  assertNonEmpty(
    request.use.targetId,
    "secondary damage resistance target id must not be empty",
  );
  if (typeof request.use.power !== "object" || request.use.power === null) {
    throw new Error("secondary damage resistance power must be an object");
  }
  assertNonEmpty(
    request.use.rule.effectId,
    "secondary damage resistance effect id must not be empty",
  );
}

function unchangedResult(
  encounter: EncounterState,
  session: SessionState,
  request: SecondaryDamageResistanceRequest,
): SecondaryPowerAttackWithDamageResistanceResult {
  return {
    request,
    resistance: null,
    consequence: null,
    moribundFortitude: null,
    encounter,
    session,
    events: [],
  };
}

export function executeSecondaryPowerAttackWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: SecondaryDamageResistanceRequest,
  rollD20?: D20Roller,
  rollMoribundFortitude?: D20Roller,
): SecondaryPowerAttackWithDamageResistanceResult {
  validateRequest(request);
  const effectId = request.use.rule.effectId;
  const damageProfile = validateDamageEffect(request.use.power, effectId);
  if (
    !hasPowerModifier(request.use.power, effectId, SECONDARY_EFFECT_MODIFIER_ID)
  ) {
    throw new Error("secondary damage resistance requires efeito-secundario");
  }

  const penetratingRank = countModifierApplications(
    request.use.power.modifiers,
    effectId,
    PENETRATING_MODIFIER_ID,
  );
  const resistanceRank = getDamageResistanceRank(
    request.damageRank ?? damageProfile.rank,
    getTargetImpervious(request.targetCharacter, session, request.use.targetId),
    penetratingRank,
  );
  if (resistanceRank === null) {
    return unchangedResult(encounter, session, request);
  }

  return {
    request,
    ...resolvePowerDamageResistance({
      encounter,
      session,
      request,
      rank: resistanceRank,
      criticalHit: false,
      activeParticipantId: encounter.activeParticipantId,
      rollD20,
      rollMoribundFortitude,
    }),
  };
}
