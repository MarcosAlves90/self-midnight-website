import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { getPowerEffectProfile } from "@/modules/powers";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import type { SessionState } from "@/modules/session-state";

export const OBJECT_POWER_EFFECTS = ["criar", "mover-objeto", "transformacao"] as const;
export type ObjectPowerEffectId = (typeof OBJECT_POWER_EFFECTS)[number];

export interface EncounterObjectPowerOption {
  powerId: string;
  label: string;
  effectId: ObjectPowerEffectId;
  rank: number;
  transformCost?: 2 | 5;
}

export interface EncounterObjectPowerOptions {
  actorId: string | null;
  version: number;
  powers: readonly EncounterObjectPowerOption[];
}

/** Shared by the UI option projection and authoritative command executors. */
export function readBasicObjectPower(
  power: CharacterDocument["powers"][number] | undefined, effectId: ObjectPowerEffectId,
): EncounterObjectPowerOption | undefined {
  if (!power || power.effects.length !== 1 || power.effects[0].id !== effectId ||
    power.modifiers.length || power.alternatives?.length || power.primaryArrangementName !== undefined ||
    Object.entries(power.effectOptions ?? {}).some(([id, options]) =>
      id !== effectId || Object.keys(options ?? {}).some((key) => key !== "rank" &&
        (key !== "ppCost" || effectId !== "transformacao")))) return;

  const profile = getPowerEffectProfile(power, effectId);
  if (profile.action !== "padrao" || profile.range !== (effectId === "transformacao" ? "perto" : "distancia") ||
    profile.duration !== "sustentado" || !Number.isSafeInteger(profile.rank) || profile.rank < 1) return;

  const common = { powerId: power.id, label: power.name, effectId, rank: profile.rank };
  if (effectId !== "transformacao") return common;
  const cost = power.effectOptions?.transformacao?.ppCost ?? power.effects[0].baseCost;
  return cost === 2 || cost === 5 ? { ...common, transformCost: cost } : undefined;
}

/** Exposes only selectable sources for the current actor after caller access is verified. */
export function listBasicObjectPowerOptions(
  encounter: EncounterState, session: SessionState, sheet: CharacterDocument,
): EncounterObjectPowerOption[] {
  const actorId = encounter.activeParticipantId;
  if (!encounter.started || !actorId || !Object.hasOwn(encounter.participants, actorId)) return [];
  const actor = encounter.participants[actorId];
  if (actor.kind === "object" || actor.characterId !== sheet.id ||
      getEncounterParticipantUserId(actor) !== sheet.userId || session.participants[actorId]?.kind !== "character") return [];
  return sheet.powers.flatMap((power) => {
    const effectId = OBJECT_POWER_EFFECTS.find((id) => id === power.effects[0]?.id);
    if (!effectId || !isEncounterDevicePowerAvailable(encounter, session, actorId, power.id) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, actorId, power.id)) return [];
    try {
      const option = readBasicObjectPower(power, effectId);
      return option ? [option] : [];
    } catch {
      // A corrupt power entry does not hide other independently valid sources.
      return [];
    }
  });
}
