import type { CheckModifier, D20Roller } from "../../check-resolution";
import type { DamageResistanceConsequenceResult } from "../../combat-consequences";
import type { SavingThrowResolution } from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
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
  executePowerMultiattack,
  type PowerMultiattackAttackResult,
  type PowerMultiattackTarget,
  type PowerMultiattackUseRequest,
} from "./execute-power-attack-multiattack";
import {
  createPowerHomingMultiTargetDamageResistanceRequest,
  type PowerHomingMultiTargetDamageResistanceRequest,
  type PowerHomingMultiTargetDamageResistanceUse,
} from "./execute-power-attack-homing-multi-target-damage";
import { countModifierApplications } from "../../powers";
import type { SessionEvent, SessionState } from "../../session-state";
import type { MoribundFortitudeCheckResult } from "../../combat-consequences";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface PowerMultiattackDamageTarget extends PowerMultiattackTarget {
  resistanceModifiers: readonly CheckModifier[];
  targetCharacter?: PowerAttackWithDamageResistanceRequest["targetCharacter"];
}

export interface PowerMultiattackDamageRequest extends Omit<
  PowerMultiattackUseRequest,
  "targets"
> {
  targets: readonly PowerMultiattackDamageTarget[];
  criticalEffect?: "increased-effect";
}

export interface PowerMultiattackDamageTargetResult {
  targetId: string;
  attack: PowerMultiattackAttackResult;
  resistance: SavingThrowResolution | null;
  consequence: DamageResistanceConsequenceResult | null;
  moribundFortitude: MoribundFortitudeCheckResult | null;
  secondaryEffect?: SecondaryDamageResistanceRequest;
  events: readonly SessionEvent[];
}

export interface PowerMultiattackDamageResult {
  request: PowerMultiattackDamageRequest;
  attacks: readonly PowerMultiattackDamageTargetResult[];
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
  secondaryEffects: readonly SecondaryDamageResistanceRequest[];
  secondaryEffectSchedules: readonly (SecondaryEffectSchedule & {
    kind: "damage";
  })[];
  homing?: PowerHomingMultiTargetDamageResistanceRequest;
  action: PowerMultiattackUseResult["action"];
}

type PowerMultiattackUseResult = ReturnType<typeof executePowerMultiattack>;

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
    throw new Error("multiattack damage resistance modifiers must be a list");
  }
  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error(
        "multiattack damage resistance modifier must be an object",
      );
    }
    assertOwnProperties(
      modifier,
      ["label", "value"],
      "multiattack damage resistance modifier fields must be own properties",
    );
    assertNonEmpty(
      modifier.label,
      "multiattack damage resistance modifier label must be a non-empty string",
    );
    if (!Number.isFinite(modifier.value)) {
      throw new Error(
        "multiattack damage resistance modifier value must be finite",
      );
    }
  }
}

function validateTarget(target: PowerMultiattackDamageTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("multiattack damage target must be an object");
  }
  assertOwnProperties(
    target,
    ["targetId", "targetDefense", "resistanceModifiers"],
    "multiattack damage target fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(target, "modifiers") &&
    "modifiers" in target
  ) {
    throw new Error("multiattack damage target fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(target, "targetCharacter") &&
    "targetCharacter" in target
  ) {
    throw new Error("multiattack damage target fields must be own properties");
  }
  validateModifiers(target.resistanceModifiers);
  if (target.modifiers !== undefined) {
    validateModifiers(target.modifiers);
  }
  if (
    target.targetCharacter !== undefined &&
    (typeof target.targetCharacter !== "object" ||
      target.targetCharacter === null)
  ) {
    throw new Error("multiattack damage target character must be an object");
  }
}

function validateRequest(request: PowerMultiattackDamageRequest) {
  if (typeof request !== "object" || request === null) {
    throw new Error("multiattack damage request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "multiattack damage request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "criticalEffect") &&
    "criticalEffect" in request
  ) {
    throw new Error("multiattack damage request fields must be own properties");
  }
  if (
    request.criticalEffect !== undefined &&
    request.criticalEffect !== "increased-effect"
  ) {
    throw new Error("multiattack damage critical effect is invalid");
  }
  assertNonEmpty(
    request.actorId,
    "multiattack damage actor id must not be empty",
  );
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("multiattack damage power must be an object");
  }
  if (!Array.isArray(request.power.modifiers)) {
    throw new Error("multiattack damage power modifiers must be a list");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("multiattack damage modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("multiattack damage rule must be an object");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("multiattack damage requires at least two targets");
  }
  const targetIds = new Set<string>();
  for (const target of request.targets) {
    validateTarget(target);
    if (targetIds.has(target.targetId)) {
      throw new Error("multiattack damage target ids must be unique");
    }
    targetIds.add(target.targetId);
  }
  return validateDamageEffect(request.power, request.rule.effectId);
}

function toAttackRequest(
  request: PowerMultiattackDamageRequest,
): PowerMultiattackUseRequest {
  return {
    power: request.power,
    actorId: request.actorId,
    rule: request.rule,
    modifiers: request.modifiers,
    targets: request.targets.map(({ targetId, targetDefense, modifiers }) => ({
      targetId,
      targetDefense,
      ...(modifiers === undefined ? {} : { modifiers }),
    })),
    ...(request.actionNature === undefined
      ? {}
      : { actionNature: request.actionNature }),
    ...(request.checkTrait === undefined
      ? {}
      : { checkTrait: request.checkTrait }),
    ...(request.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: request.criticalThreatMinimum }),
  };
}

function createMissResult(
  attack: PowerMultiattackAttackResult,
): PowerMultiattackDamageTargetResult {
  return {
    targetId: attack.targetId,
    attack,
    resistance: null,
    consequence: null,
    moribundFortitude: null,
    events: [],
  };
}

function createSecondaryEffect(
  request: PowerMultiattackDamageRequest,
  target: PowerMultiattackDamageTarget,
  initialTurnKey: string,
  damageRank: number,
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
    damageRank,
  };
}

function toDamageRequest(
  request: PowerMultiattackDamageRequest,
  target: PowerMultiattackDamageTarget,
  attack: PowerMultiattackAttackResult,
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
  };
}

export function executePowerMultiattackWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerMultiattackDamageRequest,
  rollD20?: D20Roller,
): PowerMultiattackDamageResult {
  const damageProfile = validateRequest(request);
  const penetratingRank = countModifierApplications(
    request.power.modifiers,
    request.rule.effectId,
    "penetrante",
  );
  const multiattack = executePowerMultiattack(
    encounter,
    toAttackRequest(request),
    rollD20,
  );
  const initialTurnKey = `${multiattack.encounter.round}:${request.actorId}`;
  let currentEncounter = multiattack.encounter;
  let currentSession = session;
  const targetResults: PowerMultiattackDamageTargetResult[] = [];
  const secondaryEffects: SecondaryDamageResistanceRequest[] = [];
  const secondaryEffectSchedules: (SecondaryEffectSchedule & {
    kind: "damage";
  })[] = [];
  const homingUses: PowerHomingMultiTargetDamageResistanceUse[] = [];
  const events: SessionEvent[] = [];

  for (const [index, attack] of multiattack.attacks.entries()) {
    const target = request.targets[index];
    if (attack.resolution.outcome === "miss") {
      if (multiattack.homing !== undefined) {
        homingUses.push({ use: toDamageRequest(request, target, attack) });
      }
      targetResults.push(createMissResult(attack));
      continue;
    }

    const secondaryEffect = createSecondaryEffect(
      request,
      target,
      initialTurnKey,
      damageProfile.rank,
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
      damageProfile.rank,
      targetImpervious,
      penetratingRank,
    );
    if (resistanceRank === null) {
      targetResults.push({
        targetId: attack.targetId,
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
      attack,
      resistance: resolution.resistance,
      consequence: resolution.consequence,
      moribundFortitude: resolution.moribundFortitude,
      ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
      events: resolution.events,
    });
  }

  const homing =
    multiattack.homing === undefined
      ? undefined
      : createPowerHomingMultiTargetDamageResistanceRequest(
          multiattack.encounter,
          homingUses,
          multiattack.homing.attemptsRemaining,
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
    action: multiattack.action,
  };
}

export { executeHomingMultiTargetPowerAttackWithDamageResistance } from "./execute-power-attack-homing-multi-target-damage";
export type { PowerHomingMultiTargetDamageResistanceResult } from "./execute-power-attack-homing-multi-target-damage";
