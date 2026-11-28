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
  executePowerCureStabilizeArea,
  type PowerCureStabilizeAreaUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";
import type { EncounterCureTargetOption } from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";
const AREA_MODIFIER_ID = "area";
const STABILIZE_MODIFIER_ID = "estabilizar";

export interface EncounterCureStabilizeAreaOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
}

export interface EncounterCureStabilizeAreaOptions {
  stabilizeAreaCures: readonly EncounterCureStabilizeAreaOption[];
  stabilizeAreaTargets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureStabilizeAreaRequest {
  actorId: string;
  targetIds: readonly string[];
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface EncounterCureStabilizeAreaSummary {
  mode: "stabilize-area";
  actorId: string;
  targetIds: readonly string[];
  powerId: string;
  effectId: string;
  status: "stabilized";
  automatic: true;
  stabilized: number;
  stabilizedByTarget: Readonly<Record<string, boolean>>;
  targets: Readonly<
    Record<
      string,
      {
        conditions: readonly string[];
      }
    >
  >;
}

export interface ExecuteCharacterCureStabilizeAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureStabilizeAreaSummary;
  engine: PowerCureStabilizeAreaUseResult;
}

function normalizeRequiredString(value: unknown, message: string): string {
  if (typeof value !== "string") throw new Error(message);
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function normalizeTargetIds(targetIds: readonly string[]): string[] {
  if (!Array.isArray(targetIds) || targetIds.length === 0) {
    throw new Error("Cure Stabilize Area target ids must not be empty");
  }

  const normalized = targetIds.map((targetId) =>
    normalizeRequiredString(
      targetId,
      "Cure Stabilize Area target id is required",
    ),
  );
  if (new Set(normalized).size !== normalized.length) {
    throw new Error("Cure Stabilize Area target ids must be unique");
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

function getSupportedCureStabilizeAreaProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure Stabilize Area action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure Stabilize Area requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error(
      "Cure Stabilize Area duration is not supported by this flow",
    );
  }

  const appliedModifiers = power.modifiers.filter((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  const modifierIds = new Set(
    appliedModifiers.map((modifier) => modifier.modifierId),
  );
  if (
    appliedModifiers.length !== 2 ||
    modifierIds.size !== 2 ||
    !modifierIds.has(AREA_MODIFIER_ID) ||
    !modifierIds.has(STABILIZE_MODIFIER_ID)
  ) {
    throw new Error(
      "Cure Stabilize Area requires only the Area and Estabilizar modifiers",
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura em Área";
}

function listCureStabilizeAreaPowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedCureStabilizeAreaProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

export function listCharacterCureStabilizeAreaOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureStabilizeAreaOptions {
  const stabilizeAreaCures = listCureStabilizeAreaPowers(character)
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return {
    stabilizeAreaCures,
    stabilizeAreaTargets: targets.map(({ participantId, label }) => ({
      participantId,
      label,
    })),
  };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error(
      "Cure Stabilize Area power was not found on the actor sheet",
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
    throw new Error(`Cure Stabilize Area ${role} character is not authorized`);
  }
}

function assertMoribundTarget(session: SessionState, targetId: string): void {
  const participant = session.participants[targetId];
  if (
    !participant?.conditions.some(
      (condition) => condition.conditionId === "moribundo",
    )
  ) {
    throw new Error("Cure Stabilize Area targets must be Moribundo");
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
  result: PowerCureStabilizeAreaUseResult,
  actorId: string,
  targetIds: readonly string[],
): EncounterCureStabilizeAreaSummary {
  return {
    mode: "stabilize-area",
    actorId,
    targetIds,
    powerId: result.powerId,
    effectId: result.effectId,
    status: result.status,
    automatic: true,
    stabilized: result.stabilized,
    stabilizedByTarget: result.stabilizedByTarget,
    targets: Object.fromEntries(
      targetIds.map((targetId) => [
        targetId,
        { conditions: toConditions(result.session, targetId) },
      ]),
    ),
  };
}

export function executeCharacterCureStabilizeArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureStabilizeAreaRequest,
): ExecuteCharacterCureStabilizeAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure Stabilize Area actor is required",
  );
  const targetIds = normalizeTargetIds(request.targetIds);
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure Stabilize Area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure Stabilize Area effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure Stabilize Area actor must be the active participant");
  }

  const actorParticipant = encounter.participants[actorId];
  if (!actorParticipant) {
    throw new Error("Cure Stabilize Area actor must belong to the encounter");
  }
  if (!session.participants[actorId]) {
    throw new Error("Cure Stabilize Area actor must belong to the session");
  }
  if (getSessionParticipantKind(session, actorId) !== "character") {
    throw new Error("Cure Stabilize Area actor must be a character");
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
      throw new Error(
        "Cure Stabilize Area targets must belong to the encounter",
      );
    }
    if (!session.participants[targetId]) {
      throw new Error("Cure Stabilize Area targets must belong to the session");
    }
    if (getSessionParticipantKind(session, targetId) !== "character") {
      throw new Error("Cure Stabilize Area targets must be characters");
    }
    const targetCharacter = request.targetCharacters[targetId];
    if (!targetCharacter) {
      throw new Error("Cure Stabilize Area target character is not authorized");
    }
    assertLinkedCharacter(
      targetCharacter,
      targetParticipant,
      targetId,
      "target",
    );
    assertMoribundTarget(session, targetId);
  }

  const power = findPower(request.actorCharacter, powerId);
  const profile = getSupportedCureStabilizeAreaProfile(power, effectId);
  const engine = executePowerCureStabilizeArea(encounter, session, {
    power,
    actorId,
    targetIds,
    rule: { effectId: profile.effectId, actionType: "standard" },
  });

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: createSummary(engine, actorId, targetIds),
    engine,
  };
}
