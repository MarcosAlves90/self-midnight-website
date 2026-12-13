import { checkedAdd } from "@/lib/checked-arithmetic";
import { isDefenseManualBonuses } from "./manual-bonuses";
import { getEnhancedTraitRank } from "../../power-uses/domain/enhanced-trait-session";
import { getSessionPersonalSizeProjection } from "../../power-uses/domain/personal-size-session";
import { getAttackTradeoffDefenseAdjustment } from "../../session-state/domain/attack-tradeoff-stance";
import {
  getSessionAbsentAbilityIds,
  getWeakenedTraitPoints,
  type AbsentAbilityId,
  type SessionState,
} from "../../session-state";
import {
  isBoundCondition,
  isDefenselessCondition,
  isIncapacitatingCondition,
  isTerminalCondition,
  isParalyzedCondition,
  isRestrainedCondition,
  isSurprisedCondition,
  isVulnerableCondition,
} from "../../session-state/domain/condition-implications";
import { isAsleepCondition } from "../../session-state/domain/sleep-condition";
import { hasSessionDebilitatedAbility } from "../../session-state/domain/session-debilitated-ability";
import { getWeakenedAbilityRankLoss } from "../../session-state/domain/weakened-ability-rank-loss";

const DEFENSELESS_DEBILITATED_ABILITY_IDS = [
  "FOR",
  "VIG",
  "AGI",
  "DES",
  "LUT",
] as const;
import {
  CHARACTER_DEFENSE_IDS,
  type CharacterDefenseId,
  type CharacterDefenseProjection,
  type CharacterDefenseProjectionInput,
} from "./types";

const DEFENSE_ATTRIBUTE_IDS: Readonly<Record<CharacterDefenseId, string>> = {
  aparar: "LUT",
  esquiva: "AGI",
  fortitude: "VIG",
  resistencia: "VIG",
  vontade: "PRO",
};

const ACTIVE_DEFENSE_IDS = new Set<CharacterDefenseId>(["aparar", "esquiva"]);

const ABSENT_ABILITY_BY_DEFENSE: Readonly<
  Record<CharacterDefenseId, readonly AbsentAbilityId[]>
> = {
  aparar: [],
  esquiva: ["AGI"],
  fortitude: ["VIG"],
  resistencia: [],
  vontade: ["INT", "PRO", "PRE"],
};

type ActiveDefenseCondition = "normal" | "vulneravel" | "indefeso";

function assertSessionPair(
  session: SessionState | undefined,
  participantId: string | undefined,
): void {
  if ((session === undefined) !== (participantId === undefined)) {
    throw new Error("defense projection requires session and participant id");
  }
}

export function getWeakenDefenseTargetInvestment(
  traitId: string,
  targetCharacter:
    | { defenses?: Partial<Record<CharacterDefenseId, number>> }
    | undefined,
): { defenseId: CharacterDefenseId; investment: number } | undefined {
  if (typeof traitId !== "string" || traitId.trim() === "") {
    throw new Error("Weaken defense target trait must be a non-empty string");
  }
  const normalized = traitId.trim().toLocaleLowerCase();
  const defenseId = CHARACTER_DEFENSE_IDS.find(
    (candidate) => candidate === normalized,
  );
  if (defenseId === undefined) return undefined;
  if (
    typeof targetCharacter !== "object" ||
    targetCharacter === null ||
    Array.isArray(targetCharacter)
  ) {
    throw new Error("Weaken defense target requires a character sheet");
  }
  const defenses = targetCharacter.defenses;
  if (
    defenses !== undefined &&
    (typeof defenses !== "object" ||
      defenses === null ||
      Array.isArray(defenses))
  ) {
    throw new Error("Weaken defense investment object is invalid");
  }
  const stored = defenses?.[defenseId];
  const investment = stored === undefined ? 0 : stored;
  if (
    typeof investment !== "number" ||
    !Number.isInteger(investment) ||
    investment < 0
  ) {
    throw new Error("Weaken defense investment must be a non-negative integer");
  }
  return { defenseId, investment };
}

function getWeakenedAbilityRanks(
  session: SessionState | undefined,
  participantId: string | undefined,
  attributeId: string,
): number {
  if (session === undefined || participantId === undefined) return 0;
  return getWeakenedAbilityRankLoss(
    getWeakenedTraitPoints(session, participantId, attributeId),
  );
}

export function getActiveDefenseCondition(
  session: SessionState | undefined,
  participantId: string | undefined,
): ActiveDefenseCondition {
  if (session === undefined || participantId === undefined) return "normal";

  const conditions = session.participants[participantId]?.conditions ?? [];
  if (
    conditions.some(
      (condition) =>
        isDefenselessCondition(condition.conditionId) ||
        isBoundCondition(condition.conditionId) ||
        isParalyzedCondition(condition.conditionId) ||
        isAsleepCondition(condition.conditionId) ||
        isIncapacitatingCondition(condition.conditionId) || isTerminalCondition(condition.conditionId),
    ) ||
    DEFENSELESS_DEBILITATED_ABILITY_IDS.some((abilityId) =>
      hasSessionDebilitatedAbility(session, participantId, abilityId),
    )
  ) {
    return "indefeso";
  }
  if (
    conditions.some(
      (condition) =>
        isVulnerableCondition(condition.conditionId) ||
        isRestrainedCondition(condition.conditionId) ||
        isSurprisedCondition(condition.conditionId),
    )
  ) {
    return "vulneravel";
  }
  return "normal";
}

function applyActiveDefenseCondition(
  defenseId: CharacterDefenseId,
  total: number,
  condition: ActiveDefenseCondition,
): number {
  if (!ACTIVE_DEFENSE_IDS.has(defenseId)) return total;
  if (condition === "indefeso") return 0;
  if (condition === "vulneravel") return Math.ceil(total / 2);
  return total;
}

function getAttributeValue(
  input: CharacterDefenseProjectionInput,
  attributeId: string,
): number {
  const attribute = input.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  return attribute?.value ?? 0;
}

function getAbsentAbilitiesForDefense(
  session: SessionState | undefined,
  participantId: string | undefined,
  defenseId: CharacterDefenseId,
): readonly AbsentAbilityId[] {
  if (session === undefined || participantId === undefined) return [];
  const absentAbilities = new Set(
    getSessionAbsentAbilityIds(session, participantId),
  );
  return ABSENT_ABILITY_BY_DEFENSE[defenseId].filter((abilityId) =>
    absentAbilities.has(abilityId),
  );
}

/** A weakened defense cannot lose more points than the purchased investment. */
export function getAppliedWeakenDefenseLoss(
  invested: number,
  weakenedDefensePoints: number,
): number {
  return Math.min(Math.max(0, invested), weakenedDefensePoints);
}

export function projectCharacterDefenses(
  input: CharacterDefenseProjectionInput,
): CharacterDefenseProjection {
  if (typeof input !== "object" || input === null) {
    throw new Error("defense projection input must be an object");
  }
  if (!Array.isArray(input.attributes)) {
    throw new Error("defense projection attributes must be a list");
  }
  for (const attribute of input.attributes) {
    if (
      typeof attribute.id !== "string" ||
      attribute.id.trim() === "" ||
      !Number.isFinite(attribute.value)
    ) {
      throw new Error("defense projection attributes are invalid");
    }
  }
  if (
    input.defenses !== undefined &&
    (typeof input.defenses !== "object" || input.defenses === null)
  ) {
    throw new Error("defense projection defenses must be an object");
  }
  for (const defenseId of CHARACTER_DEFENSE_IDS) {
    const invested = input.defenses?.[defenseId] ?? 0;
    if (!Number.isFinite(invested)) {
      throw new Error("defense projection investment must be finite");
    }
  }
  const manualBonuses = input.defenses?.manualBonuses;
  if (manualBonuses !== undefined && !isDefenseManualBonuses(manualBonuses)) {
    throw new Error("Invalid manual defense bonuses");
  }
  assertSessionPair(input.session, input.participantId);
  const sessionDefenseCondition = getActiveDefenseCondition(
    input.session,
    input.participantId,
  );

  const activeDefenseCondition =
    input.ignoreTransientActiveDefense ? "normal" :
    input.encounterDefenseless === true
      ? "indefeso"
      : input.encounterVulnerable === true && sessionDefenseCondition === "normal"
        ? "vulneravel"
        : sessionDefenseCondition;

  const recoverGuard = input.participantId !== undefined && input.session?.participants[input.participantId]?.recoverDefenseGuard ? 2 : 0;
  const circumstance = input.ignoreTransientActiveDefense ? 0 :
    (input.activeDefenseCircumstance ?? 0) + recoverGuard;
  const equipment = input.activeDefenseEquipment ?? 0;
  if (!Number.isSafeInteger(circumstance) || !Number.isSafeInteger(equipment) || equipment < 0)
    throw new Error("active defense modifiers must be valid integers");
  const attackTradeoff = input.ignoreTransientActiveDefense ? 0 :
    getAttackTradeoffDefenseAdjustment(input.session, input.participantId);
  const size = getSessionPersonalSizeProjection(input.session, input.participantId);
  const projection = Object.fromEntries(
    CHARACTER_DEFENSE_IDS.map((id) => {
      const attributeId = DEFENSE_ATTRIBUTE_IDS[id];
      const sizeBase = attributeId === "VIG" ? size?.stamina ?? 0 : 0;
      const base = getAttributeValue(input, attributeId) + sizeBase +
        getEnhancedTraitRank(input.session, input.participantId, "ability", attributeId);
      const sizeDefense = id === "esquiva" ? size?.dodge ?? 0 : id === "aparar" ? size?.parry ?? 0
        : id === "resistencia" ? size?.directToughness ?? 0 : 0;
      const invested = input.defenses?.[id] ?? 0;
      const weakened = input.ignoreTransientActiveDefense ? 0 : getWeakenedAbilityRanks(
        input.session,
        input.participantId,
        attributeId,
      );
      const weakenedDefensePoints =
        input.ignoreTransientActiveDefense || input.session === undefined || input.participantId === undefined
          ? 0
          : getWeakenedTraitPoints(input.session, input.participantId, id);
      const appliedDefenseLoss = getAppliedWeakenDefenseLoss(
        invested,
        weakenedDefensePoints,
      );
      const absentAbilities = getAbsentAbilitiesForDefense(
        input.session,
        input.participantId,
        id,
      );
      const enhancedDefense = getEnhancedTraitRank(input.session, input.participantId, "defense", id.toUpperCase());
      const manualBonus = manualBonuses?.[id] ?? 0;
      const existingTotal = base - weakened + invested - appliedDefenseLoss + sizeDefense + enhancedDefense;
      const normalTotal = manualBonus === 0 ? existingTotal : checkedAdd(existingTotal, manualBonus);
      const total = ACTIVE_DEFENSE_IDS.has(id) ? normalTotal + attackTradeoff + circumstance +
        Math.max(0, equipment - Math.max(0, enhancedDefense)) : normalTotal;
      return [
        id,
        {
          id,
          attributeId,
          base,
          invested,
          manualBonus,
          weakened,
          ...(absentAbilities.length === 0 ? {} : { absentAbilities }),
          total:
            absentAbilities.length === 0
              ? applyActiveDefenseCondition(id, total, activeDefenseCondition)
              : 0,
        },
      ];
    }),
  );

  return projection as CharacterDefenseProjection;
}
