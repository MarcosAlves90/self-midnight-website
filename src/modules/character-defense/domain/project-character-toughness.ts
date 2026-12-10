import { checkedAdd } from "@/lib/checked-arithmetic";
import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { getActiveMaintainedProtectionRanks } from "@/modules/power-uses/domain/maintained-protection";
import { getSessionArmorRank } from "../../character-assets/domain/session-equipment";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { Power } from "@/modules/powers/domain/types";
import { countModifierApplications, getPowerEffectProfile } from "../../powers";
import {
  getActiveDefenseCondition,
  projectCharacterDefenses,
} from "./project-character-defenses";
import type {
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

  const armor = getSessionArmorRank(input.session, input.participantId);
  const powerLevel = input.powerLevel;
  const { resistencia } = defenses;
  const resolveTotal = (protection: number) => resistencia.manualBonus === 0
    ? resistencia.total + protection + defensiveRoll
    : checkedAdd(resistencia.total, protection, defensiveRoll);
  const armoredTotal = armor > 0 ? resolveTotal(armor) : 0;
  const canUseArmor =
    armor > sheetProtection &&
    typeof powerLevel === "number" &&
    Number.isSafeInteger(powerLevel) &&
    powerLevel >= 1 &&
    armoredTotal + Math.max(defenses.aparar.total, defenses.esquiva.total) <=
      powerLevel * 2;
  const protection = canUseArmor ? armor : sheetProtection;
  const impervious = canUseArmor ? 0 : sheetImpervious;

  return {
    defenses,
    base: defenses.resistencia,
    protection,
    impervious,
    defensiveRoll,
    defensiveRollActive,
    ...(permanentProtectionSources && { permanentProtectionSources }),
    total: resolveTotal(protection),
  };
}
