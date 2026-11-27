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
  executePowerCure,
  type PowerCureUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";
import {
  getTreatmentModifiers,
  type EncounterCureTargetCharacterInput,
} from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";
const RESURRECTION_MODIFIER_ID = "ressurreicao";

export interface EncounterCureResurrectionOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
  targets: readonly EncounterCureTargetCharacterInput[];
}

export interface EncounterCureResurrectionOptions {
  resurrections: readonly EncounterCureResurrectionOption[];
  targets: readonly EncounterCureTargetCharacterInput[];
}

export interface ExecuteCharacterCureResurrectionRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  minutesSinceDeath: number;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterCureResurrectionSummary {
  mode: "resurrection";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  minutesSinceDeath: number;
  outcome: "success" | "failure";
  checkTotal: number;
  difficultyClass: number;
  degree: number;
  status: "restored" | "failed";
  recovered: boolean;
  retryRequiresExtraEffort: boolean;
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterCureResurrectionResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureResurrectionSummary;
  engine: PowerCureUseResult;
}

function normalizeRequiredString(value: unknown, message: string): string {
  if (typeof value !== "string") throw new Error(message);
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

function getSupportedResurrectionProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure Resurrection action is not supported");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure Resurrection requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Cure Resurrection duration is not supported");
  }

  const appliedModifiers = power.modifiers.filter((modifier) =>
    modifierAppliesToEffect(power, effectId, modifier.modifierId),
  );
  if (
    appliedModifiers.length !== 1 ||
    appliedModifiers[0]?.modifierId !== RESURRECTION_MODIFIER_ID
  ) {
    throw new Error(
      "Cure Resurrection requires exactly the Ressurreição modifier",
    );
  }

  return profile;
}

function listResurrectionPowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedResurrectionProfile(power, effect.id),
        });
      } catch {
        // Cure variants with another modifier stay in dedicated flows.
      }
    }
  }
  return powers;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Ressurreição";
}

function hasMortoCondition(
  session: SessionState,
  participantId: string,
): boolean {
  return (
    session.participants[participantId]?.conditions.some(
      (condition) => condition.conditionId === "morto",
    ) ?? false
  );
}

function hasIncurableMortoCondition(
  session: SessionState,
  participantId: string,
): boolean {
  return (
    session.participants[participantId]?.conditions.some(
      (condition) =>
        condition.conditionId === "morto" && condition.incurable === true,
    ) ?? false
  );
}

export function listCharacterCureResurrectionOptions(
  character: Pick<CharacterDocument, "powers">,
  session: SessionState,
  targets: readonly EncounterCureTargetCharacterInput[] = [],
): EncounterCureResurrectionOptions {
  const eligibleTargets = targets.filter(
    ({ participantId }) =>
      getSessionParticipantKind(session, participantId) === "character" &&
      hasMortoCondition(session, participantId) &&
      !hasIncurableMortoCondition(session, participantId),
  );
  const resurrections = listResurrectionPowers(character)
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
      targets: eligibleTargets,
    }))
    .filter((resurrection) => resurrection.targets.length > 0)
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return { resurrections, targets: eligibleTargets };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Cure Resurrection power was not found on the actor sheet");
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
    throw new Error(`Cure Resurrection ${role} character is not authorized`);
  }
}

function getTargetConditions(
  session: SessionState,
  targetId: string,
): readonly string[] {
  const target = session.participants[targetId];
  if (!target) throw new Error("Cure Resurrection target state was lost");
  return target.conditions.map((condition) => condition.conditionId);
}

export function executeCharacterCureResurrection(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureResurrectionRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureResurrectionResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure Resurrection actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure Resurrection target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure Resurrection power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure Resurrection effect is required",
  );

  if (
    !Number.isInteger(request.minutesSinceDeath) ||
    request.minutesSinceDeath < 0
  ) {
    throw new Error(
      "Cure Resurrection minutes since death must be a non-negative integer",
    );
  }
  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure Resurrection actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Cure Resurrection requires outside help");
  }

  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant || !targetParticipant) {
    throw new Error(
      "Cure Resurrection participants must belong to the encounter",
    );
  }
  for (const participantId of [actorId, targetId]) {
    if (!session.participants[participantId]) {
      throw new Error(
        "Cure Resurrection participants must belong to the session",
      );
    }
    if (getSessionParticipantKind(session, participantId) !== "character") {
      throw new Error("Cure Resurrection participants must be characters");
    }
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

  if (!hasMortoCondition(session, targetId)) {
    throw new Error("Cure Resurrection target must have Morto");
  }
  if (hasIncurableMortoCondition(session, targetId)) {
    throw new Error("Cure Resurrection does not support an Incurable target");
  }

  const power = findPower(request.actorCharacter, powerId);
  const profile = getSupportedResurrectionProfile(power, effectId);
  if (request.minutesSinceDeath >= profile.rank) {
    throw new Error("Cure Resurrection target is outside rank window");
  }

  const engine = executePowerCure(
    encounter,
    session,
    {
      power,
      actorId,
      targetId,
      rule: { effectId: profile.effectId, actionType: "standard" },
      modifiers: getTreatmentModifiers(
        request.actorCharacter,
        session,
        actorId,
      ),
      minutesSinceDeath: request.minutesSinceDeath,
    },
    rollD20,
  );
  const resurrection = engine.resurrection;
  if (!resurrection) {
    throw new Error("Cure Resurrection engine result was incomplete");
  }

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode: "resurrection",
      actorId,
      targetId,
      powerId,
      effectId: profile.effectId,
      minutesSinceDeath: resurrection.minutesSinceDeath,
      outcome: engine.resolution.outcome,
      checkTotal: engine.resolution.total,
      difficultyClass: engine.resolution.request.target.value,
      degree: engine.resolution.degree,
      status: resurrection.status,
      recovered: resurrection.status === "restored",
      retryRequiresExtraEffort: resurrection.retryRequiresExtraEffort,
      target: { conditions: getTargetConditions(engine.session, targetId) },
    },
    engine,
  };
}
