import type { CheckModifier, D20Roller } from "../../check-resolution";
import type {
  DamageResistanceConsequenceResult,
  MoribundFortitudeCheckResult,
} from "../../combat-consequences";
import type { SavingThrowResolution } from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import { countModifierApplications, type Power } from "../../powers";
import type { SessionEvent, SessionState } from "../../session-state";
import {
  getDamageResistanceRank,
  getTargetImpervious,
  hasPowerModifier,
  resolvePowerDamageResistance,
  validateDamageEffect,
  type SecondaryDamageResistanceRequest,
  type PowerAttackWithDamageResistanceRequest,
} from "./execute-power-attack-damage-resistance";
import {
  executePowerSplitAttack,
  type PowerSplitAttackRequest,
  type PowerSplitAttackResult,
  type PowerSplitAttackUseResult,
  type PowerSplitTarget,
} from "./execute-power-attack-split";
import {
  createPowerHomingMultiTargetDamageResistanceRequest,
  type PowerHomingMultiTargetDamageResistanceRequest,
  type PowerHomingMultiTargetDamageResistanceUse,
} from "./execute-power-attack-homing-multi-target-damage";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface PowerSplitDamageTarget extends PowerSplitTarget {
  resistanceModifiers: readonly CheckModifier[];
  targetCharacter?: PowerAttackWithDamageResistanceRequest["targetCharacter"];
}

export interface PowerSplitDamageRequest extends Omit<
  PowerSplitAttackRequest,
  "targets"
> {
  targets: readonly PowerSplitDamageTarget[];
  criticalEffect?: "increased-effect";
}

export interface PowerSplitDamageTargetResult {
  targetId: string;
  rank: number;
  attack: PowerSplitAttackResult;
  resistance: SavingThrowResolution | null;
  consequence: DamageResistanceConsequenceResult | null;
  moribundFortitude: MoribundFortitudeCheckResult | null;
  secondaryEffect?: SecondaryDamageResistanceRequest;
  events: readonly SessionEvent[];
}

export interface PowerSplitDamageResult {
  request: PowerSplitDamageRequest;
  attacks: readonly PowerSplitDamageTargetResult[];
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
  secondaryEffects: readonly SecondaryDamageResistanceRequest[];
  secondaryEffectSchedules: readonly (SecondaryEffectSchedule & {
    kind: "damage";
  })[];
  homing?: PowerHomingMultiTargetDamageResistanceRequest;
  action: PowerSplitAttackUseResult["action"];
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

function validateModifiers(modifiers: readonly CheckModifier[]): void {
  if (!Array.isArray(modifiers)) {
    throw new Error("split damage resistance modifiers must be a list");
  }
  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error("split damage resistance modifier must be an object");
    }
    assertOwnProperties(
      modifier,
      ["label", "value"],
      "split damage resistance modifier fields must be own properties",
    );
    assertNonEmpty(
      modifier.label,
      "split damage resistance modifier label must be a non-empty string",
    );
    if (!Number.isFinite(modifier.value)) {
      throw new Error("split damage resistance modifier value must be finite");
    }
  }
}

function validateTarget(target: PowerSplitDamageTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("split damage target must be an object");
  }
  assertOwnProperties(
    target,
    ["targetId", "targetDefense", "rank", "resistanceModifiers"],
    "split damage target fields must be own properties",
  );
  validateModifiers(target.resistanceModifiers);
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetCharacter") &&
    "targetCharacter" in target
  ) {
    throw new Error("split damage target fields must be own properties");
  }
  if (
    target.targetCharacter !== undefined &&
    (typeof target.targetCharacter !== "object" ||
      target.targetCharacter === null)
  ) {
    throw new Error("split damage target character must be an object");
  }
}

function validateRequest(
  request: PowerSplitDamageRequest,
): ReturnType<typeof validateDamageEffect> {
  if (typeof request !== "object" || request === null) {
    throw new Error("split damage request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "split damage request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "criticalEffect") &&
    "criticalEffect" in request
  ) {
    throw new Error("split damage request fields must be own properties");
  }
  assertNonEmpty(request.actorId, "split damage actor id must not be empty");
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("split damage power must be an object");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("split damage modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("split damage rule must be an object");
  }
  if (
    request.criticalEffect !== undefined &&
    request.criticalEffect !== "increased-effect"
  ) {
    throw new Error("split damage critical effect is invalid");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("split damage requires at least two targets");
  }
  for (const target of request.targets) validateTarget(target);

  const damageProfile = validateDamageEffect(
    request.power,
    request.rule.effectId,
  );
  return damageProfile;
}

function createMissResult(
  attack: PowerSplitAttackResult,
): PowerSplitDamageTargetResult {
  return {
    targetId: attack.targetId,
    rank: attack.rank,
    attack,
    resistance: null,
    consequence: null,
    moribundFortitude: null,
    events: [],
  };
}

function createSecondaryEffect(
  request: PowerSplitDamageRequest,
  target: PowerSplitDamageTarget,
  attack: PowerSplitAttackResult,
  initialTurnKey: string,
): SecondaryDamageResistanceRequest | undefined {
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
    resistanceModifiers: target.resistanceModifiers,
    ...(target.targetCharacter === undefined
      ? {}
      : { targetCharacter: target.targetCharacter }),
    initialTurnKey,
    damageRank: attack.rank,
  };
}

function toDamageRequest(
  request: PowerSplitDamageRequest,
  target: PowerSplitDamageTarget,
  attack: PowerSplitAttackResult,
): PowerAttackWithDamageResistanceRequest {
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
    ...(request.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: request.criticalThreatMinimum }),
    },
    resistanceModifiers: target.resistanceModifiers,
    ...(request.criticalEffect === undefined
      ? {}
      : { criticalEffect: request.criticalEffect }),
    ...(target.targetCharacter === undefined
      ? {}
      : { targetCharacter: target.targetCharacter }),
    damageRank: attack.rank,
  };
}

export function executePowerSplitWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSplitDamageRequest,
  rollD20?: D20Roller,
): PowerSplitDamageResult {
  const damageProfile = validateRequest(request);
  const penetratingRank = countModifierApplications(
    request.power.modifiers,
    request.rule.effectId,
    "penetrante",
  );
  const split = executePowerSplitAttack(encounter, request, rollD20);
  const initialTurnKey = `${split.encounter.round}:${request.actorId}`;
  let currentEncounter = split.encounter;
  let currentSession = session;
  const targetResults: PowerSplitDamageTargetResult[] = [];
  const secondaryEffects: SecondaryDamageResistanceRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "damage";
  })[] = [];
  const homingUses: PowerHomingMultiTargetDamageResistanceUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of split.attacks.entries()) {
    const target = request.targets[index];
    if (attack.resolution.outcome === "miss") {
      if (split.homing !== undefined) {
        homingUses.push({ use: toDamageRequest(request, target, attack) });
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
      secondaryEffects.push(secondaryEffect);
      secondaryEffectSchedules.push(
        createSecondaryEffectSchedule("damage", secondaryEffect),
      );
    }

    const targetImpervious = getTargetImpervious(
      target.targetCharacter,
      currentSession,
      target.targetId,
    );
    const resistanceRank = getDamageResistanceRank(
      attack.rank,
      targetImpervious,
      penetratingRank,
    );
    if (resistanceRank === null) {
      targetResults.push({
        targetId: attack.targetId,
        rank: attack.rank,
        attack,
        resistance: null,
        consequence: null,
        moribundFortitude: null,
        ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
        events: [],
      });
      continue;
    }

    const resistanceRequest = toDamageRequest(request, target, attack);
    const resolution = resolvePowerDamageResistance({
      encounter: currentEncounter,
      session: currentSession,
      request: resistanceRequest,
      rank: resistanceRank,
      criticalHit: attack.criticalHit,
      criticalEffect: request.criticalEffect,
      activeParticipantId: currentEncounter.activeParticipantId,
      rollD20,
    });
    currentEncounter = resolution.encounter;
    currentSession = resolution.session;
    events.push(...resolution.events);
    targetResults.push({
      targetId: attack.targetId,
      rank: attack.rank,
      attack,
      resistance: resolution.resistance,
      consequence: resolution.consequence,
      moribundFortitude: resolution.moribundFortitude,
      ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
      events: resolution.events,
    });
  }

  const homing =
    split.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetDamageResistanceRequest(
          split.encounter,
          homingUses,
          split.homing.attemptsRemaining,
        );

  return {
    request,
    attacks: targetResults,
    encounter: currentEncounter,
    session: currentSession,
    events,
    secondaryEffects,
    secondaryEffectSchedules,
    ...(homing === undefined ? {} : { homing }),
    action: split.action,
  };
}
