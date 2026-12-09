import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { assertNoAttackTradeoffForProfile } from "../../session-state/domain/attack-tradeoff-stance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  createCharacterDefenseTarget,
  getCharacterSavingThrowAutomaticFailureDetails,
} from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  createAfflictionRecoverySchedule,
  createAfflictionStages,
  executePowerAttackWithAffliction,
  executeSecondaryPowerAttackWithAffliction as executeSecondaryPowerAttackAffliction,
  getPowerSavingThrowDifficulty,
  type AfflictionResistance,
  type PowerAttackWithAfflictionResult,
} from "@/modules/power-uses";
import type { D20Roller } from "@/modules/check-resolution";
import type { SessionState } from "@/modules/session-state";
import type { EncounterAfflictionAttackRange } from "./execute-character-affliction-attack";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";
const ACCURATE_MODIFIER_ID = "acurado";
const INSTANT_RECOVERY_MODIFIER_ID = "recuperacao-instantanea";
const SUPPORTED_SECONDARY_AFFLICTION_MODIFIER_IDS = new Set([
  SECONDARY_EFFECT_MODIFIER_ID,
  ACCURATE_MODIFIER_ID,
  INSTANT_RECOVERY_MODIFIER_ID,
]);

// The turn-advance boundary owns invocation timing; this alias keeps the
// canonical secondary Affliction resolver explicit at the character boundary.
export { executeSecondaryPowerAttackAffliction };

export interface EncounterAfflictionSecondaryOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterAfflictionAttackRange;
  resistance: AfflictionResistance;
}

export interface ExecuteCharacterAfflictionSecondaryRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  conditionInstanceIdPrefix: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterAfflictionSecondarySummary {
  mode: "secondary";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "hit" | "miss";
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  resistance?: {
    save: AfflictionResistance;
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  appliedStage: number | null;
  secondaryEffect?: {
    scheduleId: string;
    dueTurnKey: string;
  };
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterAfflictionSecondaryResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterAfflictionSecondarySummary;
  engine: PowerAttackWithAfflictionResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function getAttributeRank(
  character: CharacterDocument,
  attributeId: "LUT" | "DES",
): number {
  const attribute = character.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute || !Number.isInteger(attribute.value)) {
    throw new Error(`character ${attributeId} rank must be an integer`);
  }
  return attribute.value;
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getSupportedAfflictionSecondaryProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("selected power effect is not Affliction");
  }
  if (profile.action !== "padrao") {
    throw new Error("Secondary Affliction requires a standard action");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Secondary Affliction requires instant duration");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Secondary Affliction range is not supported by this flow");
  }
  if (
    countModifierApplications(
      power.modifiers,
      effectId,
      SECONDARY_EFFECT_MODIFIER_ID,
    ) < 1
  ) {
    throw new Error("Secondary Affliction requires efeito-secundario");
  }

  for (const modifier of power.modifiers) {
    if (!modifierAppliesToEffect(power, effectId, modifier.modifierId)) {
      continue;
    }
    if (!SUPPORTED_SECONDARY_AFFLICTION_MODIFIER_IDS.has(modifier.modifierId)) {
      throw new Error(
        `Secondary Affliction modifier ${modifier.modifierId} is not supported by this flow`,
      );
    }
  }

  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return (
    power.name.trim() || profile.effect.name.trim() || "Aflição Secundária"
  );
}

export function listCharacterAfflictionSecondaryOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterAfflictionSecondaryOption[] {
  const options: EncounterAfflictionSecondaryOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "aflicao") continue;
      try {
        const profile = getSupportedAfflictionSecondaryProfile(
          power,
          effect.id,
        );
        const { save } = createAfflictionStages(
          power,
          effect.id,
          "preview-target",
          "preview-secondary-affliction",
        );
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
          resistance: save,
        });
      } catch {
        // Unsupported targeting, action, and modifier combinations stay
        // unavailable until a complete flow defines their semantics.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

function assertLinkedCharacter(
  encounter: EncounterState,
  participantId: string,
  character: CharacterDocument,
  message: string,
): void {
  const participant = encounter.participants[participantId];
  if (!participant?.characterId) throw new Error(message);
  if (
    character.id !== participant.characterId ||
    character.userId !== participantId
  ) {
    throw new Error(message);
  }
}

export function executeCharacterAfflictionSecondary(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterAfflictionSecondaryRequest,
  rollD20?: D20Roller,
): ExecuteCharacterAfflictionSecondaryResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Secondary Affliction actor is required",
  );
  assertNoAttackTradeoffForProfile(session, actorId);
  const targetId = normalizeRequiredString(
    request.targetId,
    "Secondary Affliction target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Secondary Affliction power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Secondary Affliction effect is required",
  );
  const conditionInstanceIdPrefix = normalizeRequiredString(
    request.conditionInstanceIdPrefix,
    "Secondary Affliction condition prefix is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error(
      "Secondary Affliction actor must be the active participant",
    );
  }
  if (actorId === targetId) {
    throw new Error("Secondary Affliction target must be another participant");
  }
  const actorParticipant = encounter.participants[actorId];
  const targetParticipant = encounter.participants[targetId];
  const actorSession = session.participants[actorId];
  const targetSession = session.participants[targetId];
  if (
    !actorParticipant ||
    !targetParticipant ||
    !actorSession ||
    !targetSession ||
    actorSession.kind !== "character" ||
    targetSession.kind !== "character"
  ) {
    throw new Error(
      "Secondary Affliction participants must belong to the encounter and session",
    );
  }
  assertLinkedCharacter(
    encounter,
    actorId,
    request.actorCharacter,
    "Secondary Affliction actor character is not linked to the participant",
  );
  assertLinkedCharacter(
    encounter,
    targetId,
    request.targetCharacter,
    "Secondary Affliction target character is not linked to the participant",
  );

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error(
      "Secondary Affliction power was not found on the actor sheet",
    );
  }
  const profile = getSupportedAfflictionSecondaryProfile(power, effectId);
  const isClose = profile.range === "perto";
  const attackAbility = isClose ? "LUT" : "DES";
  const attackAbilityLabel = isClose ? "Luta" : "Destreza";
  const attackModifiers = [
    {
      label: attackAbilityLabel,
      value: getAttributeRank(request.actorCharacter, attackAbility),
    },
  ];
  const accurateRanks = countModifierApplications(
    power.modifiers,
    effectId,
    ACCURATE_MODIFIER_ID,
  );
  if (accurateRanks > 0) {
    attackModifiers.push({
      label: "Acurado",
      value: accurateRanks * 2,
    });
  }
  attackModifiers.push(...linkedSheetAttackModifiers({
    character: request.actorCharacter, power, effectId, range: isClose ? "perto" : "distancia",
    rank: profile.rank, permanentBase: attackModifiers, session, participantId: actorId,
  }));

  const { save, stages } = createAfflictionStages(
    power,
    effectId,
    targetId,
    conditionInstanceIdPrefix,
  );
  const automaticFailure = getCharacterSavingThrowAutomaticFailureDetails({
    attackerId: actorId,
    targetId,
    effectId,
    save,
    modifiers: [],
    difficulty: getPowerSavingThrowDifficulty(profile.rank),
    character: request.targetCharacter,
    session,
    participantId: targetId,
  });
  if (automaticFailure !== undefined) {
    throw new Error(
      "Affliction resistance with an absent ability is not supported by this encounter flow",
    );
  }

  const targetDefense = createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: isClose ? "aparar" : "esquiva",
    session,
    participantId: targetId,
  });
  const engine = executePowerAttackWithAffliction(
    encounter,
    session,
    {
      use: {
        power,
        actorId,
        targetId,
        rule: { effectId, actionType: "standard" },
        modifiers: attackModifiers,
        criticalThreatMinimum: getImprovedCriticalThreatMinimum(request.actorCharacter.advantages, { powerId, effectId }),
        targetDefense,
        ...(isClose ? { checkTrait: "fighting" as const } : {}),
      },
      resistanceModifiers: [],
      conditionInstanceIdPrefix,
      criticalEffect: "increased-effect",
      targetCharacter: request.targetCharacter,
    },
    rollD20,
  );

  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Secondary Affliction target session state was lost");
  }

  let encounterWithEffects = engine.encounter;
  const appliedStage = engine.application?.stage?.failureDegree ?? null;
  if (appliedStage !== null) {
    const recoveryDifficulty = engine.resistance?.request.difficulty;
    if (recoveryDifficulty === undefined) {
      throw new Error("Affliction recovery difficulty was not resolved");
    }
    const recoverySchedule = createAfflictionRecoverySchedule({
      power,
      actorId,
      targetId,
      effectId,
      modifiers: [],
      difficulty: recoveryDifficulty,
    });
    const instantRecovery = modifierAppliesToEffect(
      power,
      effectId,
      INSTANT_RECOVERY_MODIFIER_ID,
    );
    if (appliedStage < 3 && !instantRecovery) {
      const alreadyScheduled =
        encounterWithEffects.afflictionRecoverySchedule?.pending.some(
          (schedule) => schedule.id === recoverySchedule.id,
        ) ?? false;
      if (engine.application?.changed === true || !alreadyScheduled) {
        encounterWithEffects = applyEncounterEvent(encounterWithEffects, {
          type: "enqueue-affliction-recovery-schedules",
          schedules: [recoverySchedule],
        }).state;
      }
    } else if (appliedStage >= 3 || instantRecovery) {
      encounterWithEffects = applyEncounterEvent(encounterWithEffects, {
        type: "remove-affliction-recovery-schedules",
        scheduleIds: [recoverySchedule.id],
      }).state;
    }
  }

  if (engine.secondaryEffectSchedule !== undefined) {
    encounterWithEffects = applyEncounterEvent(encounterWithEffects, {
      type: "enqueue-secondary-effect-schedules",
      schedules: [engine.secondaryEffectSchedule],
    }).state;
  }

  return {
    encounter: encounterWithEffects,
    session: engine.session,
    summary: {
      mode: "secondary",
      actorId,
      targetId,
      powerId,
      effectId,
      outcome: engine.attack.execution.resolution.outcome,
      attackTotal: engine.attack.execution.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: engine.attack.execution.criticalHit,
      ...(engine.resistance === null
        ? {}
        : {
            resistance: {
              save: engine.resistance.request.save as AfflictionResistance,
              outcome: engine.resistance.outcome,
              total: engine.resistance.check.total,
              difficultyClass: engine.resistance.request.difficulty.value,
              degree: engine.resistance.check.degree,
            },
          }),
      appliedStage,
      ...(engine.secondaryEffectSchedule === undefined
        ? {}
        : {
            secondaryEffect: {
              scheduleId: engine.secondaryEffectSchedule.id,
              dueTurnKey: engine.secondaryEffectSchedule.dueTurnKey,
            },
          }),
      target: {
        conditions: targetState.conditions.map((condition) => condition.label),
      },
    },
    engine: {
      ...engine,
      encounter: encounterWithEffects,
    },
  };
}
