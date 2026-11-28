import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerCureDiseasePoison,
  type PowerCureDiseasePoisonUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
  type TemporaryModifier,
} from "@/modules/session-state";
import type { EncounterCureTargetOption } from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";

export interface EncounterCureDiseasePoisonOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
}

export interface EncounterCureDiseasePoisonOptions {
  diseasePoisonCures: readonly EncounterCureDiseasePoisonOption[];
  targets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureDiseasePoisonRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterCureDiseasePoisonSummary {
  mode: "disease-poison";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "success";
  bonus: number;
  target: {
    conditions: readonly string[];
    temporaryModifiers: readonly TemporaryModifier[];
  };
}

export interface ExecuteCharacterCureDiseasePoisonResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureDiseasePoisonSummary;
  engine: PowerCureDiseasePoisonUseResult;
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

function getSupportedCureDiseasePoisonProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure disease poison action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure disease poison requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error(
      "Cure disease poison duration is not supported by this flow",
    );
  }

  const appliedModifiers = power.modifiers.filter((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (appliedModifiers.length > 0) {
    throw new Error("Cure disease poison does not support applied modifiers");
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura Preventiva";
}

function listDiseasePoisonCurePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedCureDiseasePoisonProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

export function listCharacterCureDiseasePoisonOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureDiseasePoisonOptions {
  const diseasePoisonCures = listDiseasePoisonCurePowers(character)
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return {
    diseasePoisonCures,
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
      "Cure disease poison power was not found on the actor sheet",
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
    throw new Error(`Cure disease poison ${role} character is not authorized`);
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

function toTemporaryModifiers(
  session: SessionState,
  participantId: string,
): readonly TemporaryModifier[] {
  return session.participants[participantId]?.temporaryModifiers ?? [];
}

function createSummary(
  result: PowerCureDiseasePoisonUseResult,
  actorId: string,
  targetId: string,
): EncounterCureDiseasePoisonSummary {
  return {
    mode: "disease-poison",
    actorId,
    targetId,
    powerId: result.powerId,
    effectId: result.effectId,
    outcome: "success",
    bonus: result.bonus,
    target: {
      conditions: toConditions(result.session, targetId),
      temporaryModifiers: toTemporaryModifiers(result.session, targetId),
    },
  };
}

export function executeCharacterCureDiseasePoison(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureDiseasePoisonRequest,
): ExecuteCharacterCureDiseasePoisonResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure disease poison actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure disease poison target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure disease poison power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure disease poison effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure disease poison actor must be the active participant");
  }

  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant || !targetParticipant) {
    throw new Error(
      "Cure disease poison participants must belong to the encounter",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error(
      "Cure disease poison participants must belong to the session",
    );
  }
  if (
    getSessionParticipantKind(session, actorId) !== "character" ||
    getSessionParticipantKind(session, targetId) !== "character"
  ) {
    throw new Error("Cure disease poison participants must be characters");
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
  const profile = getSupportedCureDiseasePoisonProfile(power, effectId);
  const engine = executePowerCureDiseasePoison(encounter, session, {
    power,
    actorId,
    targetId,
    rule: { effectId: profile.effectId, actionType: "standard" },
  });

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: createSummary(engine, actorId, targetId),
    engine,
  };
}
