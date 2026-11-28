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
const EMPATHETIC_MODIFIER_ID = "empatico";

export interface EncounterCureEmpatheticOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
}

export interface EncounterCureEmpatheticOptions {
  empatheticCures: readonly EncounterCureEmpatheticOption[];
  targets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureEmpatheticRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterCureEmpatheticSummary {
  mode: "empathetic";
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

export interface ExecuteCharacterCureEmpatheticResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureEmpatheticSummary;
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

function getSupportedEmpatheticCureProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Empathic Cure action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Empathic Cure requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Empathic Cure duration is not supported by this flow");
  }

  const appliedModifiers = power.modifiers.filter((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (
    appliedModifiers.length !== 1 ||
    appliedModifiers[0]?.modifierId !== EMPATHETIC_MODIFIER_ID
  ) {
    throw new Error(
      "Empathic Cure requires exactly one Empathic modifier and no other applied modifiers",
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura Empática";
}

function listEmpatheticCurePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedEmpatheticCureProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

export function listCharacterCureEmpatheticOptions(
  character: Pick<CharacterDocument, "powers" | "skills">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureEmpatheticOptions {
  const empatheticCures = hasUsableTreatmentSkill(character)
    ? listEmpatheticCurePowers(character)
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
    empatheticCures,
    targets: targets.map(({ participantId, label }) => ({
      participantId,
      label,
    })),
  };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Empathic Cure power was not found on the actor sheet");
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
    throw new Error(`Empathic Cure ${role} character is not authorized`);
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
): EncounterCureEmpatheticSummary {
  return {
    mode: "empathetic",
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

export function executeCharacterCureEmpathetic(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureEmpatheticRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureEmpatheticResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Empathic Cure actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Empathic Cure target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Empathic Cure power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Empathic Cure effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Empathic Cure actor must be the active participant");
  }

  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant || !targetParticipant) {
    throw new Error("Empathic Cure participants must belong to the encounter");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Empathic Cure participants must belong to the session");
  }
  if (
    getSessionParticipantKind(session, actorId) !== "character" ||
    getSessionParticipantKind(session, targetId) !== "character"
  ) {
    throw new Error("Empathic Cure participants must be characters");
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
  const profile = getSupportedEmpatheticCureProfile(power, effectId);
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
    throw new Error("Empathic Cure requires a rolled Cure flow");
  }

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: createSummary(engine, actorId, targetId),
    engine,
  };
}
