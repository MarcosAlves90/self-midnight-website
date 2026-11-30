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
  const options = { currentRound: encounter.round, completedOwnTurn, suppressions: encounter.nullifySuppressions };
  const personal = reconcileSessionPersonalForms(
    reconcileSessionEnhancedTraits(reconcileSessionPersonalSize(session, options), options), options,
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
