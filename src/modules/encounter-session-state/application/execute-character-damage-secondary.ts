import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { getEncounterParticipantUserId } from "../../encounter-state";
import { assertNoAttackTradeoffForProfile } from "../../session-state/domain/attack-tradeoff-stance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerAttackWithDamageResistance,
  type PowerAttackWithDamageResistanceResult,
} from "@/modules/power-uses";
import type { SessionState } from "@/modules/session-state";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";
import {
  getDamageResistancePenalty,
  type EncounterDamageAttackRange,
} from "./execute-character-damage-attack";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";
const ACCURATE_MODIFIER_ID = "acurado";
const SUPPORTED_SECONDARY_DAMAGE_MODIFIER_IDS = new Set([
  SECONDARY_EFFECT_MODIFIER_ID,
  ACCURATE_MODIFIER_ID,
  "penetrante",
  "incuravel",
]);

export interface EncounterDamageSecondaryOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterDamageAttackRange;
}

export interface ExecuteCharacterDamageSecondaryRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterDamageSecondarySummary {
  mode: "secondary";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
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
  secondaryEffect?: {
    scheduleId: string;
    dueTurnKey: string;
  };
  target: {
    damage: number;
    damageResistancePenalty: number;
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterDamageSecondaryResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamageSecondarySummary;
  engine: PowerAttackWithDamageResistanceResult;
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

function getSupportedSecondaryDamageProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
  if (profile.action !== "padrao") {
    throw new Error("Secondary Damage requires a standard action");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Secondary Damage requires instant duration");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Secondary Damage range is not supported by this flow");
  }
  if (
    countModifierApplications(
      power.modifiers,
      effectId,
      SECONDARY_EFFECT_MODIFIER_ID,
    ) < 1
  ) {
    throw new Error("Secondary Damage requires efeito-secundario");
  }

  for (const modifier of power.modifiers) {
    if (!modifierAppliesToEffect(power, effectId, modifier.modifierId)) {
      continue;
    }
    if (!SUPPORTED_SECONDARY_DAMAGE_MODIFIER_IDS.has(modifier.modifierId)) {
      throw new Error(
        `Secondary Damage modifier ${modifier.modifierId} is not supported by this flow`,
      );
    }
  }

  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano Secundário";
}

export function listCharacterDamageSecondaryOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterDamageSecondaryOption[] {
  const options: EncounterDamageSecondaryOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getSupportedSecondaryDamageProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
        });
      } catch {
        // Unsupported targeting, action, and modifier combinations remain
        // unavailable until a dedicated flow defines their semantics.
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

export function executeCharacterDamageSecondary(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageSecondaryRequest,
  rollD20?: D20Roller,
): ExecuteCharacterDamageSecondaryResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Secondary Damage actor is required",
  );
  assertNoAttackTradeoffForProfile(session, actorId);
  const targetId = normalizeRequiredString(
    request.targetId,
    "Secondary Damage target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Secondary Damage power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Secondary Damage effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Secondary Damage actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Secondary Damage target must be another participant");
  }
  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  const actorSession = session.participants[actorId];
  const targetSession = session.participants[targetId];
  if (
    !actorParticipant ||
    !targetParticipant ||
    !actorSession ||
    !targetSession ||
    actorSession.kind !== "character" ||
    targetSession.kind !== "character"
  ) {
    throw new Error(
      "Secondary Damage participants must belong to the encounter and session",
    );
  }
  assertLinkedCharacter(
    encounter,
    actorId,
    request.actorCharacter,
    "Secondary Damage actor character is not linked to the participant",
  );
  assertLinkedCharacter(
    encounter,
    targetId,
    request.targetCharacter,
    "Secondary Damage target character is not linked to the participant",
  );

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Secondary Damage power was not found on the actor sheet");
  }
  const profile = getSupportedSecondaryDamageProfile(power, effectId);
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

  const targetDefense = createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: isClose ? "aparar" : "esquiva",
    session,
    participantId: targetId,
  });
  const engine = executePowerAttackWithDamageResistance(
    encounter,
    session,
    {
      use: {
        power,
        actorId,
        targetId,
        rule: { effectId, actionType: "standard" },
        modifiers: attackModifiers,
        criticalThreatMinimum: getImprovedCriticalThreatMinimum(request.actorCharacter.advantages, { powerId, effectId }),
        targetDefense,
        ...(isClose ? { checkTrait: "fighting" as const } : {}),
      },
      resistanceModifiers: [],
      criticalEffect: "increased-effect",
      targetCharacter: request.targetCharacter,
    },
    rollD20,
  );

  const encounterWithSchedule =
    engine.secondaryEffectSchedule === undefined
      ? engine.encounter
      : applyEncounterEvent(engine.encounter, {
          type: "enqueue-secondary-effect-schedules",
          schedules: [engine.secondaryEffectSchedule],
        }).state;
  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Secondary Damage target session state was lost");
  }

  return {
    encounter: encounterWithSchedule,
    session: engine.session,
    summary: {
      mode: "secondary",
      actorId,
      targetId,
      powerId,
      effectId,
      outcome: engine.attack.execution.resolution.outcome,
      attackTotal: engine.attack.execution.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: engine.attack.execution.criticalHit,
      ...(engine.resistance === null
        ? {}
        : {
            resistance: {
              outcome: engine.resistance.outcome,
              total: engine.resistance.check.total,
              difficultyClass: engine.resistance.request.difficulty.value,
              degree: engine.resistance.check.degree,
            },
          }),
      ...(engine.secondaryEffectSchedule === undefined
        ? {}
        : {
            secondaryEffect: {
              scheduleId: engine.secondaryEffectSchedule.id,
              dueTurnKey: engine.secondaryEffectSchedule.dueTurnKey,
            },
          }),
      target: {
        damage: targetState.damage,
        damageResistancePenalty: getDamageResistancePenalty(targetState),
        conditions: targetState.conditions.map((condition) => condition.label),
      },
    },
    engine: {
      ...engine,
      encounter: encounterWithSchedule,
    },
  };
}
