import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerCureUse,
  type PowerCureUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";
import {
  getTreatmentModifiers,
  hasUsableTreatmentSkill,
  type EncounterCureTargetOption,
} from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";
const ENERGIZING_MODIFIER_ID = "energizante";

export interface EncounterCureEnergizingOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
}

export interface EncounterCureEnergizingOptions {
  energizingCures: readonly EncounterCureEnergizingOption[];
  targets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureEnergizingRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterCureEnergizingSummary {
  mode: "energizing";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "success" | "failure";
  checkTotal: number;
  difficultyClass: number;
  degree: number;
  healed: number;
  actor: {
    conditions: readonly string[];
  };
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterCureEnergizingResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureEnergizingSummary;
  engine: PowerCureUseResult;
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

function getSupportedEnergizingCureProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Energizing Cure action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Energizing Cure requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Energizing Cure duration is not supported by this flow");
  }

  const appliedModifiers = power.modifiers.filter((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (
    appliedModifiers.length !== 1 ||
    appliedModifiers[0]?.modifierId !== ENERGIZING_MODIFIER_ID
  ) {
    throw new Error(
      "Energizing Cure requires exactly one Energizing modifier and no other applied modifiers",
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura Energizante";
}

function listEnergizingCurePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedEnergizingCureProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

export function listCharacterCureEnergizingOptions(
  character: Pick<CharacterDocument, "powers" | "skills">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureEnergizingOptions {
  const energizingCures = hasUsableTreatmentSkill(character)
    ? listEnergizingCurePowers(character)
        .map(({ power, profile }) => ({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: "close" as const,
        }))
        .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"))
    : [];

  return {
    energizingCures,
    targets: targets.map(({ participantId, label }) => ({
      participantId,
      label,
    })),
  };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Energizing Cure power was not found on the actor sheet");
  }
  return power;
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
    throw new Error(`Energizing Cure ${role} character is not authorized`);
  }
}

function toConditions(
  session: SessionState,
  participantId: string,
): readonly string[] {
  return (session.participants[participantId]?.conditions ?? []).map(
    (condition) => condition.conditionId,
  );
}

function createSummary(
  result: PowerCureUseResult,
  actorId: string,
  targetId: string,
): EncounterCureEnergizingSummary {
  return {
    mode: "energizing",
    actorId,
    targetId,
    powerId: result.powerId,
    effectId: result.effectId,
    outcome: result.resolution.outcome,
    checkTotal: result.resolution.total,
    difficultyClass: result.resolution.request.target.value,
    degree: result.resolution.degree,
    healed: result.healed,
    actor: { conditions: toConditions(result.session, actorId) },
    target: { conditions: toConditions(result.session, targetId) },
  };
}

export function executeCharacterCureEnergizing(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureEnergizingRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureEnergizingResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Energizing Cure actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Energizing Cure target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Energizing Cure power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Energizing Cure effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Energizing Cure actor must be the active participant");
  }

  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant || !targetParticipant) {
    throw new Error(
      "Energizing Cure participants must belong to the encounter",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Energizing Cure participants must belong to the session");
  }
  if (
    getSessionParticipantKind(session, actorId) !== "character" ||
    getSessionParticipantKind(session, targetId) !== "character"
  ) {
    throw new Error("Energizing Cure participants must be characters");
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
  const profile = getSupportedEnergizingCureProfile(power, effectId);
  const treatmentModifiers = getTreatmentModifiers(
    request.actorCharacter,
    session,
    actorId,
  );
  const engine = executePowerCureUse(
    encounter,
    session,
    {
      power,
      actorId,
      targetId,
      rule: { effectId: profile.effectId, actionType: "standard" },
      modifiers: treatmentModifiers,
    },
    rollD20,
  );

  if (engine.kind !== "rolled") {
    throw new Error("Energizing Cure requires a rolled Cure flow");
  }

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: createSummary(engine, actorId, targetId),
    engine,
  };
}
