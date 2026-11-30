import { setSensoryDefenseWindow } from "@/modules/power-uses/domain/sensory-defense-window";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { D20Roller } from "@/modules/check-resolution";
import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { executeSensoryChallenge, type PrivateChallengeState } from "./execute-sensory-challenge";
import { availableSensoryProfiles, executeSensoryContact } from "./execute-sensory-contact";
import { managePrivateSensoryEffect } from "./manage-private-sensory-effect";
import type { SensoryEncounterCommand } from "./sensory-encounter-command";
import { buildPrivateSensoryReceipt, type PrivateSensoryReceipt } from "./sensory-private-receipt";
import { assessEncounterSensoryPath, encounterSenses, reconcilePrivateSensoryEffects, type PrivateSensoryEffect } from "./sensory-scene-state";

type Encounter = EncounterDocument & { session: NonNullable<EncounterDocument["session"]> };

export type SensoryEffectMutation =
  | { readonly kind: "set"; readonly effect: PrivateSensoryEffect }
  | { readonly kind: "delete"; readonly actorId: string; readonly powerId: string };

export function isSensoryLedgerCommand(command: SensoryEncounterCommand): boolean {
  return command.kind !== "communicate" && command.kind !== "interpret";
}

export function isSensoryChallenge(command: SensoryEncounterCommand): command is Extract<SensoryEncounterCommand,
  { kind: "read-mind" | "settle-mind-reading" | "maintain-mind-reading" | "observe-illusion" }> {
  return command.kind === "read-mind" || command.kind === "settle-mind-reading" ||
    command.kind === "maintain-mind-reading" || command.kind === "observe-illusion";
}

export function executeSensoryAction(
  current: Encounter, command: SensoryEncounterCommand,
  actor: CharacterDocument, target: CharacterDocument | undefined, effects: readonly PrivateSensoryEffect[],
  challenge?: { prior?: PrivateChallengeState; informant?: PrivateChallengeState; roll: D20Roller },
): { state: EncounterDocument["state"]; receipt: PrivateSensoryReceipt; effectMutation?: SensoryEffectMutation;
     session?: Encounter["session"]; challenge?: PrivateChallengeState } {
  assertEncounterMutationAllowed(current.state);
  if (isSensoryChallenge(command)) {
    if (!target || !challenge) throw new Error("O teste sensorial precisa do alvo vinculado.");
    return executeSensoryChallenge(current, command, actor, target, effects, challenge.prior, challenge.informant, challenge.roll);
  }
  switch (command.kind) {
    case "communicate":
    case "interpret":
      return executeSensoryContact(current, command, actor, target);
    case "observe-sense": {
      if (current.version !== command.expectedVersion || !current.state.started || current.status !== "active" || !target)
        throw new Error("O encontro mudou. Confira a observação novamente.");
      const profiles = availableSensoryProfiles(current, command.actorId, actor);
      availableSensoryProfiles(current, command.targetId, target);
      const source = profiles.find((row) => row.powerId === command.powerId && (row.effect === "sentido-remoto" || row.effect === "sentidos"));
      const sense = encounterSenses(profiles).find((row) => row.id === command.observedSenseId);
      const remote = reconcilePrivateSensoryEffects(current, effects)
        .find((row) => row.kind === "remote" && row.actorId === command.actorId);
      if (!source || !sense ||
          (source.effect === "sentido-remoto" && (remote?.kind !== "remote" || remote.powerId !== source.powerId ||
            remote.rank !== source.rank || remote.type !== source.senseType || remote.type !== sense.type)) ||
          (source.effect === "sentidos" && (source.sense.id !== sense.id || !!remote)))
        throw new Error("O sentido escolhido não está disponível neste ponto de observação.");
      const measured = assessEncounterSensoryPath(current, effects, command.actorId, command.targetId, sense, command.path);
      return { state: current.state, receipt: buildPrivateSensoryReceipt(current, current.version + 1,
        command.actorId, command.targetId, { kind: "observation", result: measured.observation.state }) };
    }
    case "start-concealment":
    case "set-remote-origin":
    case "set-illusion":
    case "end-sensory-power": {
      const applied = managePrivateSensoryEffect(current, command, actor, effects);
      const posture = current.session.participants[command.actorId]?.activeSensoryDefense;
      const session = applied.effect?.kind === "remote"
        ? setSensoryDefenseWindow(current.session, command.actorId, {
          maintainedRound: applied.effect.maintainedRound, powerId: applied.effect.powerId,
        })
        : applied.effect === null && posture?.powerId === command.powerId
          ? setSensoryDefenseWindow(current.session, command.actorId) : current.session;
      return {
        state: applied.state, session,
        receipt: buildPrivateSensoryReceipt(current, current.version + 1, command.actorId, undefined,
          { kind: "sustained-effect", status: applied.effect === null ? "ended" : "active" }),
        effectMutation: applied.effect === null ? { kind: "delete", actorId: command.actorId, powerId: command.powerId } :
          { kind: "set", effect: applied.effect },
      };
    }
    default: throw new Error("A ação selecionada não está disponível.");
  }
}
