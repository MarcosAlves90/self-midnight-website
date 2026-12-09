import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { collectSessionSharedAttackModifiers, collectSessionTargetProneModifiers } from "@/modules/session-state/domain/session-attack-modifiers";
import { countAttackConcentrationApplications, INCREASED_DURATION_MODIFIER_ID } from "@/modules/power-uses/domain/attack-concentration-profile";
import { registerAfflictionConcentrationHits } from "./register-affliction-concentration-hits";
import { assertNoAttackTradeoffForProfile } from "../../session-state/domain/attack-tradeoff-stance";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveSplitAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "@/modules/advantages";
import {
  createCharacterDefenseTarget,
  type SavingThrowKind,
} from "@/modules/combat-resolution";
import type { CheckModifier, D20Roller } from "@/modules/check-resolution";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";
import {
  applyEncounterEvent,
  declarePowerAttackManeuver,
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
import {
  assertSessionAttackAllowed,
  collectSessionConditionModifiers,
  collectTemporaryModifiers,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";

const SPLIT_MODIFIER_ID = "dividido";
const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_SPLIT_AFFLICTION_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "concentracao",
  "cumulativo",
  "condicao-extra",
  "grau-limitado",
  "recuperacao-instantanea",
  "sonifero",
] as const;

function collectTemporaryAttackModifiers(
  session: SessionState,
  actorId: string,
  targetId: string,
  checkTrait?: "fighting",
): readonly CheckModifier[] {
  const modifiers = collectTemporaryModifiers(
    session,
    actorId,
    "ataque",
    undefined,
    [targetId],
    checkTrait,
  );
  const actorConditionModifiers = collectSessionConditionModifiers(
    session.participants[actorId]?.conditions ?? [],
    "ataque",
    checkTrait,
  );
  return modifiers.slice(0, modifiers.length - actorConditionModifiers.length);
}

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
  powerAttackPenalty?: number;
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
  powerAttackPenalty: number;
  effectiveAfflictionRank: number;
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
  const concentrationCount = countAttackConcentrationApplications(power, effectId);
  if (concentrationCount > 1) throw new Error("Configure somente um extra de Concentração.");
  if (profile.duration !== "instantaneo" && !(concentrationCount === 1 && profile.duration === "concentracao")) {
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
      modifier.modifierId !== ACCURATE_MODIFIER_ID &&
      modifier.modifierId !== "concentracao-aflicao" &&
      modifier.modifierId !== INCREASED_DURATION_MODIFIER_ID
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
  assertNoAttackTradeoffForProfile(session, actorId);
  const powerId = normalizeRequiredString(
    request.powerId,
    "Split Affliction power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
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
  const isClose = profile.range === "perto";
  assertSessionAttackAllowed(session, actorId, isClose ? "close" : "ranged");
  const attackAbility = isClose ? "LUT" : "DES";
  const attackAbilityLabel = isClose ? "Luta" : "Destreza";
  const attackModifiers: CheckModifier[] = [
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

  if (
    !request.targetCharacters ||
    typeof request.targetCharacters !== "object"
  ) {
    throw new Error("Split Affliction target characters are required");
  }
  const targetEntries = targetIds.map((targetId) => {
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
    return { targetId, targetCharacter };
  });

  let activePowerAttackPenalty: number | undefined;
  if (
    Object.prototype.hasOwnProperty.call(
      actorParticipant,
      "powerAttackManeuver",
    )
  ) {
    const maneuver: unknown = actorParticipant.powerAttackManeuver;
    if (
      typeof maneuver !== "object" ||
      maneuver === null ||
      Array.isArray(maneuver) ||
      Object.keys(maneuver).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(maneuver, "penalty")
    ) {
      throw new Error("Power Attack maneuver is invalid");
    }
    const penalty = (maneuver as { penalty: unknown }).penalty;
    if (
      !Number.isInteger(penalty) ||
      (penalty as number) < 1 ||
      (penalty as number) > 5
    ) {
      throw new Error("Power Attack maneuver penalty is invalid");
    }
    activePowerAttackPenalty = penalty as number;
  }
  if (
    request.powerAttackPenalty !== undefined &&
    (!Number.isInteger(request.powerAttackPenalty) ||
      request.powerAttackPenalty < 0 ||
      request.powerAttackPenalty > 5)
  ) {
    throw new Error("Power Attack penalty must be an integer between 0 and 5");
  }
  if (
    activePowerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== activePowerAttackPenalty
  ) {
    throw new Error("Power Attack cannot be changed before the next turn");
  }

  const firstTargetId = targetIds[0];
  if (firstTargetId === undefined) {
    throw new Error("Split Affliction requires at least two targets");
  }
  const checkTrait = isClose ? "fighting" : undefined;
  const sessionModifiers = collectSessionSharedAttackModifiers(withGrabCheckConditions(encounter, session, actorId, "ataque", isClose ? "fighting" : undefined), {
    attackerId: actorId,
    range: isClose ? "close" : "ranged",
    ...(checkTrait === undefined ? {} : { checkTrait }),
  });
  const temporaryModifiers = collectTemporaryAttackModifiers(
    session,
    actorId,
    firstTargetId,
    checkTrait,
  );
  const consumedModifiers = consumeTemporaryModifiersForCheck(
    session,
    actorId,
    "ataque",
    [firstTargetId],
  );
  const sessionAfterAttackModifiers = consumedModifiers.state;
  const attackModifierEvents: SessionEvent[] = [...consumedModifiers.events];
  attackModifiers.push(...sessionModifiers, ...temporaryModifiers);
  const tradeoff = resolvePowerAttackTradeoff({
    attackBonus: attackModifiers.reduce(
      (total, modifier) => total + modifier.value,
      0,
    ),
    effectRank: profile.rank,
    hasPowerAttack: hasPowerAttackAdvantage(request.actorCharacter.advantages),
    selectedPenalty:
      activePowerAttackPenalty ?? request.powerAttackPenalty ?? 0,
  });
  const maxTargets = Math.min(profile.splitRank + 1, tradeoff.effectRank);
  if (targetIds.length > maxTargets) {
    throw new Error(
      "Split Affliction target count exceeds effective rank/capacity",
    );
  }
  const allocatedRanks = request.targetRanks.reduce(
    (total, rank) => total + rank,
    0,
  );
  if (allocatedRanks !== tradeoff.effectRank) {
    throw new Error(
      "Split Affliction target ranks must equal effect rank after Power Attack",
    );
  }

  const attackEncounter =
    activePowerAttackPenalty === undefined && tradeoff.attackPenalty > 0
      ? declarePowerAttackManeuver(encounter, actorId, tradeoff.attackPenalty, session)
      : encounter;
  const effectivePower: Power =
    tradeoff.attackPenalty === 0
      ? power
      : {
          ...power,
          rank: Math.max(power.rank, tradeoff.effectRank),
          effectOptions: {
            ...(power.effectOptions ?? {}),
            [effectId]: {
              ...(power.effectOptions?.[effectId] ?? {}),
              rank: tradeoff.effectRank,
            },
          },
        };
  if (tradeoff.attackPenalty > 0) {
    attackModifiers.push({
      label: "Ataque Poderoso",
      value: -tradeoff.attackPenalty,
    });
  }

  const targets = targetEntries.map(({ targetId, targetCharacter }, index) => ({
    targetId,
    rank: request.targetRanks[index],
    attackModifiers: collectSessionTargetProneModifiers(session, {
      targetId,
      range: isClose ? "close" : "ranged",
      adjacent: arePositionsAdjacent(
        actorParticipant.position,
        encounter.participants[targetId]?.position,
      ),
    }),
    targetDefense: createCharacterDefenseTarget({
      character: targetCharacter,
      defense: isClose ? "aparar" : "esquiva",
      session: sessionAfterAttackModifiers,
      participantId: targetId,
          ...getEncounterManeuverDefenseFlags(encounter, actorId, targetId),
    }),
    resistanceModifiers: [],
    conditionInstanceIdPrefix:
      conditionInstanceIdPrefix + ":" + (index + 1) + ":" + targetId,
    targetCharacter,
  }));

  const aim = resolveSplitAimBonus(
    encounter, actorId, targetIds, isClose ? "close" : "ranged", request.actorCharacter.advantages,
  );
  if (aim) attackModifiers.push(aim);
  const outcome = executePowerSplitWithAfflictionOutcome(
    consumeEncounterFeint(attackEncounter, actorId, targetIds),
    sessionAfterAttackModifiers,
    {
      power: effectivePower,
      actorId,
      rule: { effectId, actionType: "standard" },
      modifiers: attackModifiers,
      criticalThreatMinimum: getImprovedCriticalThreatMinimum(request.actorCharacter.advantages, { powerId, effectId }),
      targets,
      ...(isClose ? { checkTrait: "fighting" as const } : {}),
    },
    rollD20,
  );
  if (outcome.kind !== "resolved") {
    throw new Error("Split Affliction outcome was not resolved");
  }

  const engine: PowerSplitAfflictionOutcomeUse = {
    ...outcome.use,
    events: [...attackModifierEvents, ...outcome.use.events],
  };
  let encounterWithRecovery = engine.encounter;
  if (countAttackConcentrationApplications(effectivePower, effectId) === 1) {
    encounterWithRecovery = registerAfflictionConcentrationHits(
      encounterWithRecovery, { actorId, power: effectivePower, effectId,
        maintenanceGroupId: conditionInstanceIdPrefix },
      engine.attacks.flatMap((attack, index) =>
        attack.kind === "resolved" && attack.resistance !== null ? [{
          targetId: targetIds[index],
          effectRank: attack.rank,
          conditionInstanceIdPrefix: targets[index].conditionInstanceIdPrefix,
        }] : []),
    );
  }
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
      powerAttackPenalty: tradeoff.attackPenalty,
      effectiveAfflictionRank: tradeoff.effectRank,
      targetIds,
      targetRanks: [...request.targetRanks],
      attacks: summaries,
    },
    engine,
  };
}
