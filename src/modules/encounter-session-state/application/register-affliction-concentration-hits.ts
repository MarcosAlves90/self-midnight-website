import type { CheckModifier } from "@/modules/check-resolution";
import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import {
  createPowerConcentrationAffliction,
  getPowerConcentrationAfflictionIdentity,
} from "@/modules/power-uses";

/** Record clean hits even when the first resistance succeeds (Deluxe p. 149).
 * Reapplication replaces earlier maintenance for the same source and target,
 * independently of already applied conditions and their recovery. */
export function registerAfflictionConcentrationHits(
  encounter: EncounterState,
  source: Readonly<{ actorId: string; power: Power; effectId: string; maintenanceGroupId?: string }>,
  hits: readonly Readonly<{ targetId: string; effectRank: number; conditionInstanceIdPrefix: string; resistanceModifiers?: readonly CheckModifier[] }>[],
): EncounterState {
  if (!hits.length) return encounter;
  const targetIds = new Set(hits.map(({ targetId }) => targetId));
  let next = encounter;
  for (const prior of encounter.concentrationAfflictions ?? []) {
    if (prior.actorId === source.actorId && prior.power.id === source.power.id &&
      prior.effectId === source.effectId && targetIds.has(prior.targetId)) {
      next = applyEncounterEvent(next, {
        type: "remove-concentration-affliction",
        concentrationId: getPowerConcentrationAfflictionIdentity(prior),
      }).state;
    }
  }
  const concentrations = hits.map((hit) => createPowerConcentrationAffliction(
    next, { ...source, ...hit, resistanceModifiers: hit.resistanceModifiers ?? [] }, `${next.round}:${source.actorId}`,
  ));
  return applyEncounterEvent(next, {
    type: "enqueue-concentration-afflictions", concentrations,
  }).state;
}
