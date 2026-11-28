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
  executePowerCureAtPerception,
  type PowerCureAtPerceptionUseResult,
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
const PERCEPTION_MODIFIER_ID = "percepcao-extra";

export interface EncounterCureAtPerceptionOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "ranged";
}

export interface EncounterCureAtPerceptionOptions {
  perceptionCures: readonly EncounterCureAtPerceptionOption[];
  targets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureAtPerceptionRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterCureAtPerceptionSummary {
  mode: "at-perception";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "success" | "failure";
  checkTotal: number;
  difficultyClass: number;
  degree: number;
  healed: number;
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterCureAtPerceptionResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureAtPerceptionSummary;
  engine: PowerCureAtPerceptionUseResult;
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

function getSupportedCureAtPerceptionProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure at perception action is not supported by this flow");
  }
  if (profile.range !== "distancia") {
    throw new Error("Cure at perception requires distance range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error(
      "Cure at perception duration is not supported by this flow",
    );
  }

  const appliedModifiers = power.modifiers.filter((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (
    appliedModifiers.length !== 1 ||
    appliedModifiers[0]?.modifierId !== PERCEPTION_MODIFIER_ID
  ) {
    throw new Error(
      "Cure at perception requires exactly one Perception modifier and no other applied modifiers",
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura Perceptiva";
}

function listPerceptionCurePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedCureAtPerceptionProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

export function listCharacterCureAtPerceptionOptions(
  character: Pick<CharacterDocument, "powers" | "skills">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureAtPerceptionOptions {
  const perceptionCures = hasUsableTreatmentSkill(character)
    ? listPerceptionCurePowers(character)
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
    perceptionCures,
    targets: targets.map(({ participantId, label }) => ({
      participantId,
      label,
    })),
  };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error(
      "Cure at perception power was not found on the actor sheet",
    );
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
    throw new Error(`Cure at perception ${role} character is not authorized`);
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
  result: PowerCureAtPerceptionUseResult,
  actorId: string,
  targetId: string,
): EncounterCureAtPerceptionSummary {
  return {
    mode: "at-perception",
    actorId,
    targetId,
    powerId: result.powerId,
    effectId: result.effectId,
    outcome: result.resolution.outcome,
    checkTotal: result.resolution.total,
    difficultyClass: result.resolution.request.target.value,
    degree: result.resolution.degree,
    healed: result.healed,
    target: { conditions: toConditions(result.session, targetId) },
  };
}

export function executeCharacterCureAtPerception(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureAtPerceptionRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureAtPerceptionResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure at perception actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure at perception target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure at perception power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure at perception effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure at perception actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Cure at perception target must be another participant");
  }

  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant || !targetParticipant) {
    throw new Error(
      "Cure at perception participants must belong to the encounter",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error(
      "Cure at perception participants must belong to the session",
    );
  }
  if (
    getSessionParticipantKind(session, actorId) !== "character" ||
    getSessionParticipantKind(session, targetId) !== "character"
  ) {
    throw new Error("Cure at perception participants must be characters");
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
  const profile = getSupportedCureAtPerceptionProfile(power, effectId);
  const treatmentModifiers = getTreatmentModifiers(
    request.actorCharacter,
    session,
    actorId,
  );
  const engine = executePowerCureAtPerception(
    encounter,
    session,
    {
      power,
      actorId,
      targetId,
      rule: { effectId: profile.effectId, actionType: "standard" },
      modifiers: treatmentModifiers,
      perception: { kind: "perception", targetPerceived: true },
    },
    rollD20,
  );

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: createSummary(engine, actorId, targetId),
    engine,
  };
}
