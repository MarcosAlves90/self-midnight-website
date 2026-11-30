import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { getEnvironmentRadiusFeet } from "@/modules/encounter-state/domain/scene-environment-field";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { readSceneControlProfile } from "@/modules/power-uses/domain/scene-control-profile";
import type { SessionState } from "@/modules/session-state";
import { listBasicVariableChoices } from "./execute-scene-variable";

type Shared = { readonly powerId: string; readonly name: string; readonly rank: number; readonly current: boolean };
export type SceneControlOption = Shared & (
  | { readonly kind: "environment"; readonly radius: number; readonly mode: string; readonly tier: number }
  | { readonly kind: "summon"; readonly canConfirmRecovery: boolean; readonly order?: string }
  | { readonly kind: "variable"; readonly pool: number; readonly activeNames?: readonly string[]; readonly choices: readonly { id: string; name: string; cost: number }[] }
);

const labels = { heat: "Calor", cold: "Frio", "impeded-movement": "Movimento impedido", light: "Luz", visibility: "Visibilidade" };

export function listSceneControlOptions(
  encounter: EncounterState, session: SessionState, sheet: CharacterDocument, actorId: string | undefined,
  isOwnGM: boolean, online: boolean,
): readonly SceneControlOption[] {
  const actor = actorId && Object.hasOwn(encounter.participants, actorId) ? encounter.participants[actorId] : undefined;
  if (!actorId || !actor || actor.characterId !== sheet.id || getEncounterParticipantUserId(actor) !== sheet.userId ||
      session.participants[actorId]?.kind !== "character" || !encounter.started) return [];
  return sheet.powers.flatMap((power): SceneControlOption[] => {
    if (sheet.powers.filter((entry) => entry.id === power.id).length !== 1 ||
        !isEncounterDevicePowerAvailable(encounter, session, actorId, power.id) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, actorId, power.id)) return [];
    const setup = readSceneControlProfile(power);
    if (!setup) return [];
    const { powerId, rank, kind } = setup;
    const base = { powerId, name: power.name, rank };
    if (kind === "environment" && actorId === encounter.activeParticipantId) {
      return [{ ...base, kind, radius: getEnvironmentRadiusFeet(rank)!, mode: labels[setup.mode], tier: setup.tier,
        current: encounter.activeSceneEnvironment?.some((field) => field.participantId === actorId && field.powerId === powerId) ?? false }];
    }
    if (kind === "summon" && isOwnGM && online) {
      const retired = encounter.retiredSceneSummons?.find((row) => row.casterId === actorId && row.powerId === powerId);
      const canConfirmRecovery = !!retired && !retired.canReturn && !retired.permanentlyUnavailable &&
        !Object.hasOwn(encounter.participants, retired.token);
      if (actorId !== encounter.activeParticipantId && !canConfirmRecovery) return [];
      const active = encounter.sceneSummons?.find((row) =>
        row.casterId === actorId && row.powerId === powerId && !row.retiring);
      return [{ ...base, kind, canConfirmRecovery, current: !!active, ...(active?.order ? { order: active.order } : {}) }];
    }
    if (kind === "variable" && isOwnGM && actorId === encounter.activeParticipantId) {
      const choices = listBasicVariableChoices(setup.scope, rank).map(({ id, name, computedCost }) => ({ id, name, cost: computedCost }));
      const active = session.participants[actorId].activeEnhancedTraits?.find((row) => row.powerId === powerId);
      const activeNames = active?.additions.flatMap(({ traitId, rank }) => {
        const choice = choices.find((entry) => entry.id === traitId + ":" + rank);
        return choice ? [choice.name] : [];
      }) ?? [];
      if (choices.length) return [{ ...base, kind, choices, pool: rank * 5, current: !!active, activeNames }];
    }
    return [];
  });
}
