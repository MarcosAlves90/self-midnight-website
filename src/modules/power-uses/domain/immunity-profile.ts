import type { EncounterState } from "../../encounter-state";
import { isEncounterDevicePowerAvailable } from "../../asset-uses/domain/device-lifecycle";
import { getPowerEffectProfile, type Power } from "../../powers";
import type { SessionState } from "../../session-state";
import { hasSuppressedActivePower } from "./nullify-suppression-ledger";

// Deluxe p.165. Narrow, explicit profiles only. A sheet's display name or
// custom description is never a source of immunity.
export const BASIC_IMMUNITIES = {
  disease: { label: "Doenças", rank: 1 },
  poison: { label: "Venenos", rank: 1 },
  "critical-hits": { label: "Acertos críticos", rank: 2 },
  suffocation: { label: "Sufocamento", rank: 2 },
  "fire-damage": { label: "Dano de fogo", rank: 5 },
  "own-slam": { label: "Impacto das próprias Investidas de colisão", rank: 2 },
  "all-slam": { label: "Dano de Investidas de colisão", rank: 5 },
  "fire-effects": { label: "Efeitos de fogo", rank: 10 },
} as const;
export type BasicImmunity = keyof typeof BASIC_IMMUNITIES;

export function readBasicImmunity(power: Power): BasicImmunity | undefined {
  const effectId = "imunidade";
  if (power.effects.length !== 1 || power.effects[0].id !== effectId || power.modifiers.length ||
      power.alternatives?.length || power.primaryArrangementName !== undefined ||
      Object.keys(power.effectOptions ?? {}).length !== 1) return;
  const options = power.effectOptions?.[effectId];
  if (!options || Object.keys(options).some((key) => key !== "rank" && key !== "immunityProfile") ||
      typeof options.immunityProfile !== "string" || !Object.hasOwn(BASIC_IMMUNITIES, options.immunityProfile)) return;
  const choice = options.immunityProfile as BasicImmunity;
  try {
    const profile = getPowerEffectProfile(power, effectId);
    if (profile.action === "nenhuma" && profile.range === "pessoal" && profile.duration === "permanente" &&
        profile.rank === BASIC_IMMUNITIES[choice].rank) return choice;
  } catch { /* an invalid profile cannot grant protection */ }
}

export function hasVerifiedImmunity(input: {
  encounter: EncounterState;
  session: SessionState;
  targetId: string;
  targetPowers?: readonly Power[];
  cause: "damage" | "affliction" | "critical" | "suffocation" | "own-slam";
  descriptors?: readonly string[];
}): boolean {
  const { encounter, session, targetId, cause, targetPowers } = input;
  if (session.participants[targetId]?.kind !== "character" || !Object.hasOwn(encounter.participants, targetId)) return false;
  const descriptors = new Set(input.descriptors?.map((value) =>
    value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase()));
  const isExact = (a: string, b: string) => descriptors.has(a) || descriptors.has(b);
  return targetPowers?.some((power) => {
    if (!isEncounterDevicePowerAvailable(encounter, session, targetId, power.id) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, targetId, power.id)) return false;
    const choice = readBasicImmunity(power);
    if (cause === "critical") return choice === "critical-hits";
    if (cause === "suffocation") return choice === "suffocation";
    if (cause === "own-slam") return choice === "own-slam" || choice === "all-slam";
    if (choice === "all-slam") return cause === "damage" && descriptors.has("slam");
    if (choice === "disease") return isExact("doenca", "disease");
    if (choice === "poison") return isExact("veneno", "poison");
    if (choice === "fire-effects") return isExact("fogo", "fire");
    return choice === "fire-damage" && cause === "damage" && isExact("fogo", "fire");
  }) ?? false;
}
