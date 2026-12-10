import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { hasVerifiedImmunity } from "./immunity-profile";
import { classifyBasicInsubstantialDamage } from "./personal-form-profile";
import { getSessionPersonalForm } from "./personal-form-session";
import type { LinkedResistanceSnapshot } from "./linked-resistance-snapshot";
import { allowsEncounterSecondChance } from "@/modules/encounter-state/domain/second-chance-approvals";
import { resolveSecondChance } from "../../advantages/domain/second-chance";
import { isEncounterMinion } from "@/modules/encounter-state/domain/takedown";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applyDamageResistanceConsequences,
  DAMAGE_RESISTANCE_SOURCE,
  type DamageResistanceConsequenceResult,
  executeMoribundFortitudeCheck,
  getMoribundFortitudeModifiers,
  hasDiehardAdvantage,
  type MoribundFortitudeCheckResult,
} from "../../combat-consequences";
import {
  createCharacterSavingThrowModifier,
  resolveSavingThrow,
  type CharacterSavingThrowModifierRequest,
  type SavingThrowResolution,
} from "../../combat-resolution";
import { projectCharacterToughness } from "../../character-defense";
import {
  applyEncounterEvent,
  DAMAGED_REACTION_TRIGGER_KIND,
  type EncounterReactionTrigger,
  type EncounterState,
} from "../../encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import { getMultiattackResistanceBonus } from "./multiattack-resolution";
import {
  executePowerAttack,
  assertPowerAttackPreflight,
  getCurrentTurnKey,
  getNextTurnKey,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectSchedule,
} from "./secondary-effect-schedule";

const INCURABLE_MODIFIER_ID = "incuravel";
const HOMING_MODIFIER_ID = "teleguiado";
const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";
const PENETRATING_MODIFIER_ID = "penetrante";

export interface PowerAttackWithDamageResistanceRequest {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  damageReactionTriggerId?: string;
  criticalEffect?: "increased-effect";
  damageRank?: number;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
  moribundFortitudeModifiers?: readonly CheckModifier[];
}

export interface SecondaryDamageResistanceRequest extends Omit<
  PowerAttackWithDamageResistanceRequest,
  "criticalEffect"
> {
  initialTurnKey: string;
  damageRank?: number;
}

export interface PowerHomingDamageResistanceRequest {
  use: PowerAttackWithDamageResistanceRequest;
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerAttackWithDamageResistanceResult {
  request: PowerAttackWithDamageResistanceRequest;
  attack: PowerAttackUseResult;
  immuneBy?: "immunity" | "intangibility";
  resistance: SavingThrowResolution | null;
  consequence: DamageResistanceConsequenceResult | null;
  moribundFortitude: MoribundFortitudeCheckResult | null;
  secondaryEffect?: SecondaryDamageResistanceRequest;
  secondaryEffectSchedule?: SecondaryEffectSchedule & { kind: "damage" };
  homing?: PowerHomingDamageResistanceRequest;
  emittedReactionTrigger?: EncounterReactionTrigger;
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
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

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateHomingDamageResistanceRequest(
  request: PowerHomingDamageResistanceRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing damage resistance request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "attemptsRemaining", "nextTurnKey"],
    "homing damage resistance request fields must be own properties",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("homing damage resistance use must be an object");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing damage resistance attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing damage resistance next turn key must not be empty",
  );
}

function createHomingDamageRetry(
  request: PowerAttackWithDamageResistanceRequest,
  attack: PowerAttackUseResult,
): PowerHomingDamageResistanceRequest | undefined {
  if (attack.homing === undefined) return undefined;
  return {
    use: { ...request, use: attack.homing.use },
    attemptsRemaining: attack.homing.attemptsRemaining,
    nextTurnKey: attack.homing.nextTurnKey,
  };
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
  if (
    !Object.prototype.hasOwnProperty.call(request, "criticalEffect") &&
    "criticalEffect" in request
  ) {
    throw new Error(
      "power attack damage resistance request fields must be own properties",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "damageReactionTriggerId") &&
    "damageReactionTriggerId" in request
  ) {
    throw new Error(
      "power attack damage resistance request fields must be own properties",
    );
  }
  if (request.damageReactionTriggerId !== undefined) {
    assertNonEmpty(
      request.damageReactionTriggerId,
      "power damage reaction trigger id must not be empty",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "damageRank") &&
    "damageRank" in request
  ) {
    throw new Error(
      "power attack damage resistance request fields must be own properties",
    );
  }
  if (
    request.damageRank !== undefined &&
    (!Number.isInteger(request.damageRank) || request.damageRank < 0)
  ) {
    throw new Error(
      "damage resistance rank must be a non-negative integer within effect rank",
    );
  }
  if (
    request.criticalEffect !== undefined &&
    request.criticalEffect !== "increased-effect"
  ) {
    throw new Error("damage critical effect is invalid");
  }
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

function getDifficulty(
  rank: number,
  criticalHit: boolean,
  criticalEffect: "increased-effect" | undefined,
  resistanceDifficultyBonus = 0,
) {
  if (!Number.isInteger(rank) || rank < 0) {
    throw new Error("damage resistance rank must be a non-negative integer");
  }
  return {
    label: "CD de Resistência",
    value:
      rank +
      15 +
      (criticalHit && criticalEffect === "increased-effect" ? 5 : 0) +
      resistanceDifficultyBonus,
    kind: "cd" as const,
  };
}

export function validateDamageEffect(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("power effect is not damage");
  }
  const penetratingRank = countModifierApplications(
    power.modifiers,
    effectId,
    PENETRATING_MODIFIER_ID,
  );
  if (penetratingRank > profile.rank) {
    throw new Error("damage penetrating rank cannot exceed effect rank");
  }
  return profile;
}

export function validateDamageRank(
  damageRank: number | undefined,
  maximumRank: number,
): void {
  if (damageRank === undefined) return;
  if (
    !Number.isInteger(damageRank) ||
    damageRank < 0 ||
    damageRank > maximumRank
  ) {
    throw new Error(
      "damage resistance rank must be a non-negative integer within effect rank",
    );
  }
}

export function getDamageResistanceRank(
  effectRank: number,
  targetImpervious: number,
  penetratingRank: number,
): number | null {
  const imperviousThreshold = Math.ceil(targetImpervious / 2);
  if (targetImpervious > 0 && effectRank <= imperviousThreshold) {
    return penetratingRank > 0 ? penetratingRank : null;
  }
  return effectRank;
}

export function getTargetImpervious(
  targetCharacter: CharacterSavingThrowModifierRequest["character"] | undefined,
  session: SessionState,
  participantId: string,
): number {
  if (targetCharacter === undefined) return 0;

  return projectCharacterToughness({
    attributes: targetCharacter.attributes,
    defenses: targetCharacter.defenses,
    powers: targetCharacter.powers,
    advantages: targetCharacter.advantages,
    powerLevel: targetCharacter.status?.powerLevel,
    session,
    participantId,
  }).impervious;
}

export function hasPowerModifier(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return power.modifiers.some((modifier) => {
    if (modifier.modifierId !== modifierId) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
}

interface DamageResistanceRequestLike {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  damageReactionTriggerId?: string;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
  moribundFortitudeModifiers?: readonly CheckModifier[];
}

export interface DamageResistanceResolution {
  secondChance?: { first: number; second: number };
  resistance: SavingThrowResolution;
  consequence: DamageResistanceConsequenceResult;
  moribundFortitude: MoribundFortitudeCheckResult | null;
  emittedReactionTrigger?: EncounterReactionTrigger;
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
}

interface DamageResistanceResolutionInput {
  encounter: EncounterState;
  session: SessionState;
  request: DamageResistanceRequestLike;
  rank: number;
  criticalHit: boolean;
  criticalEffect?: "increased-effect";
  resistanceDifficultyBonus?: number;
  activeParticipantId: string | null;
  rollD20?: D20Roller;
  rollMoribundFortitude?: D20Roller;
  allowSecondChance?: boolean;
  linkedResistance?: LinkedResistanceSnapshot;
}

export function resolvePowerDamageResistance(
  input: DamageResistanceResolutionInput,
): DamageResistanceResolution {
  const { request } = input;
  const temporary = input.linkedResistance
    ? { modifiers: input.linkedResistance.temporaryModifiers, state: input.session, events: [] }
    : consumeTemporaryModifiersForCheck(
    input.session,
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
            save: "resistencia",
            session: input.linkedResistance?.defenseSession ?? input.session,
            participantId: request.use.targetId,
          }),
        ];
  const { result: resistance, reroll } = resolveSecondChance(
    input.allowSecondChance === true || (!input.linkedResistance &&
      request.use.rule.effectId === "dano" &&
      allowsEncounterSecondChance(input.encounter, request.use.targetId, request.targetCharacter, {
        kind: "effect", effectId: "dano", sourceDescriptors: getEffectDescriptors(request.use.power, request.use.rule.effectId),
      })),
    () => resolveSavingThrow(
      {
        attackerId: request.use.actorId,
        targetId: request.use.targetId,
        effectId: request.use.rule.effectId,
        save: "resistencia",
        modifiers: [
          ...characterModifiers,
          ...request.resistanceModifiers,
          ...temporary.modifiers,
        ],
        difficulty: getDifficulty(
          input.rank,
          input.criticalHit,
          input.criticalEffect,
          input.resistanceDifficultyBonus,
        ),
      },
      input.rollD20,
    ),
    (result) => ({ total: result.check.total, failed: result.outcome === "failed" }),
  );
  const emittedReactionTrigger =
    request.damageReactionTriggerId === undefined ||
    resistance.outcome !== "failed"
      ? undefined
      : {
          id: request.damageReactionTriggerId,
          kind: DAMAGED_REACTION_TRIGGER_KIND,
          participantId: request.use.targetId,
          sourceParticipantId: request.use.actorId,
        };
  const encounterWithDamageTrigger =
    emittedReactionTrigger === undefined
      ? input.encounter
      : applyEncounterEvent(input.encounter, {
          type: "record-reaction-trigger",
          trigger: emittedReactionTrigger,
        }).state;
  const consequence = applyDamageResistanceConsequences(
    temporary.state,
    resistance,
    input.activeParticipantId,
    {
      targetIsMinion: isEncounterMinion(input.encounter, request.use.targetId),
      effectSource: `power:${request.use.power.id}:effect:${request.use.rule.effectId}`,
      incurable: hasPowerModifier(
        request.use.power,
        request.use.rule.effectId,
        INCURABLE_MODIFIER_ID,
      ),
    },
  );
  const moribundFortitudeModifiers =
    createsMoribundo(consequence, request.use.targetId) &&
    !hasDiehardAdvantage(request.targetCharacter)
      ? request.moribundFortitudeModifiers ??
        (request.targetCharacter
          ? getMoribundFortitudeModifiers(consequence.state, request.use.targetId, request.targetCharacter)
          : undefined)
      : undefined;
  const moribundFortitude =
    moribundFortitudeModifiers === undefined
      ? null
      : executeMoribundFortitudeCheck(
          consequence.state,
          {
            participantId: request.use.targetId,
            modifiers: moribundFortitudeModifiers,
          },
          input.rollMoribundFortitude ?? input.rollD20,
        );

  return {
    resistance,
    ...(reroll === undefined ? {} : { secondChance: reroll }),
    consequence,
    moribundFortitude,
    ...(emittedReactionTrigger === undefined ? {} : { emittedReactionTrigger }),
    encounter: encounterWithDamageTrigger,
    session: moribundFortitude?.session ?? consequence.state,
    events: [
      ...temporary.events,
      ...consequence.events,
      ...(moribundFortitude?.events ?? []),
    ],
  };
}

function validateDamageAttackRequest(request: PowerAttackWithDamageResistanceRequest) {
  validateRequest(request);
  const damageProfile = validateDamageEffect(
    request.use.power,
    request.use.rule.effectId,
  );
  validateDamageRank(request.damageRank, damageProfile.rank);
  const penetratingRank = countModifierApplications(
    request.use.power.modifiers,
    request.use.rule.effectId,
    PENETRATING_MODIFIER_ID,
  );

  return { damageProfile, penetratingRank };
}

function getDirectDamageFormOutcome(request: PowerAttackWithDamageResistanceRequest, session: SessionState) {
  const form = getSessionPersonalForm(session, request.use.targetId);
  if (!form || form.effectId !== "intangibilidade" || form.rank !== 2) return "normal";
  const descriptors = getEffectDescriptors(request.use.power, request.use.rule.effectId).map((value) =>
    value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase());
  const physical = descriptors.includes("fisico") || descriptors.includes("physical");
  const energy = descriptors.includes("energia") || descriptors.includes("energy");
  const extra = countModifierApplications(request.use.power.modifiers, request.use.rule.effectId, "afeta-intangivel");
  const area = countModifierApplications(request.use.power.modifiers, request.use.rule.effectId, "area") > 0;
  if (extra > 2) throw new Error("Afeta Intangível exige uma ou duas graduações verificáveis.");
  const disposition = classifyBasicInsubstantialDamage(form, {
    nature: physical === energy ? "unknown" : physical ? "physical" : "energy",
    area, affectsInsubstantial: extra === 2 ? 2 : extra === 1 ? 1 : 0,
  });
  if (disposition === "needs-confirmation")
    throw new Error("O mestre precisa confirmar se este Dano é Físico ou de Energia contra a forma gasosa.");
  return disposition;
}

/** Share deterministic Damage and power eligibility checks with the countering boundary. */
export function assertDamageAttackPreflight(
  request: PowerAttackWithDamageResistanceRequest,
  session: SessionState,
): void {
  validateDamageAttackRequest(request);
  getDirectDamageFormOutcome(request, session);
  assertPowerAttackPreflight(request.use, session);
}

export function executePowerAttackWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithDamageResistanceRequest,
  rollD20?: D20Roller,
  rollMoribundFortitude?: D20Roller,
  holdSuccessfulDirectAttack = false,
): PowerAttackWithDamageResistanceResult {
  validateMoribundFortitudeRoller(rollMoribundFortitude);
  const { damageProfile, penetratingRank } = validateDamageAttackRequest(request);

  const formDamage = getDirectDamageFormOutcome(request, session);
  const rolledAttack = executePowerAttack(encounter, request.use, rollD20, session);
  const immunityContext = { encounter, session, targetId: request.use.targetId, targetPowers: request.targetCharacter?.powers };
  const attack = rolledAttack.execution.criticalHit && hasVerifiedImmunity({ ...immunityContext, cause: "critical" })
    ? { ...rolledAttack, execution: { ...rolledAttack.execution, criticalHit: false } } : rolledAttack;
  if (attack.execution.resolution.outcome === "miss") {
    const homing = createHomingDamageRetry(request, attack);
    return {
      request,
      attack,
      resistance: null,
      consequence: null,
      moribundFortitude: null,
      encounter: attack.execution.encounter,
      session,
      events: [],
      ...(homing === undefined ? {} : { homing }),
    };
  }

  if (holdSuccessfulDirectAttack) {
    return {
      request,
      attack,
      resistance: null,
      consequence: null,
      moribundFortitude: null,
      encounter: attack.execution.encounter,
      session,
      events: [],
    };
  }

  if (formDamage === "immune" || hasVerifiedImmunity({ ...immunityContext, cause: "damage", descriptors: getEffectDescriptors(request.use.power, request.use.rule.effectId) })) {
    return { request, attack, immuneBy: formDamage === "immune" ? "intangibility" : "immunity", resistance: null, consequence: null, moribundFortitude: null,
      encounter: attack.execution.encounter, session, events: [] };
  }

  const secondaryEffect: SecondaryDamageResistanceRequest | undefined =
    hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      SECONDARY_EFFECT_MODIFIER_ID,
    )
      ? {
          use: request.use,
          resistanceModifiers: request.resistanceModifiers,
          ...(request.damageReactionTriggerId === undefined
            ? {}
            : {
                damageReactionTriggerId: `${request.damageReactionTriggerId}:secondary`,
              }),
          ...(request.targetCharacter === undefined
            ? {}
            : { targetCharacter: request.targetCharacter }),
          ...(request.moribundFortitudeModifiers === undefined
            ? {}
            : {
                moribundFortitudeModifiers: request.moribundFortitudeModifiers,
              }),
          ...(request.damageRank === undefined
            ? {}
            : { damageRank: request.damageRank }),
          initialTurnKey: `${attack.execution.encounter.round}:${request.use.actorId}`,
        }
      : undefined;
  const secondaryEffectSchedule =
    secondaryEffect === undefined
      ? undefined
      : createSecondaryEffectSchedule("damage", secondaryEffect);
  const targetImpervious = getTargetImpervious(
    request.targetCharacter,
    session,
    request.use.targetId,
  );
  const rawDamageRank = request.damageRank ?? damageProfile.rank;
  const resistanceRank = getDamageResistanceRank(
    formDamage === "half" ? Math.floor(rawDamageRank / 2) : rawDamageRank,
    targetImpervious,
    penetratingRank,
  );
  if (resistanceRank === null) {
    return {
      request,
      attack,
      resistance: null,
      consequence: null,
      moribundFortitude: null,
      ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
      ...(secondaryEffectSchedule === undefined
        ? {}
        : { secondaryEffectSchedule }),
      encounter: attack.execution.encounter,
      session,
      events: [],
    };
  }

  const multiattackResistanceBonus = getMultiattackResistanceBonus(
    request.use.power,
    request.use.rule.effectId,
    attack.execution.resolution.check.degree,
  );

  const resolution = resolvePowerDamageResistance({
    encounter: attack.execution.encounter,
    session,
    request,
    rank: resistanceRank,
    criticalHit: attack.execution.criticalHit,
    criticalEffect: request.criticalEffect,
    resistanceDifficultyBonus: multiattackResistanceBonus,
    activeParticipantId: encounter.activeParticipantId,
    rollD20,
    rollMoribundFortitude,
  });

  return {
    request,
    attack,
    ...resolution,
    ...(secondaryEffect === undefined ? {} : { secondaryEffect }),
    ...(secondaryEffectSchedule === undefined
      ? {}
      : { secondaryEffectSchedule }),
  };
}

export function executeHomingPowerAttackWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingDamageResistanceRequest,
  rollD20?: D20Roller,
  rollMoribundFortitude?: D20Roller,
): PowerAttackWithDamageResistanceResult {
  validateHomingDamageResistanceRequest(request);
  if (request.use.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== request.use.use.actorId) {
    throw new Error(
      "homing damage resistance retry actor must be the active participant",
    );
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

  // Previously serialized schedules may still carry a one-check source.
  const { attackRollSource: _oneCheckOnly, ...ordinaryAttack } = request.use.use;
  const retryRequest: PowerAttackWithDamageResistanceRequest = {
    ...request.use,
    use: {
      ...ordinaryAttack,
      rule: { ...request.use.use.rule, actionType: "free" },
    },
  };
  const result = executePowerAttackWithDamageResistance(
    encounter,
    session,
    retryRequest,
    rollD20,
    rollMoribundFortitude,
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
