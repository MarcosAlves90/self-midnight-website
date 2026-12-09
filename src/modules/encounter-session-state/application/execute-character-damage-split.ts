import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { collectSessionSharedAttackModifiers, collectSessionTargetProneModifiers } from "@/modules/session-state/domain/session-attack-modifiers";
import { assertNoAttackTradeoffForProfile } from "../../session-state/domain/attack-tradeoff-stance";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveSplitAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "@/modules/advantages";
import {
  declarePowerAttackManeuver,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerSplitWithDamageResistance,
  type PowerSplitDamageResult,
} from "@/modules/power-uses";
import type { CheckModifier, D20Roller } from "@/modules/check-resolution";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";
import {
  collectSessionConditionModifiers,
  collectTemporaryModifiers,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";
import {
  getDamageResistancePenalty,
  type EncounterDamageAttackRange,
} from "./execute-character-damage-attack";

const SPLIT_MODIFIER_ID = "dividido";
const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_SPLIT_DAMAGE_MODIFIER_IDS = [
  "area",
  "multiataque",
  "teleguiado",
  "efeito-secundario",
] as const;

export interface EncounterDamageSplitOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  splitRank: number;
  maxTargets: number;
  range: EncounterDamageAttackRange;
}

export interface ExecuteCharacterDamageSplitRequest {
  actorId: string;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  powerId: string;
  effectId: string;
  powerAttackPenalty?: number;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface EncounterDamageSplitTargetSummary {
  targetId: string;
  rank: number;
  outcome: "hit" | "miss";
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  resistance?: {
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  target: {
    damage: number;
    damageResistancePenalty: number;
    conditions: readonly string[];
  };
}

export interface EncounterDamageSplitSummary {
  mode: "split";
  actorId: string;
  powerId: string;
  effectId: string;
  powerAttackPenalty?: number;
  effectiveDamageRank?: number;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  attacks: readonly EncounterDamageSplitTargetSummary[];
}

export interface ExecuteCharacterDamageSplitResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamageSplitSummary;
  engine: PowerSplitDamageResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function getAttributeRank(
  character: CharacterDocument,
  attributeId: "LUT" | "DES",
): number {
  const attribute = character.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute || !Number.isInteger(attribute.value)) {
    throw new Error(`character ${attributeId} rank must be an integer`);
  }
  return attribute.value;
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getSupportedSplitDamageProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia"; splitRank: number } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
  if (profile.action !== "padrao") {
    throw new Error("Split Damage requires a standard action");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Split Damage requires instant duration");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Split Damage range is not supported by this flow");
  }

  const splitRank = countModifierApplications(
    power.modifiers,
    effectId,
    SPLIT_MODIFIER_ID,
  );
  if (splitRank < 1) {
    throw new Error("Split Damage requires exactly one or more Split ranks");
  }
  if (splitRank > profile.rank) {
    throw new Error("Split Damage modifier rank cannot exceed effect rank");
  }

  const unsupportedModifier = [...UNSUPPORTED_SPLIT_DAMAGE_MODIFIER_IDS].find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Split Damage modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }

  for (const modifier of power.modifiers) {
    if (!modifierAppliesToEffect(power, effectId, modifier.modifierId)) {
      continue;
    }
    if (
      modifier.modifierId !== SPLIT_MODIFIER_ID &&
      modifier.modifierId !== ACCURATE_MODIFIER_ID
    ) {
      throw new Error(
        `Split Damage modifier ${modifier.modifierId} is not supported by this flow`,
      );
    }
  }

  return {
    ...(profile as PowerEffectProfile & {
      range: "perto" | "distancia";
    }),
    splitRank,
  };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano Dividido";
}

function collectTemporaryAttackModifiers(
  session: SessionState,
  actorId: string,
  targetId: string,
  checkTrait?: "fighting",
): readonly CheckModifier[] {
  const modifiers = collectTemporaryModifiers(
    session,
    actorId,
    "ataque",
    undefined,
    [targetId],
    checkTrait,
  );
  const actorConditionModifiers = collectSessionConditionModifiers(
    session.participants[actorId]?.conditions ?? [],
    "ataque",
    checkTrait,
  );
  return modifiers.slice(0, modifiers.length - actorConditionModifiers.length);
}

export function listCharacterDamageSplitOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterDamageSplitOption[] {
  const options: EncounterDamageSplitOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getSupportedSplitDamageProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          splitRank: profile.splitRank,
          maxTargets: profile.splitRank + 1,
          range: profile.range === "perto" ? "close" : "ranged",
        });
      } catch {
        // Unsupported targeting and modifier combinations stay unavailable.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

function assertLinkedCharacter(
  encounter: EncounterState,
  participantId: string,
  character: CharacterDocument,
  message: string,
): void {
  const participant = encounter.participants[participantId];
  if (!participant?.characterId) {
    throw new Error(message);
  }
  if (
    character.id !== participant.characterId ||
    character.userId !== getEncounterParticipantUserId(participant)
  ) {
    throw new Error(message);
  }
}

function createTargetSummary(
  result: PowerSplitDamageResult["attacks"][number],
  session: SessionState,
): EncounterDamageSplitTargetSummary {
  const targetState = session.participants[result.targetId];
  if (!targetState) {
    throw new Error("Split Damage target session state was lost");
  }

  return {
    targetId: result.targetId,
    rank: result.rank,
    outcome: result.attack.resolution.outcome,
    attackTotal: result.attack.resolution.check.total,
    defenseClass: result.attack.resolution.request.targetDefense.value,
    criticalHit: result.attack.criticalHit,
    ...(result.resistance === null
      ? {}
      : {
          resistance: {
            outcome: result.resistance.outcome,
            total: result.resistance.check.total,
            difficultyClass: result.resistance.request.difficulty.value,
            degree: result.resistance.check.degree,
          },
        }),
    target: {
      damage: targetState.damage,
      damageResistancePenalty: getDamageResistancePenalty(targetState),
      conditions: targetState.conditions.map((condition) => condition.label),
    },
  };
}

export function executeCharacterDamageSplit(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageSplitRequest,
  rollD20?: D20Roller,
): ExecuteCharacterDamageSplitResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Split Damage actor is required",
  );
  assertNoAttackTradeoffForProfile(session, actorId);
  const powerId = normalizeRequiredString(
    request.powerId,
    "Split Damage power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Split Damage effect is required",
  );

  if (!Array.isArray(request.targetIds) || request.targetIds.length < 2) {
    throw new Error("Split Damage requires at least two targets");
  }
  if (
    !Array.isArray(request.targetRanks) ||
    request.targetRanks.length !== request.targetIds.length
  ) {
    throw new Error("Split Damage target ranks must match target count");
  }
  const targetIds = request.targetIds.map((targetId) =>
    normalizeRequiredString(targetId, "Split Damage target is required"),
  );
  if (new Set(targetIds).size !== targetIds.length) {
    throw new Error("Split Damage target ids must be unique");
  }
  if (targetIds.includes(actorId)) {
    throw new Error("Split Damage target must be another participant");
  }
  if (request.targetRanks.some((rank) => !Number.isInteger(rank) || rank < 1)) {
    throw new Error("Split Damage target ranks must be positive integers");
  }

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Split Damage actor must be the active participant");
  }
  const actorParticipant = encounter.participants[actorId];
  const actorSession = session.participants[actorId];
  if (!actorParticipant || !actorSession || actorSession.kind !== "character") {
    throw new Error(
      "Split Damage actor must belong to the encounter and session",
    );
  }
  assertLinkedCharacter(
    encounter,
    actorId,
    request.actorCharacter,
    "Split Damage actor character is not linked to the participant",
  );

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Split Damage power was not found on the actor sheet");
  }
  const profile = getSupportedSplitDamageProfile(power, effectId);
  if (targetIds.length > profile.splitRank + 1) {
    throw new Error("Split Damage target count exceeds split capacity");
  }
  const isClose = profile.range === "perto";
  const attackAbility = isClose ? "LUT" : "DES";
  const attackAbilityLabel = isClose ? "Luta" : "Destreza";
  const attackModifiers = [
    {
      label: attackAbilityLabel,
      value: getAttributeRank(request.actorCharacter, attackAbility),
    },
  ];
  const accurateRanks = countModifierApplications(
    power.modifiers,
    effectId,
    ACCURATE_MODIFIER_ID,
  );
  if (accurateRanks > 0) {
    attackModifiers.push({
      label: "Acurado",
      value: accurateRanks * 2,
    });
  }
  attackModifiers.push(...linkedSheetAttackModifiers({
    character: request.actorCharacter, power, effectId, range: isClose ? "perto" : "distancia",
    rank: profile.rank, permanentBase: attackModifiers, session, participantId: actorId,
  }));

  const activePowerAttackPenalty =
    actorParticipant.powerAttackManeuver?.penalty;
  if (
    activePowerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== activePowerAttackPenalty
  ) {
    throw new Error("Power Attack cannot be changed before the next turn");
  }
  const firstTargetId = targetIds[0];
  if (firstTargetId === undefined) {
    throw new Error("Split Damage requires at least two targets");
  }
  const sessionModifiers = collectSessionSharedAttackModifiers(withGrabCheckConditions(encounter, session, actorId, "ataque", isClose ? "fighting" : undefined), {
    attackerId: actorId,
    range: isClose ? "close" : "ranged",
    ...(isClose ? { checkTrait: "fighting" as const } : {}),
  });
  const temporaryModifiers = collectTemporaryAttackModifiers(
    session,
    actorId,
    firstTargetId,
    isClose ? "fighting" : undefined,
  );
  const consumedModifiers = consumeTemporaryModifiersForCheck(
    session,
    actorId,
    "ataque",
    [firstTargetId],
  );
  const sessionAfterAttackModifiers = consumedModifiers.state;
  const attackModifierEvents: SessionEvent[] = [...consumedModifiers.events];
  attackModifiers.push(...sessionModifiers, ...temporaryModifiers);
  const tradeoff = resolvePowerAttackTradeoff({
    attackBonus: attackModifiers.reduce(
      (total, modifier) => total + modifier.value,
      0,
    ),
    effectRank: profile.rank,
    hasPowerAttack: hasPowerAttackAdvantage(request.actorCharacter.advantages),
    selectedPenalty:
      activePowerAttackPenalty ?? request.powerAttackPenalty ?? 0,
  });
  // Midnight composes the tradeoff before Split: increase one total budget,
  // then divide it. The bonus is not duplicated across the reduced portions.
  const allocatedRanks = request.targetRanks.reduce(
    (total, rank) => total + rank,
    0,
  );
  if (allocatedRanks !== tradeoff.effectRank) {
    throw new Error(
      "Split Damage target ranks must equal effect rank after Power Attack",
    );
  }
  const effectivePower: Power =
    tradeoff.attackPenalty === 0
      ? power
      : {
          ...power,
          effectOptions: {
            ...(power.effectOptions ?? {}),
            [effectId]: {
              ...(power.effectOptions?.[effectId] ?? {}),
              rank: tradeoff.effectRank,
            },
          },
        };
  if (tradeoff.attackPenalty > 0) {
    attackModifiers.push({
      label: "Ataque Poderoso",
      value: -tradeoff.attackPenalty,
    });
  }

  if (
    !request.targetCharacters ||
    typeof request.targetCharacters !== "object"
  ) {
    throw new Error("Split Damage target characters are required");
  }
  const targets = targetIds.map((targetId, index) => {
    const participant = encounter.participants[targetId];
    const targetSession = session.participants[targetId];
    const targetCharacter = request.targetCharacters[targetId];
    if (!participant || !targetSession || targetSession.kind !== "character") {
      throw new Error(
        "Split Damage targets must belong to the encounter and session",
      );
    }
    if (!targetCharacter) {
      throw new Error(`Split Damage target character ${targetId} is required`);
    }
    assertLinkedCharacter(
      encounter,
      targetId,
      targetCharacter,
      `Split Damage target character ${targetId} is not linked`,
    );

    return {
      targetId,
      rank: request.targetRanks[index],
      attackModifiers: collectSessionTargetProneModifiers(session, {
        targetId,
        range: isClose ? "close" : "ranged",
        adjacent: arePositionsAdjacent(
          actorParticipant.position,
          encounter.participants[targetId]?.position,
        ),
      }),
      targetDefense: createCharacterDefenseTarget({
        character: targetCharacter,
        defense: isClose ? "aparar" : "esquiva",
        session,
        participantId: targetId,
          ...getEncounterManeuverDefenseFlags(encounter, actorId, targetId),
      }),
      resistanceModifiers: [],
      targetCharacter,
    };
  });

  const attackEncounter =
    activePowerAttackPenalty === undefined && tradeoff.attackPenalty > 0
      ? declarePowerAttackManeuver(encounter, actorId, tradeoff.attackPenalty, session)
      : encounter;
  const aim = resolveSplitAimBonus(
    encounter, actorId, targetIds, isClose ? "close" : "ranged", request.actorCharacter.advantages,
  );
  if (aim) attackModifiers.push(aim);
  const resolvedEngine = executePowerSplitWithDamageResistance(
    consumeEncounterFeint(attackEncounter, actorId, targetIds),
    sessionAfterAttackModifiers,
    {
      power: effectivePower,
      actorId,
      rule: { effectId, actionType: "standard" },
      modifiers: attackModifiers,
      criticalThreatMinimum: getImprovedCriticalThreatMinimum(request.actorCharacter.advantages, { powerId, effectId }),
      targets,
      criticalEffect: "increased-effect",
      ...(isClose ? { checkTrait: "fighting" as const } : {}),
    },
    rollD20,
  );
  const engine: PowerSplitDamageResult = {
    ...resolvedEngine,
    events: [...attackModifierEvents, ...resolvedEngine.events],
  };

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode: "split",
      actorId,
      powerId,
      effectId,
      powerAttackPenalty: tradeoff.attackPenalty,
      effectiveDamageRank: tradeoff.effectRank,
      targetIds,
      targetRanks: [...request.targetRanks],
      attacks: engine.attacks.map((attack) =>
        createTargetSummary(attack, engine.session),
      ),
    },
    engine,
  };
}
