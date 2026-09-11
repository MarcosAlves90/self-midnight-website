import type { CharacterDocument } from "@/lib/types/character";
import {
  createCharacterDefenseTarget,
  type SavingThrowKind,
} from "@/modules/combat-resolution";
import type { D20Roller } from "@/modules/check-resolution";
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
  executePowerSplitWithAfflictionOutcome,
  type AfflictionResistance,
  type PowerSplitAfflictionOutcomeUse,
} from "@/modules/power-uses";
import type { SessionState } from "@/modules/session-state";

const SPLIT_MODIFIER_ID = "dividido";
const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_SPLIT_AFFLICTION_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "concentracao",
  "concentracao-aflicao",
  "cumulativo",
  "condicao-extra",
  "grau-limitado",
  "recuperacao-instantanea",
  "sonifero",
] as const;

export type EncounterAfflictionSplitRange = "close" | "ranged";

export interface EncounterAfflictionSplitOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  splitRank: number;
  maxTargets: number;
  range: EncounterAfflictionSplitRange;
  resistance: AfflictionResistance;
}

export interface ExecuteCharacterAfflictionSplitRequest {
  actorId: string;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  powerId: string;
  effectId: string;
  conditionInstanceIdPrefix: string;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface EncounterAfflictionSplitTargetSummary {
  targetId: string;
  rank: number;
  outcome: "hit" | "miss" | "automatic-failure";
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
  automaticFailure?: {
    outcome: "failed";
    absentAbilities: readonly string[];
  };
  appliedStage: number | null;
  recoveryScheduled: boolean;
  target: {
    conditions: readonly string[];
  };
}

export interface EncounterAfflictionSplitSummary {
  mode: "split";
  actorId: string;
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  attacks: readonly EncounterAfflictionSplitTargetSummary[];
}

export interface ExecuteCharacterAfflictionSplitResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterAfflictionSplitSummary;
  engine: PowerSplitAfflictionOutcomeUse;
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
    throw new Error("character " + attributeId + " rank must be an integer");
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

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Aflição";
}

function getSupportedSplitAfflictionProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia"; splitRank: number } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("selected power effect is not Affliction");
  }
  if (profile.action !== "padrao") {
    throw new Error("Split Affliction action is not supported by this flow");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Split Affliction duration is not supported by this flow");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Split Affliction range is not supported by this flow");
  }

  const splitRank = countModifierApplications(
    power.modifiers,
    effectId,
    SPLIT_MODIFIER_ID,
  );
  if (splitRank < 1) {
    throw new Error(
      "Split Affliction requires exactly one or more Split ranks",
    );
  }
  if (splitRank > profile.rank) {
    throw new Error("Split Affliction modifier rank cannot exceed effect rank");
  }

  const unsupportedModifier = [
    ...UNSUPPORTED_SPLIT_AFFLICTION_MODIFIER_IDS,
  ].find((modifierId) => modifierAppliesToEffect(power, effectId, modifierId));
  if (unsupportedModifier !== undefined) {
    throw new Error(
      "Split Affliction modifier " +
        unsupportedModifier +
        " is not supported by this flow",
    );
  }

  for (const modifier of power.modifiers) {
    if (!modifierAppliesToEffect(power, effectId, modifier.modifierId)) {
      continue;
    }
    if (
      modifier.modifierId !== SPLIT_MODIFIER_ID &&
      modifier.modifierId !== ACCURATE_MODIFIER_ID
    ) {
      throw new Error(
        "Split Affliction modifier " +
          modifier.modifierId +
          " is not supported by this flow",
      );
    }
  }

  return {
    ...(profile as PowerEffectProfile & {
      range: "perto" | "distancia";
    }),
    splitRank,
  };
}

export function listCharacterAfflictionSplitOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterAfflictionSplitOption[] {
  const options: EncounterAfflictionSplitOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "aflicao") continue;
      try {
        const profile = getSupportedSplitAfflictionProfile(power, effect.id);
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
          splitRank: profile.splitRank,
          maxTargets: profile.splitRank + 1,
          range: profile.range === "perto" ? "close" : "ranged",
          resistance: save,
        });
      } catch {
        // Unsupported maintenance, targeting, or modifier variants stay hidden.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function executeCharacterAfflictionSplit(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterAfflictionSplitRequest,
  rollD20?: D20Roller,
): ExecuteCharacterAfflictionSplitResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Split Affliction actor is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Split Affliction power is required",
  );
  const effectId = normalizeRequiredString(
    request.effectId,
    "Split Affliction effect is required",
  );
  const conditionInstanceIdPrefix = normalizeRequiredString(
    request.conditionInstanceIdPrefix,
    "Split Affliction condition prefix is required",
  );

  if (!Array.isArray(request.targetIds) || request.targetIds.length < 2) {
    throw new Error("Split Affliction requires at least two targets");
  }
  if (
    !Array.isArray(request.targetRanks) ||
    request.targetRanks.length !== request.targetIds.length
  ) {
    throw new Error("Split Affliction target ranks must match target count");
  }
  const targetIds = request.targetIds.map((targetId) =>
    normalizeRequiredString(targetId, "Split Affliction target is required"),
  );
  if (new Set(targetIds).size !== targetIds.length) {
    throw new Error("Split Affliction target ids must be unique");
  }
  if (targetIds.includes(actorId)) {
    throw new Error("Split Affliction target must be another participant");
  }
  if (request.targetRanks.some((rank) => !Number.isInteger(rank) || rank < 1)) {
    throw new Error("Split Affliction target ranks must be positive integers");
  }

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Split Affliction actor must be the active participant");
  }
  const actorParticipant = encounter.participants[actorId];
  if (!actorParticipant || !session.participants[actorId]) {
    throw new Error(
      "Split Affliction actor must belong to the encounter and session",
    );
  }
  if (actorParticipant.characterId !== request.actorCharacter.id) {
    throw new Error("Split Affliction actor character is not linked");
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Split Affliction power was not found on the actor sheet");
  }
  const profile = getSupportedSplitAfflictionProfile(power, effectId);
  if (targetIds.length > profile.splitRank + 1) {
    throw new Error("Split Affliction target count exceeds split capacity");
  }
  const allocatedRanks = request.targetRanks.reduce(
    (total, rank) => total + rank,
    0,
  );
  if (allocatedRanks !== profile.rank) {
    throw new Error("Split Affliction target ranks must equal effect rank");
  }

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

  if (
    !request.targetCharacters ||
    typeof request.targetCharacters !== "object"
  ) {
    throw new Error("Split Affliction target characters are required");
  }
  const targets = targetIds.map((targetId, index) => {
    const participant = encounter.participants[targetId];
    const targetSession = session.participants[targetId];
    const targetCharacter = request.targetCharacters[targetId];
    if (!participant || !targetSession) {
      throw new Error(
        "Split Affliction targets must belong to the encounter and session",
      );
    }
    if (!participant.characterId || targetSession.kind !== "character") {
      throw new Error("Split Affliction targets must be characters");
    }
    if (!targetCharacter) {
      throw new Error(
        "Split Affliction target character " + targetId + " is required",
      );
    }
    if (participant.characterId !== targetCharacter.id) {
      throw new Error(
        "Split Affliction target character " + targetId + " is not linked",
      );
    }

    return {
      targetId,
      rank: request.targetRanks[index],
      targetDefense: createCharacterDefenseTarget({
        character: targetCharacter,
        defense: isClose ? "aparar" : "esquiva",
        session,
        participantId: targetId,
      }),
      resistanceModifiers: [],
      conditionInstanceIdPrefix:
        conditionInstanceIdPrefix + ":" + (index + 1) + ":" + targetId,
      targetCharacter,
    };
  });

  const outcome = executePowerSplitWithAfflictionOutcome(
    encounter,
    session,
    {
      power,
      actorId,
      rule: { effectId, actionType: "standard" },
      modifiers: attackModifiers,
      targets,
      ...(isClose ? { checkTrait: "fighting" as const } : {}),
    },
    rollD20,
  );
  if (outcome.kind !== "resolved") {
    throw new Error("Split Affliction outcome was not resolved");
  }

  const engine = outcome.use;
  let encounterWithRecovery = engine.encounter;
  const summaries: EncounterAfflictionSplitTargetSummary[] = [];

  for (const [index, attack] of engine.attacks.entries()) {
    const targetId = targetIds[index];
    const targetDefense = targets[index].targetDefense;
    const targetState = engine.session.participants[targetId];
    if (!targetState) {
      throw new Error("Split Affliction target session state was lost");
    }

    const common = {
      targetId,
      rank: attack.rank,
      attackTotal: attack.attack.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: attack.attack.criticalHit,
      appliedStage: null as number | null,
      recoveryScheduled: false,
      target: {
        conditions: targetState.conditions.map((condition) => condition.label),
      },
    };

    if (attack.kind === "automatic-failure") {
      summaries.push({
        ...common,
        outcome: "automatic-failure",
        automaticFailure: {
          outcome: attack.outcome,
          absentAbilities: attack.absentAbilities,
        },
      });
      continue;
    }

    const attackOutcome = attack.attack.resolution.outcome;
    if (attackOutcome === "miss") {
      summaries.push({ ...common, outcome: "miss" });
      continue;
    }

    const appliedStage = attack.application?.stage?.failureDegree ?? null;
    let recoveryScheduled = false;
    if (appliedStage !== null) {
      const recoveryDifficulty = attack.resistance?.request.difficulty;
      if (recoveryDifficulty === undefined) {
        throw new Error(
          "Split Affliction recovery difficulty was not resolved",
        );
      }
      const recoverySchedule = createAfflictionRecoverySchedule({
        power,
        actorId,
        targetId,
        effectId,
        modifiers: [],
        difficulty: recoveryDifficulty,
      });
      const alreadyScheduled =
        encounterWithRecovery.afflictionRecoverySchedule?.pending.some(
          (schedule) => schedule.id === recoverySchedule.id,
        ) ?? false;
      if (
        appliedStage < 3 &&
        (attack.application?.changed === true || !alreadyScheduled)
      ) {
        encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
          type: "enqueue-affliction-recovery-schedules",
          schedules: [recoverySchedule],
        }).state;
        recoveryScheduled = true;
      } else if (appliedStage >= 3) {
        encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
          type: "remove-affliction-recovery-schedules",
          scheduleIds: [recoverySchedule.id],
        }).state;
      } else {
        recoveryScheduled = alreadyScheduled;
      }
    }

    summaries.push({
      ...common,
      outcome: "hit",
      resistance:
        attack.resistance === null
          ? undefined
          : {
              save: attack.resistance.request.save as AfflictionResistance,
              outcome: attack.resistance.outcome,
              total: attack.resistance.check.total,
              difficultyClass: attack.resistance.request.difficulty.value,
              degree: attack.resistance.check.degree,
            },
      appliedStage,
      recoveryScheduled,
    });
  }

  return {
    encounter: encounterWithRecovery,
    session: engine.session,
    summary: {
      mode: "split",
      actorId,
      powerId,
      effectId,
      targetIds,
      targetRanks: [...request.targetRanks],
      attacks: summaries,
    },
    engine,
  };
}
