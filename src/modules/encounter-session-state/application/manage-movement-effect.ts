import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { EncounterState } from "@/modules/encounter-state/domain/types";
import {
  applyMovementEffectOperation,
  type MovementEffectOperation,
} from "@/modules/power-uses/domain/maintained-movement";
import { movementEffectSourceAvailable, updateMovementEffects } from "@/modules/power-uses/domain/movement-effect-session";
import { protectionCanTakeFreeAction } from "@/modules/power-uses/domain/maintained-protection";
import type { SessionState } from "@/modules/session-state/domain/types";

export interface ManageMovementEffectCommand {
  type: "manage-movement-effect";
  participantId: string;
  powerId: string;
  operation: MovementEffectOperation;
  expectedVersion: number;
}

export function manageMovementEffect(
  encounter: EncounterState, session: SessionState, version: number, command: ManageMovementEffectCommand,
): { state: EncounterState; session: SessionState } {
  if (version !== command.expectedVersion) throw new Error("A versão do encontro mudou.");
  if (!encounter.started || encounter.activeParticipantId !== command.participantId)
    throw new Error("O movimento só pode ser ajustado no turno do personagem.");
  const { participantId, powerId, operation } = command;
  const effect = Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId]?.movementEffects?.find((item) => item.powerId === powerId)
    : undefined;
  if (!effect) throw new Error("Poder de movimento não encontrado na sessão.");
  if (operation !== "activate" && operation !== "maintain" && operation !== "end")
    throw new Error("Operação de movimento inválida.");
  const resolved = applyMovementEffectOperation(effect, operation, encounter.round,
    protectionCanTakeFreeAction(session, participantId),
    movementEffectSourceAvailable(session, participantId, powerId, encounter.nullifySuppressions));
  if (effect === resolved) return { state: encounter, session };
  const spent = consumeEncounterAction(encounter, participantId, "free", session, undefined, "physical");
  return {
    state: spent.encounter,
    session: updateMovementEffects(session, participantId, (item) => item === effect ? resolved : item),
  };
}
