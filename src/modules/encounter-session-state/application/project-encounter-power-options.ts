import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { EncounterState } from "@/modules/encounter-state";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import type { SessionState } from "@/modules/session-state";

export function projectEncounterPowerOptions(
  state: EncounterState,
  session: SessionState | undefined,
  actorId: string,
  character: CharacterDocument,
): CharacterDocument {
  const projected = projectDynamicPowers(state, actorId, character);
  if (!session) return projected;
  const powers = projected.powers.filter((power) =>
    isEncounterDevicePowerAvailable(state, session, actorId, power.id),
  );
  return powers.length === projected.powers.length ? projected : { ...projected, powers };
}
