import type { D20Roller } from "@/modules/check-resolution";
import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { executeSensoryChallenge, type PrivateChallengeState } from "./execute-sensory-challenge";
import { executeSensoryContact } from "./execute-sensory-contact";
import { managePrivateSensoryEffect } from "./manage-private-sensory-effect";
import type { SensoryEncounterCommand } from "./sensory-encounter-command";
import { buildPrivateSensoryReceipt, type PrivateSensoryReceipt } from "./sensory-private-receipt";
import type { PrivateSensoryEffect } from "./sensory-scene-state";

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
  if (isSensoryChallenge(command)) {
    if (!target || !challenge) throw new Error("O teste sensorial precisa do alvo vinculado.");
    return executeSensoryChallenge(current, command, actor, target, effects, challenge.prior, challenge.informant, challenge.roll);
  }
  switch (command.kind) {
    case "communicate":
    case "interpret":
      return executeSensoryContact(current, command, actor, target);
    case "start-concealment":
    case "set-remote-origin":
    case "set-illusion":
    case "end-sensory-power": {
      const applied = managePrivateSensoryEffect(current, command, actor, effects);
      return {
        state: applied.state,
        receipt: buildPrivateSensoryReceipt(current, current.version + 1, command.actorId, undefined,
          { kind: "sustained-effect", status: applied.effect === null ? "ended" : "active" }),
        effectMutation: applied.effect === null ? { kind: "delete", actorId: command.actorId, powerId: command.powerId } :
          { kind: "set", effect: applied.effect },
      };
    }
    default: throw new Error("A ação selecionada não está disponível.");
  }
}
