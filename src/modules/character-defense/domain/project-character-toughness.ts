import { getBorrowedDeviceProtection } from "@/modules/asset-uses/domain/device-protection-loan";
import { checkedAdd } from "@/lib/checked-arithmetic";
import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { getActiveMaintainedProtectionRanks } from "@/modules/power-uses/domain/maintained-protection";
import { getEquippedSessionProtection, getEquippedSessionShield } from "../../character-assets/domain/session-equipment";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { Power } from "@/modules/powers/domain/types";
import { countModifierApplications, getPowerEffectProfile } from "../../powers";
import {
  getActiveDefenseCondition,
  projectCharacterDefenses,
} from "./project-character-defenses";
import type {
  CharacterDefenseProjection,
  CharacterToughnessProjection,
  CharacterToughnessProjectionInput,
  PermanentProtectionSource,
} from "./types";

const PROTECTION_EFFECT_ID = "protecao";
const IMPERVIOUS_MODIFIER_ID = "impenetravel";
const DEFENSIVE_ROLL_ADVANTAGE_ID = "rolamento_defensivo";
const DEFENSIVE_ROLL_DISABLED_CONDITIONS = new Set(["vulneravel", "indefeso"]);

function cleanName(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function getProtectionRanks(
  powers: readonly Power[] | undefined,
  sources?: PermanentProtectionSource[],
): number {
  if (powers === undefined) return 0;
  return powers.reduce((total, power) => {
    const protectionEffects = power.effects.filter(
      (effect) => effect.id === PROTECTION_EFFECT_ID,
    );
    return (
      total +
      protectionEffects.reduce((effectTotal, effect, index) => {
        const profile = getPowerEffectProfile(power, effect.id);
        if (profile.duration !== "permanente") return effectTotal;
        if (sources && profile.rank !== 0) {
          const effectName = cleanName(effect.name) ?? "Proteção";
          const customName = cleanName(power.effectOptions?.[effect.id]?.customName);
          sources.push({
            id: power.id + ":" + effect.id + ":" + index,
            effect: customName && customName !== effectName
              ? customName + " (" + effectName + ")"
              : effectName,
            power: cleanName(power.name) ?? "Poder sem nome",
            arrangement: cleanName(power.primaryArrangementName),
            delta: profile.rank,
          });
        }
        return effectTotal + profile.rank;
      }, 0)
    );
  }, 0);
}

function getImperviousRanks(powers: readonly Power[] | undefined): number {
  if (powers === undefined) return 0;

  return powers.reduce((total, power) => {
    return (
      total +
      power.effects.reduce((effectTotal, effect) => {
        if (effect.id !== PROTECTION_EFFECT_ID) return effectTotal;
        const profile = getPowerEffectProfile(power, effect.id);
        return profile.duration === "permanente"
          ? effectTotal +
              countModifierApplications(
                power.modifiers,
                effect.id,
                IMPERVIOUS_MODIFIER_ID,
              )
          : effectTotal;
      }, 0)
    );
  }, 0);
}

function getDefensiveRollRanks(
  advantages: readonly AdvantageInstance[] | undefined,
): number {
  if (advantages === undefined) return 0;

  return advantages.reduce((total, advantage) => {
    if (advantage.advantageId !== DEFENSIVE_ROLL_ADVANTAGE_ID) return total;
    if (!Number.isInteger(advantage.ranks) || advantage.ranks < 0) {
      throw new Error("defensive roll ranks must be a non-negative integer");
    }
    return total + advantage.ranks;
  }, 0);
}

function hasDisabledActiveDefense(
  input: CharacterToughnessProjectionInput,
): boolean {
  if (input.session === undefined || input.participantId === undefined) {
    return false;
  }

  const activeDefenseCondition = getActiveDefenseCondition(
    input.session,
    input.participantId,
  );
  return DEFENSIVE_ROLL_DISABLED_CONDITIONS.has(activeDefenseCondition);
}

export function projectCharacterToughness(
  input: CharacterToughnessProjectionInput,
): CharacterToughnessProjection {
  const defenses = projectCharacterDefenses(input);
  const maintained = getActiveMaintainedProtectionRanks(
    input.session,
    input.participantId,
  );
  const snapshotted =
    input.participantId === undefined
      ? undefined
      : input.session?.participants[input.participantId]?.protectionEffects;
  const { session, participantId } = input;
  const powers = input.powers?.filter(
    (power) =>
      !snapshotted?.some((effect) => effect.powerId === power.id) &&
      (!session || participantId === undefined ||
        isSessionDevicePowerAvailable(session, participantId, power.id)),
  );
  const permanentProtectionSources: PermanentProtectionSource[] | undefined =
    input.includePermanentProtectionSources && !session && participantId === undefined
      ? []
      : undefined;
  const sheetProtection = getProtectionRanks(powers, permanentProtectionSources) + maintained.rank;
  const sheetImpervious = getImperviousRanks(powers) + maintained.impervious;
  const defensiveRollRanks = getDefensiveRollRanks(input.advantages);
  const defensiveRollActive =
    defensiveRollRanks > 0 && !hasDisabledActiveDefense(input);
  const defensiveRoll = defensiveRollActive ? defensiveRollRanks : 0;

  const equippedProtection = getEquippedSessionProtection(session, participantId);
  const armor = equippedProtection?.rank ?? 0;
  const shield = getEquippedSessionShield(session, participantId);
  const powerLevel = input.powerLevel;
  const { resistencia } = defenses;
  const resolveTotal = (protection: number) => resistencia.manualBonus === 0
    ? resistencia.total + protection + defensiveRoll
    : checkedAdd(resistencia.total, protection, defensiveRoll);
  const validPL = typeof powerLevel === "number" && Number.isSafeInteger(powerLevel) && powerLevel >= 1;
  // Check lasting ranks, not temporary conditions or circumstance modifiers.
  // Defensive Roll is eligible for at-build PL even if disabled in this moment.
  const borrowed = getBorrowedDeviceProtection(session, participantId);
  const stable = (equippedProtection || shield || borrowed) && validPL ?
    projectCharacterDefenses({ ...input, ignoreTransientActiveDefense: true }) : undefined;
  const withinPL = (candidate: CharacterDefenseProjection, protection: number) =>
    validPL && candidate.resistencia.total + protection + defensiveRollRanks +
      Math.max(candidate.aparar.total, candidate.esquiva.total) <= powerLevel * 2;
  const armorImpervious = equippedProtection?.imperviousRank ?? 0;
  const stronger = armor > sheetProtection || (armor === sheetProtection && armorImpervious > sheetImpervious);
  const canUseArmor = !!stable && stronger && withinPL(stable, armor);
  const baseProtection = canUseArmor ? armor : sheetProtection;
  // Use the existing single-source non-stacking policy; reevaluate current
  // defenses and PL every time Toughness is consumed, not only at handoff.
  const canUseLoan = !!borrowed && !!stable && powers !== undefined &&
    borrowed.rank > baseProtection && withinPL(stable, borrowed.rank);
  const protection = canUseLoan ? borrowed.rank : baseProtection;
  const impervious = canUseLoan ? 0 : canUseArmor ? armorImpervious : sheetImpervious;
  let applyShield = false;
  let shieldReason: "missing-sheet" | "non-stacking" | "power-level" | undefined;
  if (shield) {
    if (!stable || powers === undefined) {
      shieldReason = "missing-sheet";
    } else {
      const permanent = projectCharacterDefenses({ ...input,
        activeDefenseEquipment: shield.rank, ignoreTransientActiveDefense: true,
      });
      const improvesDefense = permanent.aparar.total > stable.aparar.total ||
        permanent.esquiva.total > stable.esquiva.total;
      if (!improvesDefense) shieldReason = "non-stacking";
      else if (!withinPL(permanent, protection)) shieldReason = "power-level";
      else applyShield = true;
    }
  }
  const finalDefenses = applyShield && shield
    ? projectCharacterDefenses({ ...input, activeDefenseEquipment: shield.rank })
    : defenses;

  return {
    defenses: finalDefenses,
    base: defenses.resistencia,
    protection,
    impervious,
    defensiveRoll,
    defensiveRollActive,
    ...(permanentProtectionSources && { permanentProtectionSources }),
    ...(borrowed ? { borrowedDevice: { assetId: borrowed.assetId, name: borrowed.label, rank: borrowed.rank, applied: canUseLoan } } : {}),
    ...(equippedProtection || shield ? { equipment: {
      ...(equippedProtection ? { protection: { assetId: equippedProtection.asset.id,
        name: equippedProtection.asset.name, rank: armor, impervious: equippedProtection.imperviousRank,
        applied: canUseArmor && !canUseLoan,
        ...(!canUseArmor || canUseLoan ? { reason: !stronger || canUseLoan ? "non-stacking" as const :
          !stable ? "missing-sheet" as const : "power-level" as const } : {}),
      } } : {}),
      ...(shield ? { shield: { assetId: shield.asset.id, name: shield.asset.name,
        rank: shield.rank, applied: applyShield, ...(shieldReason ? { reason: shieldReason } : {}) } } : {}),
    } } : {}),
    total: resolveTotal(protection),
  };
}


/** Shared shield-aware projection for attack targets and neutral attack tradeoffs. */
export function projectCharacterCombatDefenses(input: CharacterToughnessProjectionInput): CharacterDefenseProjection {
  if (Array.isArray(input.powers) && getEquippedSessionShield(input.session, input.participantId))
    return projectCharacterToughness(input).defenses;
  return projectCharacterDefenses(input);
}
