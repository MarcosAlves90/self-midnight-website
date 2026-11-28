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
  executePowerCureStabilize,
  type PowerCureStabilizeUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";
import type { EncounterCureTargetOption } from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";
const STABILIZE_MODIFIER_ID = "estabilizar";

export interface EncounterCureStabilizeOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
}

export interface EncounterCureStabilizeOptions {
  stabilizations: readonly EncounterCureStabilizeOption[];
  targets: readonly EncounterCureTargetOption[];
}

export interface ExecuteCharacterCureStabilizeRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
}

export interface EncounterCureStabilizeSummary {
  mode: "stabilize";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  status: "stabilized";
  automatic: true;
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterCureStabilizeResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureStabilizeSummary;
  engine: PowerCureStabilizeUseResult;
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

function getSupportedStabilizeProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure Stabilize action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure Stabilize requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Cure Stabilize duration is not supported by this flow");
  }
  if (!modifierAppliesToEffect(power, effectId, STABILIZE_MODIFIER_ID)) {
    throw new Error("Cure Stabilize requires Estabilizar modifier");
  }

  const unsupportedModifier = power.modifiers.find(
    (modifier) =>
      modifier.modifierId !== STABILIZE_MODIFIER_ID &&
      modifierAppliesToEffect(power, effectId, modifier.modifierId),
  );
  if (unsupportedModifier) {
    throw new Error(
      `Cure Stabilize modifier ${unsupportedModifier.modifierId} is not supported by this flow`,
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return (
    power.name.trim() || profile.effect.name.trim() || "Cura Estabilizadora"
  );
}

function listOrdinaryStabilizePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedStabilizeProfile(power, effect.id),
        });
      } catch {
        // Other Cure variants stay in dedicated flows until their semantics are
        // exposed at the encounter boundary.
      }
    }
  }
  return powers;
}

export function listCharacterCureStabilizeOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterCureTargetOption[] = [],
): EncounterCureStabilizeOptions {
  const stabilizations = listOrdinaryStabilizePowers(character)
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return { stabilizations, targets };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Cure Stabilize power was not found on the actor sheet");
  }
  return power;
}

export function executeCharacterCureStabilize(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureStabilizeRequest,
): ExecuteCharacterCureStabilizeResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure Stabilize actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure Stabilize target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure Stabilize power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure Stabilize effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure Stabilize actor must be the active participant");
  }
  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant?.characterId || !targetParticipant?.characterId) {
    throw new Error("Cure Stabilize participants must have linked characters");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Cure Stabilize participants must belong to the session");
  }
  if (
    getSessionParticipantKind(session, actorId) !== "character" ||
    getSessionParticipantKind(session, targetId) !== "character"
  ) {
    throw new Error("Cure Stabilize participants must be characters");
  }
  if (
    request.actorCharacter.id !== actorParticipant.characterId ||
    request.actorCharacter.userId !== actorId
  ) {
    throw new Error("Cure Stabilize actor character is not authorized");
  }

  const power = findPower(request.actorCharacter, powerId);
  const profile = getSupportedStabilizeProfile(power, effectId);
  const engine = executePowerCureStabilize(encounter, session, {
    power,
    actorId,
    targetId,
    rule: { effectId: profile.effectId, actionType: "standard" },
  });
  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Cure Stabilize target session state was lost");
  }

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode: "stabilize",
      actorId,
      targetId,
      powerId,
      effectId: profile.effectId,
      status: engine.status,
      automatic: true,
      target: {
        conditions: targetState.conditions.map(
          (condition) => condition.conditionId,
        ),
      },
    },
    engine,
  };
}
