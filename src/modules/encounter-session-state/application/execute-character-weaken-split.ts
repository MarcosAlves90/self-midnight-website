import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { collectSessionSharedAttackModifiers, collectSessionTargetProneModifiers } from "@/modules/session-state/domain/session-attack-modifiers";
import { countAttackConcentrationApplications, INCREASED_DURATION_MODIFIER_ID } from "@/modules/power-uses/domain/attack-concentration-profile";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createConcentrationWeakenRecord } from "@/modules/power-uses/domain/concentration-weaken-ledger";
import { assertNoAttackTradeoffForProfile } from "../../session-state/domain/attack-tradeoff-stance";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveSplitAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  createCharacterDefenseTarget,
  type SavingThrowKind,
} from "@/modules/combat-resolution";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "@/modules/advantages";
import {
  declarePowerAttackManeuver,
  type EncounterState,
} from "@/modules/encounter-state";
import { getWeakenDefenseTargetInvestment } from "@/modules/character-defense/domain/project-character-defenses";
import type { CheckModifier, D20Roller } from "@/modules/check-resolution";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerSplitWithWeakenOutcome,
  type PowerSplitWeakenOutcomeUse,
} from "@/modules/power-uses";
import { getWeakenResistance } from "@/modules/power-uses/domain/weaken-resolution";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";
import {
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";

const SPLIT_MODIFIER_ID = "dividido";
const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_SPLIT_WEAKEN_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "concentracao",
  "cumulativo",
  "recuperacao-instantanea",
  "sonifero",
] as const;

export type EncounterWeakenSplitRange = "close" | "ranged";

export interface EncounterWeakenSplitOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  splitRank: number;
  maxTargets: number;
  range: EncounterWeakenSplitRange;
  targetTrait: string;
  resistance: SavingThrowKind;
}

export interface ExecuteCharacterWeakenSplitRequest {
  actorId: string;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  powerId: string;
  effectId: string;
  /** Generated from the encounter version on the server/local repository. */
  maintenanceOccurrenceId?: string;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
  powerAttackPenalty?: number;
}

export interface EncounterWeakenSplitTargetSummary {
  targetId: string;
  rank: number;
  outcome: "hit" | "miss" | "automatic-failure";
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  resistance?: {
    save: SavingThrowKind;
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  automaticFailure?: {
    outcome: "failed";
    absentAbilities: readonly string[];
  };
  lostPoints: number;
  target: {
    traitId: string;
    weakenedPoints: number;
    weakenedMaximum: number;
  };
}

export interface EncounterWeakenSplitSummary {
  mode: "split";
  actorId: string;
  powerId: string;
  effectId: string;
  powerAttackPenalty: number;
  effectiveWeakenRank: number;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  attacks: readonly EncounterWeakenSplitTargetSummary[];
}

export interface ExecuteCharacterWeakenSplitResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterWeakenSplitSummary;
  engine: PowerSplitWeakenOutcomeUse;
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

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Enfraquecer";
}

function getSupportedSplitWeakenProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia"; splitRank: number } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "enfraquecer") {
    throw new Error("selected power effect is not Weaken");
  }
  if (profile.action !== "padrao") {
    throw new Error("Split Weaken action is not supported by this flow");
  }
  const concentrationCount = countAttackConcentrationApplications(power, effectId);
  if (concentrationCount > 1) throw new Error("Configure somente um extra de Concentração.");
  if (profile.duration !== "instantaneo" && !(concentrationCount === 1 && profile.duration === "concentracao")) {
    throw new Error("Split Weaken duration is not supported by this flow");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Split Weaken range is not supported by this flow");
  }

  const splitRank = countModifierApplications(
    power.modifiers,
    effectId,
    SPLIT_MODIFIER_ID,
  );
  if (splitRank < 1) {
    throw new Error("Split Weaken requires exactly one or more Split ranks");
  }
  if (splitRank > profile.rank) {
    throw new Error("Split Weaken modifier rank cannot exceed effect rank");
  }

  const unsupportedModifier = [...UNSUPPORTED_SPLIT_WEAKEN_MODIFIER_IDS].find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Split Weaken modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }

  for (const modifier of power.modifiers) {
    if (!modifierAppliesToEffect(power, effectId, modifier.modifierId)) {
      continue;
    }
    if (
      modifier.modifierId !== SPLIT_MODIFIER_ID &&
      modifier.modifierId !== ACCURATE_MODIFIER_ID &&
      modifier.modifierId !== "concentracao-enfraquecer" &&
      modifier.modifierId !== INCREASED_DURATION_MODIFIER_ID
    ) {
      throw new Error(
        `Split Weaken modifier ${modifier.modifierId} is not supported by this flow`,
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

function getTargetTrait(power: Power, effectId: string): string {
  const configured = power.effectOptions?.[effectId]?.enfraquecerAlvo;
  if (typeof configured !== "string" || configured.trim() === "") {
    throw new Error("Weaken target trait is required");
  }
  return configured.trim();
}

export function listCharacterWeakenSplitOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterWeakenSplitOption[] {
  const options: EncounterWeakenSplitOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "enfraquecer") continue;
      try {
        const profile = getSupportedSplitWeakenProfile(power, effect.id);
        const targetTrait = getTargetTrait(power, effect.id);
        const resistance = getWeakenResistance(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          splitRank: profile.splitRank,
          maxTargets: profile.splitRank + 1,
          range: profile.range === "perto" ? "close" : "ranged",
          targetTrait,
          resistance,
        });
      } catch {
        // Unsupported maintenance, targeting, and modifier variants stay hidden.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function executeCharacterWeakenSplit(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterWeakenSplitRequest,
  rollD20?: D20Roller,
): ExecuteCharacterWeakenSplitResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Split Weaken actor is required",
  );
  assertNoAttackTradeoffForProfile(session, actorId);
  const powerId = normalizeRequiredString(
    request.powerId,
    "Split Weaken power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Split Weaken effect is required",
  );

  if (!Array.isArray(request.targetIds) || request.targetIds.length < 2) {
    throw new Error("Split Weaken requires at least two targets");
  }
  if (
    !Array.isArray(request.targetRanks) ||
    request.targetRanks.length !== request.targetIds.length
  ) {
    throw new Error("Split Weaken target ranks must match target count");
  }
  const targetIds = request.targetIds.map((targetId) =>
    normalizeRequiredString(targetId, "Split Weaken target is required"),
  );
  if (new Set(targetIds).size !== targetIds.length) {
    throw new Error("Split Weaken target ids must be unique");
  }
  if (targetIds.includes(actorId)) {
    throw new Error("Split Weaken target must be another participant");
  }
  if (request.targetRanks.some((rank) => !Number.isInteger(rank) || rank < 1)) {
    throw new Error("Split Weaken target ranks must be positive integers");
  }

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Split Weaken actor must be the active participant");
  }
  const actorParticipant = encounter.participants[actorId];
  if (!actorParticipant || !session.participants[actorId]) {
    throw new Error(
      "Split Weaken actor must belong to the encounter and session",
    );
  }
  if (actorParticipant.characterId !== request.actorCharacter.id) {
    throw new Error("Split Weaken actor character is not linked");
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Split Weaken power was not found on the actor sheet");
  }
  const profile = getSupportedSplitWeakenProfile(power, effectId);
  const targetTrait = getTargetTrait(power, effectId);
  if (targetIds.length > profile.splitRank + 1) {
    throw new Error("Split Weaken target count exceeds split capacity");
  }
  if (
    !request.targetCharacters ||
    typeof request.targetCharacters !== "object"
  ) {
    throw new Error("Split Weaken target characters are required");
  }
  const targetCharacterEntries = targetIds.map((targetId) => {
    const participant = encounter.participants[targetId];
    const targetSession = session.participants[targetId];
    const targetCharacter = request.targetCharacters[targetId];
    if (!participant || !targetSession) {
      throw new Error(
        "Split Weaken targets must belong to the encounter and session",
      );
    }
    if (!targetCharacter) {
      throw new Error(`Split Weaken target character ${targetId} is required`);
    }
    if (participant.characterId !== targetCharacter.id) {
      throw new Error(
        `Split Weaken target character ${targetId} is not linked`,
      );
    }
    getWeakenDefenseTargetInvestment(targetTrait, targetCharacter);
    return { targetId, targetCharacter };
  });

  const isClose = profile.range === "perto";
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

  const activePowerAttackPenalty =
    actorParticipant.powerAttackManeuver?.penalty;
  if (
    activePowerAttackPenalty !== undefined &&
    (!Number.isInteger(activePowerAttackPenalty) ||
      activePowerAttackPenalty < 1 ||
      activePowerAttackPenalty > 5)
  ) {
    throw new Error("Power Attack maneuver penalty is invalid");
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
    throw new Error("Split Weaken requires at least two targets");
  }
  const sessionModifiers = collectSessionSharedAttackModifiers(withGrabCheckConditions(encounter, session, actorId, "ataque", isClose ? "fighting" : undefined), {
    attackerId: actorId,
    range: isClose ? "close" : "ranged",
    ...(isClose ? { checkTrait: "fighting" as const } : {}),
  });
  const aid = consumeTemporaryModifiersForCheck(
    session,
    actorId,
    "ataque",
    [firstTargetId],
    "aid",
  );
  const sessionAfterAttackModifiers = aid.state;
  const attackModifierEvents: SessionEvent[] = [...aid.events];
  attackModifiers.push(...sessionModifiers, ...aid.modifiers);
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
  const allocatedRanks = request.targetRanks.reduce(
    (total, rank) => total + rank,
    0,
  );
  if (allocatedRanks !== tradeoff.effectRank) {
    throw new Error(
      "Split Weaken target ranks must equal effect rank after Power Attack",
    );
  }
  const attackEncounter =
    activePowerAttackPenalty === undefined && tradeoff.attackPenalty > 0
      ? declarePowerAttackManeuver(encounter, actorId, tradeoff.attackPenalty, session)
      : encounter;
  const concentration = countAttackConcentrationApplications(power, effectId) === 1;
  if (concentration && !request.maintenanceOccurrenceId?.trim())
    throw new Error("O Enfraquecer por Concentração exige uma ocorrência do encontro.");
  if (concentration && tradeoff.attackPenalty > 0)
    throw new Error("Ataque Poderoso com Enfraquecer por Concentração exige adjudicação do mestre.");
  const effectivePower: Power =
    tradeoff.attackPenalty === 0
      ? power
      : {
          ...power,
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

  const targets = targetCharacterEntries.map(
    ({ targetId, targetCharacter }, index) => {
      return {
        targetId,
        rank: request.targetRanks[index],
        traitId: targetTrait,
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
        targetCharacter,
      };
    },
  );

  const aim = resolveSplitAimBonus(
    encounter, actorId, targetIds, isClose ? "close" : "ranged", request.actorCharacter.advantages,
  );
  if (aim) attackModifiers.push(aim);
  const outcome = executePowerSplitWithWeakenOutcome(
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
    throw new Error("Split Weaken outcome was not resolved");
  }

  const engine: PowerSplitWeakenOutcomeUse = {
    ...outcome.use,
    events: [...attackModifierEvents, ...outcome.use.events],
  };
  let nextEncounter = engine.encounter;
  const summaries: EncounterWeakenSplitTargetSummary[] = [];

  for (const [index, attack] of engine.attacks.entries()) {
    const targetId = targetIds[index];
    const targetDefense = targets[index].targetDefense;
    const targetState = engine.session.participants[targetId];
    if (!targetState) {
      throw new Error("Split Weaken target session state was lost");
    }

    const common = {
      targetId,
      rank: attack.rank,
      attackTotal: attack.attack.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: attack.attack.criticalHit,
      lostPoints: 0,
      target: {
        traitId: targetTrait,
        weakenedPoints: 0,
        weakenedMaximum: attack.rank,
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

    if (attack.attack.resolution.outcome === "miss") {
      summaries.push({ ...common, outcome: "miss" });
      continue;
    }

    if (concentration && attack.resistance !== null) {
      const concentrationRecord = createConcentrationWeakenRecord(encounter.id, encounter.round, {
        power: effectivePower, actorId, targetId, effectId, traitId: targetTrait,
        confirmedHitRank: attack.rank,
        resistanceModifiers: [],
      }, request.maintenanceOccurrenceId);
      nextEncounter = applyEncounterEvent(nextEncounter, {
        type: "upsert-concentration-weaken", concentration: concentrationRecord,
      }).state;
    }
    summaries.push({
      ...common,
      outcome: "hit",
      lostPoints: attack.lostPoints,
      target: {
        traitId: targetTrait,
        weakenedPoints: attack.weakenedTrait?.points ?? 0,
        weakenedMaximum: attack.weakenedTrait?.maximum ?? attack.rank,
      },
      ...(attack.resistance === null
        ? {}
        : {
            resistance: {
              save: attack.resistance.request.save,
              outcome: attack.resistance.outcome,
              total: attack.resistance.check.total,
              difficultyClass: attack.resistance.request.difficulty.value,
              degree: attack.resistance.check.degree,
            },
          }),
    });
  }

  return {
    encounter: nextEncounter,
    session: engine.session,
    summary: {
      mode: "split",
      actorId,
      powerId,
      effectId,
      powerAttackPenalty: tradeoff.attackPenalty,
      effectiveWeakenRank: tradeoff.effectRank,
      targetIds,
      targetRanks: [...request.targetRanks],
      attacks: summaries,
    },
    engine,
  };
}
