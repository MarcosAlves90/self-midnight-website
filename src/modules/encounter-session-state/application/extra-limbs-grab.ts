import type { CharacterDocument } from "@/lib/types/character";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { EncounterState } from "@/modules/encounter-state";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { getPowerEffectProfile } from "@/modules/powers/domain/power-effect-profile";
import type { Power } from "@/modules/powers";
import type { SessionState } from "@/modules/session-state";

export interface ExtraLimbsGrabChoice {
  powerId: string;
  allocation: "spare" | "all";
}

export interface ExtraLimbsGrabOption {
  powerId: string;
  label: string;
  rank: number;
  distracting: boolean;
}

/** Only verified, always-available effects on the selected sheet count. A
 * switchable effect requires an activation record before it can be automated. */
export function listExtraLimbsGrabOptions(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  sheet: Pick<CharacterDocument, "powers" | "assets">,
): readonly ExtraLimbsGrabOption[] {
  const actor = Object.hasOwn(encounter.participants, actorId) ? encounter.participants[actorId] : undefined;
  if (!actor || actor.kind === "object" || actor.ridingVehicleParticipantId || actor.vehicleAssetId ||
      session.participants[actorId]?.kind !== "character") return [];
  let powers: Power[];
  try { powers = projectDynamicPowers(encounter, actorId, sheet).powers; }
  catch { return []; }
  return powers.flatMap((power) => {
    if (!power || typeof power.id !== "string" || !Array.isArray(power.effects) ||
        !power.effects.some((effect) => effect?.id === "membros-extras") ||
        !isEncounterDevicePowerAvailable(encounter, session, actorId, power.id) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, actorId, power.id)) return [];
    try {
      const profile = getPowerEffectProfile(power, "membros-extras");
      if (profile.range !== "pessoal" || profile.duration !== "permanente" ||
          profile.action !== "nenhuma" || !Number.isSafeInteger(profile.rank) || profile.rank <= 0) return [];
      const activeModifiers = power.modifiers.filter((instance) => {
        const targets = instance.appliesTo ?? instance.modifier.appliesTo;
        return targets === undefined || targets.includes("membros-extras");
      });
      if (activeModifiers.some(({ modifierId }) => modifierId === "limitado")) return [];
      return [{ powerId: power.id, label: power.name, rank: profile.rank,
        distracting: activeModifiers.some(({ modifierId }) => modifierId === "distracao") }];
    } catch {
      return [];
    }
  });
}

/** Handbook p. 160: explicit choice; the bonus never increases Strength or grants an action. */
export function resolveExtraLimbsGrab(
  choice: ExtraLimbsGrabChoice,
  options: readonly ExtraLimbsGrabOption[],
) {
  const matches = options.filter(({ powerId }) => powerId === choice.powerId);
  if (matches.length !== 1) throw new Error("Esses Membros Extras não estão disponíveis para agarrar.");
  const [effect] = matches;
  return {
    attackCircumstanceBonus: choice.allocation === "all" ? Math.min(5, effect.rank) : 0,
    improvedGrab: choice.allocation === "spare",
    distracting: effect.distracting,
  };
}
