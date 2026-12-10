import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  matchesPowerDescriptors,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerCureRestorative,
  type PowerCureRestorativeUseResult,
} from "@/modules/power-uses";
import {
  getSessionParticipantKind,
  type SessionState,
  type WeakenedTrait,
} from "@/modules/session-state";
import type { EncounterCureTargetOption } from "./execute-character-cure";

const CURE_EFFECT_ID = "cura";
const RESTORATIVE_MODIFIER_ID = "restaurativo";
const PERSISTENT_MODIFIER_ID = "persistente";

type EncounterCureRestorativeMode = "restorative" | "restorative-persistent";

interface EncounterCureRestorativeExecutionOptions {
  mode: EncounterCureRestorativeMode;
}

export interface EncounterCureRestorativeTraitOption {
  traitId: string;
  label: string;
  points: number;
  maximum: number;
  descriptors: readonly string[];
}

export interface EncounterCureRestorativeTargetOption extends EncounterCureTargetOption {
  traits: readonly EncounterCureRestorativeTraitOption[];
}

export interface EncounterCureRestorativeOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
  targets: readonly EncounterCureRestorativeTargetOption[];
}

export interface EncounterCureRestorativeOptions {
  restorations: readonly EncounterCureRestorativeOption[];
}

export type EncounterCureRestorativePersistentOptions =
  EncounterCureRestorativeOptions;

export interface EncounterCureRestorativeTargetInput extends EncounterCureTargetOption {
  weakenedTraits: readonly WeakenedTrait[];
}

export interface ExecuteCharacterCureRestorativeRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  traitId: string;
  actorCharacter: CharacterDocument;
}

export type ExecuteCharacterCureRestorativePersistentRequest =
  ExecuteCharacterCureRestorativeRequest;

export interface EncounterCureRestorativeSummary {
  mode: EncounterCureRestorativeMode;
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  traitId: string;
  status: "restored";
  automatic: true;
  restoredPoints: number;
  remainingPoints: number;
  target: {
    conditions: readonly string[];
    weakenedTraits: readonly {
      traitId: string;
      points: number;
      maximum: number;
    }[];
  };
}

export interface ExecuteCharacterCureRestorativeResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureRestorativeSummary;
  engine: PowerCureRestorativeUseResult;
}

export type ExecuteCharacterCureRestorativePersistentResult =
  ExecuteCharacterCureRestorativeResult;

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

function getSupportedRestorativeProfile(
  power: Power,
  effectId: string,
  mode: EncounterCureRestorativeMode,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure Restorative action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure Restorative requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Cure Restorative duration is not supported by this flow");
  }
  if (!modifierAppliesToEffect(power, effectId, RESTORATIVE_MODIFIER_ID)) {
    throw new Error("Cure Restorative requires Restaurativo modifier");
  }

  if (
    mode === "restorative-persistent" &&
    !modifierAppliesToEffect(power, effectId, PERSISTENT_MODIFIER_ID)
  ) {
    throw new Error(
      "Cure Restorative Persistent requires Persistente modifier",
    );
  }

  const allowedModifierIds = new Set(
    mode === "restorative-persistent"
      ? [RESTORATIVE_MODIFIER_ID, PERSISTENT_MODIFIER_ID]
      : [RESTORATIVE_MODIFIER_ID],
  );

  const unsupportedModifier = power.modifiers.find(
    (modifier) =>
      !allowedModifierIds.has(modifier.modifierId) &&
      modifierAppliesToEffect(power, effectId, modifier.modifierId),
  );
  if (unsupportedModifier) {
    throw new Error(
      `Cure Restorative modifier ${unsupportedModifier.modifierId} is not supported by this flow`,
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura Restauradora";
}

function getTraitLabel(traitId: string): string {
  const labels: Record<string, string> = {
    agi: "Agilidade",
    agilidade: "Agilidade",
    des: "Destreza",
    destreza: "Destreza",
    for: "Força",
    forca: "Força",
    int: "Intelecto",
    intelecto: "Intelecto",
    lut: "Luta",
    luta: "Luta",
    pre: "Presença",
    presenca: "Presença",
    vig: "Vigor",
    vigor: "Vigor",
  };
  return labels[traitId.toLocaleLowerCase("pt-BR")] ?? traitId;
}

function listRestorableTraits(
  power: Power,
  target: EncounterCureRestorativeTargetInput,
  allowIncurable: boolean,
): EncounterCureRestorativeTraitOption[] {
  return target.weakenedTraits
    .filter(
      (trait) =>
        trait.participantId === target.participantId &&
        Number.isInteger(trait.points) &&
        trait.points > 0 &&
        (allowIncurable || trait.incurable !== true) &&
        matchesPowerDescriptors(getEffectDescriptors(power, "cura"), trait.descriptors),
    )
    .map((trait) => ({
      traitId: trait.traitId,
      label: getTraitLabel(trait.traitId),
      points: trait.points,
      maximum: trait.maximum,
      descriptors: trait.descriptors ?? [],
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));
}

function listRestorativePowers(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterCureRestorativeTargetInput[],
  mode: EncounterCureRestorativeMode,
): Array<{
  power: Power;
  profile: PowerEffectProfile;
  targets: EncounterCureRestorativeTargetOption[];
}> {
  const powers: Array<{
    power: Power;
    profile: PowerEffectProfile;
    targets: EncounterCureRestorativeTargetOption[];
  }> = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        const profile = getSupportedRestorativeProfile(power, effect.id, mode);
        const eligibleTargets = targets.flatMap((target) => {
          if (target.participantId.trim() === "") return [];
          const traits = listRestorableTraits(
            power,
            target,
            mode === "restorative-persistent",
          );
          return traits.length > 0
            ? [
                {
                  participantId: target.participantId,
                  label: target.label,
                  traits,
                },
              ]
            : [];
        });
        if (eligibleTargets.length > 0) {
          powers.push({ power, profile, targets: eligibleTargets });
        }
      } catch {
        // Other Cure variants remain unavailable until their own boundary is
        // specified and validated.
      }
    }
  }

  return powers;
}

export function listCharacterCureRestorativeOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterCureRestorativeTargetInput[] = [],
): EncounterCureRestorativeOptions {
  const restorations = listRestorativePowers(character, targets, "restorative")
    .map(({ power, profile, targets: eligibleTargets }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
      targets: eligibleTargets,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return { restorations };
}

export function listCharacterCureRestorativePersistentOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterCureRestorativeTargetInput[] = [],
): EncounterCureRestorativePersistentOptions {
  const restorations = listRestorativePowers(
    character,
    targets,
    "restorative-persistent",
  )
    .map(({ power, profile, targets: eligibleTargets }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "close" as const,
      targets: eligibleTargets,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return { restorations };
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Cure Restorative power was not found on the actor sheet");
  }
  return power;
}

function assertEligibleTrait(
  power: Power,
  targetId: string,
  traitId: string,
  session: SessionState,
  allowIncurable: boolean,
): void {
  const trait = session.participants[targetId]?.weakenedTraits?.find(
    (candidate) => candidate.traitId === traitId,
  );
  if (!trait) {
    throw new Error("Cure Restorative target has no weakened trait");
  }
  if (trait.participantId !== targetId || trait.points <= 0) {
    throw new Error("Cure Restorative target weakened trait is not restorable");
  }
  if (trait.incurable === true && !allowIncurable) {
    throw new Error(
      "Cure Restorative requires Persistente for incurable trait",
    );
  }
  if (!matchesPowerDescriptors(getEffectDescriptors(power, "cura"), trait.descriptors)) {
    throw new Error("Cure Restorative descriptors do not match");
  }
}

function executeCharacterCureRestorativeInternal(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureRestorativeRequest,
  options: EncounterCureRestorativeExecutionOptions,
): ExecuteCharacterCureRestorativeResult {
  const { mode } = options;
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure Restorative actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure Restorative target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure Restorative power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure Restorative effect is required",
  );
  const traitId = normalizeRequiredString(
    request.traitId,
    "Cure Restorative trait is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure Restorative actor must be the active participant");
  }
  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  if (!actorParticipant?.characterId || !targetParticipant?.characterId) {
    throw new Error(
      "Cure Restorative participants must have linked characters",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Cure Restorative participants must belong to the session");
  }
  if (
    getSessionParticipantKind(session, actorId) !== "character" ||
    getSessionParticipantKind(session, targetId) !== "character"
  ) {
    throw new Error("Cure Restorative participants must be characters");
  }
  if (
    request.actorCharacter.id !== actorParticipant.characterId ||
    request.actorCharacter.userId !== actorId
  ) {
    throw new Error("Cure Restorative actor character is not authorized");
  }

  const power = findPower(request.actorCharacter, powerId);
  const profile = getSupportedRestorativeProfile(power, effectId, mode);
  assertEligibleTrait(
    power,
    targetId,
    traitId,
    session,
    mode === "restorative-persistent",
  );
  const engine = executePowerCureRestorative(encounter, session, {
    power,
    actorId,
    targetId,
    traitId,
    rule: { effectId: profile.effectId, actionType: "standard" },
  });
  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Cure Restorative target session state was lost");
  }

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode,
      actorId,
      targetId,
      powerId,
      effectId: profile.effectId,
      traitId,
      status: engine.status,
      automatic: true,
      restoredPoints: engine.restoredPoints,
      remainingPoints: engine.remainingPoints,
      target: {
        conditions: targetState.conditions.map(
          (condition) => condition.conditionId,
        ),
        weakenedTraits: (targetState.weakenedTraits ?? []).map((trait) => ({
          traitId: trait.traitId,
          points: trait.points,
          maximum: trait.maximum,
        })),
      },
    },
    engine,
  };
}

export function executeCharacterCureRestorative(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureRestorativeRequest,
): ExecuteCharacterCureRestorativeResult {
  return executeCharacterCureRestorativeInternal(encounter, session, request, {
    mode: "restorative",
  });
}

export function executeCharacterCureRestorativePersistent(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureRestorativePersistentRequest,
): ExecuteCharacterCureRestorativePersistentResult {
  return executeCharacterCureRestorativeInternal(encounter, session, request, {
    mode: "restorative-persistent",
  });
}
