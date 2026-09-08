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
  getPowerSavingThrowDifficulty,
  type AfflictionResistance,
  type PowerAttackWithAfflictionResult,
} from "@/modules/power-uses";
import type { SessionState } from "@/modules/session-state";
import type { D20Roller } from "@/modules/check-resolution";

const ACCURATE_MODIFIER_ID = "acurado";
const INSTANT_RECOVERY_MODIFIER_ID = "recuperacao-instantanea";
const UNSUPPORTED_AFFLICTION_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "concentracao-aflicao",
] as const;

export type EncounterAfflictionAttackRange = "close" | "ranged";

export interface EncounterAfflictionAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterAfflictionAttackRange;
  resistance: AfflictionResistance;
}

export interface ExecuteCharacterAfflictionAttackRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  conditionInstanceIdPrefix: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterAfflictionAttackSummary {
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
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterAfflictionAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterAfflictionAttackSummary;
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

function getSupportedAfflictionProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("selected power effect is not Affliction");
  }
  if (profile.action !== "padrao") {
    throw new Error("Affliction attack action is not supported by this flow");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Affliction attack duration is not supported by this flow");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Affliction attack range is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_AFFLICTION_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Affliction attack modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Aflição";
}

export function listCharacterAfflictionAttackOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterAfflictionAttackOption[] {
  const options: EncounterAfflictionAttackOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "aflicao") continue;
      try {
        const profile = getSupportedAfflictionProfile(power, effect.id);
        const { save } = createAfflictionStages(
          power,
          effect.id,
          "preview-target",
          "preview-affliction",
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
        // Variants requiring additional targeting, scheduling, or maintenance
        // stay unavailable until their complete user flow is integrated.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function executeCharacterAfflictionAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterAfflictionAttackRequest,
  rollD20?: D20Roller,
): ExecuteCharacterAfflictionAttackResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Affliction attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Affliction attack target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Affliction attack power is required",
  );
  const effectId = normalizeRequiredString(
    request.effectId,
    "Affliction attack effect is required",
  );
  const conditionInstanceIdPrefix = normalizeRequiredString(
    request.conditionInstanceIdPrefix,
    "Affliction condition prefix is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Affliction attack actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Affliction attack target must be another participant");
  }
  if (!encounter.participants[actorId] || !encounter.participants[targetId]) {
    throw new Error("Affliction attack participants must belong to the encounter");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Affliction attack participants must belong to the session");
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Affliction attack power was not found on the actor sheet");
  }
  const profile = getSupportedAfflictionProfile(power, effectId);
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

  const { save } = createAfflictionStages(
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
    throw new Error("Affliction attack target session state was lost");
  }

  let encounterWithRecovery = engine.encounter;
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
        encounterWithRecovery.afflictionRecoverySchedule?.pending.some(
          (schedule) => schedule.id === recoverySchedule.id,
        ) ?? false;
      if (engine.application?.changed === true || !alreadyScheduled) {
        encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
          type: "enqueue-affliction-recovery-schedules",
          schedules: [recoverySchedule],
        }).state;
      }
    } else if (appliedStage >= 3 || instantRecovery) {
      encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
        type: "remove-affliction-recovery-schedules",
        scheduleIds: [recoverySchedule.id],
      }).state;
    }
  }

  return {
    encounter: encounterWithRecovery,
    session: engine.session,
    summary: {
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
      target: {
        conditions: targetState.conditions.map((condition) => condition.label),
      },
    },
    engine,
  };
}
