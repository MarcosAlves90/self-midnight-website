import { collectSessionAttackAbilityModifiers } from "@/modules/session-state/domain/session-attack-modifiers";
import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import type { D20Roller } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerCureAtDistance,
  type PowerCureAtDistanceUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";
import {
  hasUsableTreatmentSkill,
  getTreatmentModifiers,
  type EncounterCureTargetOption,
} from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";

export interface EncounterCureAtDistanceOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "ranged";
}

export interface EncounterCureAtDistanceOptions {
  distanceCures: readonly EncounterCureAtDistanceOption[];
  targets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureAtDistanceRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterCureAtDistanceSummary {
  mode: "at-distance";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  touch: {
    outcome: "hit" | "miss";
    attackTotal: number;
    defenseClass: number;
  };
  cure: {
    outcome: "success" | "failure";
    checkTotal: number;
    difficultyClass: number;
    degree: number;
    healed: number;
  } | null;
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterCureAtDistanceResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureAtDistanceSummary;
  engine: PowerCureAtDistanceUseResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getSupportedCureAtDistanceProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure at distance action is not supported by this flow");
  }
  if (profile.range !== "distancia") {
    throw new Error("Cure at distance requires distance range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Cure at distance duration is not supported by this flow");
  }

  const modifier = power.modifiers.find((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (modifier) {
    throw new Error(
      `Cure at distance modifier ${modifier.modifierId} is not supported by this flow`,
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura à distância";
}

function listDistanceCurePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedCureAtDistanceProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

export function listCharacterCureAtDistanceOptions(
  character: Pick<CharacterDocument, "powers" | "skills">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureAtDistanceOptions {
  const distanceCures = hasUsableTreatmentSkill(character)
    ? listDistanceCurePowers(character)
        .map(({ power, profile }) => ({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: "ranged" as const,
        }))
        .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"))
    : [];

  return {
    distanceCures,
    targets: targets.map(({ participantId, label }) => ({
      participantId,
      label,
    })),
  };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Cure at distance power was not found on the actor sheet");
  }
  return power;
}

function getAttributeRank(
  character: CharacterDocument,
  attributeId: "DES",
): number {
  const attribute = character.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute || !Number.isInteger(attribute.value)) {
    throw new Error(`character ${attributeId} rank must be an integer`);
  }
  return attribute.value;
}

function assertLinkedCharacter(
  character: CharacterDocument,
  participant: { characterId?: string },
  participantId: string,
  role: "actor" | "target",
): void {
  if (
    !participant.characterId ||
    character.id !== participant.characterId ||
    character.userId !== participantId
  ) {
    throw new Error(`Cure at distance ${role} character is not authorized`);
  }
}

function toTargetConditions(
  session: SessionState,
  targetId: string,
): readonly string[] {
  return (session.participants[targetId]?.conditions ?? []).map(
    (condition) => condition.conditionId,
  );
}

function createSummary(
  result: PowerCureAtDistanceUseResult,
  targetId: string,
): EncounterCureAtDistanceSummary {
  if (result.touch.kind !== "attack") {
    throw new Error("Cure at distance requires an attack touch result");
  }

  return {
    mode: "at-distance",
    actorId: result.request.actorId,
    targetId,
    powerId: result.powerId,
    effectId: result.effectId,
    touch: {
      outcome: result.touch.resolution.outcome,
      attackTotal: result.touch.resolution.check.total,
      defenseClass: result.touch.resolution.request.targetDefense.value,
    },
    cure:
      result.cure === null
        ? null
        : {
            outcome: result.cure.resolution.outcome,
            checkTotal: result.cure.resolution.total,
            difficultyClass: result.cure.resolution.request.target.value,
            degree: result.cure.resolution.degree,
            healed: result.cure.healed,
          },
    target: { conditions: toTargetConditions(result.session, targetId) },
  };
}

export function executeCharacterCureAtDistance(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureAtDistanceRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureAtDistanceResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure at distance actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure at distance target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure at distance power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure at distance effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure at distance actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Cure at distance target must be another participant");
  }

  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant || !targetParticipant) {
    throw new Error(
      "Cure at distance participants must belong to the encounter",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Cure at distance participants must belong to the session");
  }
  if (
    getSessionParticipantKind(session, actorId) !== "character" ||
    getSessionParticipantKind(session, targetId) !== "character"
  ) {
    throw new Error("Cure at distance participants must be characters");
  }
  assertLinkedCharacter(
    request.actorCharacter,
    actorParticipant,
    actorId,
    "actor",
  );
  assertLinkedCharacter(
    request.targetCharacter,
    targetParticipant,
    targetId,
    "target",
  );

  const power = findPower(request.actorCharacter, powerId);
  const profile = getSupportedCureAtDistanceProfile(power, effectId);
  const attackModifiers = [{ label: "Destreza", value: getAttributeRank(request.actorCharacter, "DES") }];
  attackModifiers.push(...linkedSheetAttackModifiers({
    character: request.actorCharacter, power, effectId, range: "distancia", rank: profile.rank,
    permanentBase: attackModifiers, session, participantId: actorId,
  }));
  const treatmentModifiers = getTreatmentModifiers(
    request.actorCharacter,
    session,
    actorId,
  );
  const targetDefense = createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: "esquiva",
    session,
    participantId: targetId,
  });
  const engine = executePowerCureAtDistance(
    encounter,
    session,
    {
      power,
      actorId,
      targetId,
      rule: { effectId: profile.effectId, actionType: "standard" },
      modifiers: treatmentModifiers,
      touch: {
        kind: "attack",
        targetDefense,
        modifiers: [
          ...attackModifiers,
          ...collectSessionAttackAbilityModifiers(session, { attackerId: actorId, range: "ranged" }),
        ],
      },
    },
    rollD20,
  );

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: createSummary(engine, targetId),
    engine,
  };
}
