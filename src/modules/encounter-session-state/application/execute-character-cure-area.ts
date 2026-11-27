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
  executePowerCureArea,
  type PowerCureAreaUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getTreatmentModifiers,
  hasUsableTreatmentSkill,
} from "./execute-character-cure";
import type { EncounterCureTargetOption } from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";
const AREA_MODIFIER_ID = "area";

export interface EncounterCureAreaOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
}

export interface EncounterCureAreaOptions {
  areaCures: readonly EncounterCureAreaOption[];
  targets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureAreaRequest {
  actorId: string;
  targetIds: readonly string[];
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface EncounterCureAreaSummary {
  mode: "area";
  actorId: string;
  targetIds: readonly string[];
  powerId: string;
  effectId: string;
  outcome: "success" | "failure";
  checkTotal: number;
  difficultyClass: number;
  degree: number;
  healed: number;
  healedByTarget: Readonly<Record<string, number>>;
  targets: Readonly<
    Record<
      string,
      {
        conditions: readonly string[];
      }
    >
  >;
}

export interface ExecuteCharacterCureAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureAreaSummary;
  engine: PowerCureAreaUseResult;
}

function normalizeRequiredString(value: unknown, message: string): string {
  if (typeof value !== "string") throw new Error(message);
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function normalizeTargetIds(targetIds: readonly string[]): string[] {
  if (!Array.isArray(targetIds) || targetIds.length === 0) {
    throw new Error("Cure area target ids must not be empty");
  }

  const normalized = targetIds.map((targetId) =>
    normalizeRequiredString(targetId, "Cure area target id is required"),
  );
  if (new Set(normalized).size !== normalized.length) {
    throw new Error("Cure area target ids must be unique");
  }
  return normalized;
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getSupportedCureAreaProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure area action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure area requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Cure area duration is not supported by this flow");
  }

  const appliedModifiers = power.modifiers.filter((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (
    appliedModifiers.length !== 1 ||
    appliedModifiers[0]?.modifierId !== AREA_MODIFIER_ID
  ) {
    throw new Error("Cure area requires only the Area modifier");
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura em Área";
}

function listAreaCurePowers(
  character: Pick<CharacterDocument, "powers" | "skills">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  if (!hasUsableTreatmentSkill(character)) return [];

  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedCureAreaProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

export function listCharacterCureAreaOptions(
  character: Pick<CharacterDocument, "powers" | "skills">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureAreaOptions {
  const areaCures = listAreaCurePowers(character)
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return {
    areaCures,
    targets: targets.map(({ participantId, label }) => ({
      participantId,
      label,
    })),
  };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Cure area power was not found on the actor sheet");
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
    throw new Error(`Cure area ${role} character is not authorized`);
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
  result: PowerCureAreaUseResult,
  actorId: string,
  targetIds: readonly string[],
): EncounterCureAreaSummary {
  return {
    mode: "area",
    actorId,
    targetIds,
    powerId: result.powerId,
    effectId: result.effectId,
    outcome: result.resolution.outcome,
    checkTotal: result.resolution.total,
    difficultyClass: result.resolution.request.target.value,
    degree: result.resolution.degree,
    healed: result.healed,
    healedByTarget: result.healedByTarget,
    targets: Object.fromEntries(
      targetIds.map((targetId) => [
        targetId,
        { conditions: toConditions(result.session, targetId) },
      ]),
    ),
  };
}

export function executeCharacterCureArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureAreaRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure area actor is required",
  );
  const targetIds = normalizeTargetIds(request.targetIds);
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure area effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure area actor must be the active participant");
  }

  const actorParticipant = encounter.participants[actorId];
  if (!actorParticipant) {
    throw new Error("Cure area actor must belong to the encounter");
  }
  if (!session.participants[actorId]) {
    throw new Error("Cure area actor must belong to the session");
  }
  if (getSessionParticipantKind(session, actorId) !== "character") {
    throw new Error("Cure area actor must be a character");
  }
  assertLinkedCharacter(
    request.actorCharacter,
    actorParticipant,
    actorId,
    "actor",
  );

  for (const targetId of targetIds) {
    const targetParticipant = encounter.participants[targetId];
    if (!targetParticipant) {
      throw new Error("Cure area targets must belong to the encounter");
    }
    if (!session.participants[targetId]) {
      throw new Error("Cure area targets must belong to the session");
    }
    if (getSessionParticipantKind(session, targetId) !== "character") {
      throw new Error("Cure area targets must be characters");
    }
    const targetCharacter =
      targetId === actorId
        ? request.actorCharacter
        : request.targetCharacters[targetId];
    if (!targetCharacter) {
      throw new Error("Cure area target character is not authorized");
    }
    assertLinkedCharacter(
      targetCharacter,
      targetParticipant,
      targetId,
      "target",
    );
  }

  const power = findPower(request.actorCharacter, powerId);
  const profile = getSupportedCureAreaProfile(power, effectId);
  const treatmentModifiers = getTreatmentModifiers(
    request.actorCharacter,
    session,
    actorId,
  );
  const engine = executePowerCureArea(
    encounter,
    session,
    {
      power,
      actorId,
      targetIds,
      rule: { effectId: profile.effectId, actionType: "standard" },
      modifiers: treatmentModifiers,
    },
    rollD20,
  );

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: createSummary(engine, actorId, targetIds),
    engine,
  };
}
