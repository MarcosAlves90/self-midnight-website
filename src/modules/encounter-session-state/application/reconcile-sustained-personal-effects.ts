import { pruneDepartedDeviceLoans } from "@/modules/asset-uses/domain/device-protection-loan";
import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { pruneUnstableTraitSources } from "./execute-enhanced-trait";
import { setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import { reconcileSceneSummons } from "./scene-summon-lifecycle";
import { reconcileSceneTransformations } from "./execute-scene-agency";
import { reconcileSensoryDefenseWindows } from "@/modules/power-uses/domain/sensory-defense-window";
import { reconcileSceneEnvironmentFields } from "./execute-scene-environment";
import { reconcilePreparedDeflect } from "./execute-deflect";
import type { EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import { reconcileSessionEnhancedTraits } from "@/modules/power-uses/domain/enhanced-trait-session";
import { reconcileSessionPersonalForms } from "@/modules/power-uses/domain/personal-form-session";
import { reconcileSessionPersonalSize } from "@/modules/power-uses/domain/personal-size-session";
import { reconcileEncounterObjectEffects } from "./created-object-topology";

export function reconcileSustainedPersonalEffects(
  encounter: EncounterState, session: SessionState, completedOwnTurn?: { participantId: string; round: number },
) {
  const options = { currentRound: encounter.round, completedOwnTurn, suppressions: encounter.nullifySuppressions,
    completedTurnRounds: encounter.completedTurnRoundByParticipant };
  const personal = reconcileSessionPersonalForms(
    reconcileSessionEnhancedTraits(reconcileSessionPersonalSize(pruneDepartedDeviceLoans(session), options), options), options,
  );
  return reconcilePreparedDeflect(encounter, reconcileSensoryDefenseWindows(encounter, personal, completedOwnTurn));
}

export function reconcileSustainedEncounterEffects(
  encounter: EncounterState, session: SessionState, completedOwnTurn?: { participantId: string; round: number },
) {
  const settled = reconcileSustainedPersonalEffects(encounter, session, completedOwnTurn);
  const summons = reconcileSceneSummons(encounter, settled, completedOwnTurn);
  const fields = reconcileSceneEnvironmentFields(summons.encounter, summons.session, completedOwnTurn);
  const transformations = reconcileSceneTransformations(fields, summons.session);
  return reconcileEncounterObjectEffects(transformations, summons.session, completedOwnTurn);
}

/** Revalidate only lingering enhanced traits; unrelated sustained effects keep
 * their existing lifecycle. Missing or mismatched linked sheets grant nothing. */
export function rehydrateEnhancedTraits(
  encounter: EncounterState,
  session: SessionState,
  loadSheet: (participantId: string) => CharacterDocument | null,
) {
  if (!Object.values(session.participants).some((row) => row.activeEnhancedTraits?.length)) return session;
  const options = { currentRound: encounter.round, suppressions: encounter.nullifySuppressions,
    completedTurnRounds: encounter.completedTurnRoundByParticipant };
  let settled = reconcileSessionEnhancedTraits(reconcileSessionPersonalSize(session, options), options);
  for (const [id, row] of Object.entries(settled.participants)) {
    if (!row.activeEnhancedTraits?.length) continue;
    const actor = encounter.participants[id];
    const sheet = loadSheet(id);
    settled = sheet && actor?.characterId === sheet.id && getEncounterParticipantUserId(actor) === sheet.userId
      ? pruneUnstableTraitSources(encounter, settled, id, sheet)
      : setEnhancedTraitSources(settled, id, []);
  }
  return settled;
}

export async function reconcileLoadedTraitSources(
  encounter: EncounterState,
  session: SessionState,
  loadSheet: (participantId: string) => Promise<CharacterDocument | null>,
) {
  const ids = Object.keys(session.participants).filter((id) => session.participants[id].activeEnhancedTraits?.length);
  if (!ids.length) return session;
  const sheets = new Map(await Promise.all(ids.map(async (id) => [id, await loadSheet(id)] as const)));
  return rehydrateEnhancedTraits(encounter, session, (id) => sheets.get(id) ?? null);
}
