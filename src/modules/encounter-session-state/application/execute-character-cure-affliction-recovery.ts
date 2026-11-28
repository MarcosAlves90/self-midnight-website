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
  executePowerCureAfflictionRecovery,
  type PowerCureAfflictionRecoveryResult,
} from "@/modules/power-uses";
import { getAfflictionThirdDegreeRecoveryContext } from "@/modules/power-uses/domain/execute-power-saving-affliction";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";
import type { EncounterCureTargetCharacterInput } from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";
const AFFLICTION_EFFECT_ID = "aflicao";

export interface EncounterCureAfflictionRecoverySourceOption {
  sourceParticipantId: string;
  afflictionPowerId: string;
  afflictionEffectId: string;
  label: string;
  rank: number;
  conditions: readonly string[];
}

export interface EncounterCureAfflictionRecoveryTargetOption {
  participantId: string;
  label: string;
  sources: readonly EncounterCureAfflictionRecoverySourceOption[];
}

export interface EncounterCureAfflictionRecoveryOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
  targets: readonly EncounterCureAfflictionRecoveryTargetOption[];
}

export interface ExecuteCharacterCureAfflictionRecoveryRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  afflictionSourceParticipantId: string;
  afflictionPowerId: string;
  afflictionEffectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
  afflictionSourceCharacter: CharacterDocument;
}

export interface EncounterCureAfflictionRecoverySummary {
  mode: "affliction-recovery";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  afflictionSourceParticipantId: string;
  afflictionPowerId: string;
  afflictionEffectId: string;
  outcome: "success" | "failure";
  checkTotal: number;
  difficultyClass: number;
  degree: number;
  status: "ended" | "maintained";
  recovered: boolean;
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterCureAfflictionRecoveryResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureAfflictionRecoverySummary;
  engine: PowerCureAfflictionRecoveryResult;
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

function getSupportedCureProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure Affliction Recovery action is not supported");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure Affliction Recovery requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Cure Affliction Recovery duration is not supported");
  }

  const modifier = power.modifiers.find((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (modifier) {
    throw new Error(
      `Cure Affliction Recovery modifier ${modifier.modifierId} is not supported`,
    );
  }

  return profile;
}

function listOrdinaryCurePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedCureProfile(power, effect.id),
        });
      } catch {
        // Cure variants with extras stay in their dedicated flows.
      }
    }
  }
  return powers;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Aflição";
}

function listSourceOptions(
  session: SessionState,
  targetId: string,
  sourceCharacters: Readonly<Record<string, CharacterDocument>>,
): EncounterCureAfflictionRecoverySourceOption[] {
  const sources: EncounterCureAfflictionRecoverySourceOption[] = [];

  for (const [sourceParticipantId, character] of Object.entries(
    sourceCharacters,
  )) {
    if (
      !sourceParticipantId.trim() ||
      character.userId !== sourceParticipantId ||
      getSessionParticipantKind(session, sourceParticipantId) !== "character"
    ) {
      continue;
    }

    for (const power of character.powers) {
      for (const effect of power.effects) {
        if (effect.id !== AFFLICTION_EFFECT_ID) continue;
        try {
          const context = getAfflictionThirdDegreeRecoveryContext(
            session,
            power,
            effect.id,
            targetId,
          );
          sources.push({
            sourceParticipantId,
            afflictionPowerId: power.id,
            afflictionEffectId: effect.id,
            label: getPowerLabel(power, context.effect),
            rank: context.effect.rank,
            conditions: context.conditions.map(
              (condition) => condition.conditionId,
            ),
          });
        } catch {
          // Only active third-degree source conditions are selectable.
        }
      }
    }
  }

  return sources.sort((left, right) => {
    const labelOrder = left.label.localeCompare(right.label, "pt-BR");
    if (labelOrder !== 0) return labelOrder;
    return left.sourceParticipantId.localeCompare(
      right.sourceParticipantId,
      "pt-BR",
    );
  });
}

export function listCharacterCureAfflictionRecoveryOptions(
  character: Pick<CharacterDocument, "powers">,
  session: SessionState,
  targets: readonly EncounterCureTargetCharacterInput[] = [],
  sourceCharacters: Readonly<Record<string, CharacterDocument>> = {},
): EncounterCureAfflictionRecoveryOption[] {
  return listOrdinaryCurePowers(character)
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
      targets: targets
        .filter(
          ({ participantId }) =>
            getSessionParticipantKind(session, participantId) === "character",
        )
        .map(({ participantId, label }) => ({
          participantId,
          label,
          sources: listSourceOptions(session, participantId, sourceCharacters),
        }))
        .filter((target) => target.sources.length > 0),
    }))
    .filter((cure) => cure.targets.length > 0)
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));
}

function findPower(
  character: CharacterDocument,
  powerId: string,
  message: string,
): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) throw new Error(message);
  return power;
}

function findSelectedCurePower(
  character: CharacterDocument,
  powerId: string,
  effectId: string,
): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (power) return power;

  const selectedEffectPower = character.powers.find((candidate) =>
    candidate.effects.some((effect) => effect.id === effectId),
  );
  if (selectedEffectPower) {
    // Preserve the most specific validation error when a submitted selection
    // points at a modified Cure power with a stale power id.
    getSupportedCureProfile(selectedEffectPower, effectId);
  }
  throw new Error(
    "Cure Affliction Recovery power was not found on the actor sheet",
  );
}

function assertLinkedCharacter(
  character: CharacterDocument,
  participant: { characterId?: string },
  participantId: string,
  role: "actor" | "target" | "source",
): void {
  if (
    !participant.characterId ||
    character.id !== participant.characterId ||
    character.userId !== participantId
  ) {
    throw new Error(
      `Cure Affliction Recovery ${role} character is not authorized`,
    );
  }
}

function getTargetConditions(
  session: SessionState,
  targetId: string,
): readonly string[] {
  const target = session.participants[targetId];
  if (!target)
    throw new Error("Cure Affliction Recovery target state was lost");
  return target.conditions.map((condition) => condition.conditionId);
}

export function executeCharacterCureAfflictionRecovery(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureAfflictionRecoveryRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureAfflictionRecoveryResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure Affliction Recovery actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure Affliction Recovery target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure Affliction Recovery power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure Affliction Recovery effect is required",
  );
  const sourceParticipantId = normalizeRequiredString(
    request.afflictionSourceParticipantId,
    "Cure Affliction Recovery source participant is required",
  );
  const afflictionPowerId = normalizeRequiredString(
    request.afflictionPowerId,
    "Cure Affliction Recovery Affliction power is required",
  );
  const afflictionEffectId = normalizeRequiredString(
    request.afflictionEffectId,
    "Cure Affliction Recovery Affliction effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error(
      "Cure Affliction Recovery actor must be the active participant",
    );
  }
  if (actorId === targetId) {
    throw new Error("Cure Affliction Recovery requires outside help");
  }

  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  const sourceParticipant = encounter.participants[sourceParticipantId];
  if (!actorParticipant || !targetParticipant || !sourceParticipant) {
    throw new Error(
      "Cure Affliction Recovery participants must belong to the encounter",
    );
  }
  for (const participantId of [actorId, targetId, sourceParticipantId]) {
    if (!session.participants[participantId]) {
      throw new Error(
        "Cure Affliction Recovery participants must belong to the session",
      );
    }
    if (getSessionParticipantKind(session, participantId) !== "character") {
      throw new Error(
        "Cure Affliction Recovery participants must be characters",
      );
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
  assertLinkedCharacter(
    request.afflictionSourceCharacter,
    sourceParticipant,
    sourceParticipantId,
    "source",
  );

  const curePower = findSelectedCurePower(
    request.actorCharacter,
    powerId,
    effectId,
  );
  const cureProfile = getSupportedCureProfile(curePower, effectId);
  const afflictionPower = findPower(
    request.afflictionSourceCharacter,
    afflictionPowerId,
    "Affliction source power was not found on the source sheet",
  );
  const afflictionProfile = getPowerEffectProfile(
    afflictionPower,
    afflictionEffectId,
  );
  if (afflictionProfile.effectId !== AFFLICTION_EFFECT_ID) {
    throw new Error("Cure Affliction Recovery source effect is not Affliction");
  }
  getAfflictionThirdDegreeRecoveryContext(
    session,
    afflictionPower,
    afflictionEffectId,
    targetId,
  );

  const engine = executePowerCureAfflictionRecovery(
    encounter,
    session,
    {
      power: curePower,
      actorId,
      targetId,
      rule: { effectId: cureProfile.effectId, actionType: "standard" },
      modifiers: [],
      afflictionPower,
      afflictionEffectId,
    },
    rollD20,
  );

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode: "affliction-recovery",
      actorId,
      targetId,
      powerId,
      effectId: cureProfile.effectId,
      afflictionSourceParticipantId: sourceParticipantId,
      afflictionPowerId,
      afflictionEffectId,
      outcome: engine.resolution.outcome,
      checkTotal: engine.resolution.total,
      difficultyClass: engine.resolution.request.target.value,
      degree: Math.max(0, engine.resolution.degree - 1),
      status: engine.status,
      recovered: engine.status === "ended",
      target: { conditions: getTargetConditions(engine.session, targetId) },
    },
    engine,
  };
}
