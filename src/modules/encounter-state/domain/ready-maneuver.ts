import type { EncounterPosition, EncounterState } from "./types";

export type ReadyActionKind = "standard" | "move" | "free";
export interface EncounterReadyAction {
  actionKind: ReadyActionKind;
  action: string;
  trigger: string;
  declaredRound: number;
  destination?: EncounterPosition;
}

export function expireEncounterReady(
  encounter: EncounterState,
  participantId: string,
): EncounterState {
  const participant = Object.hasOwn(encounter.participants, participantId)
    ? encounter.participants[participantId]
    : undefined;
  if (!participant?.readiedAction) return encounter;
  const next = { ...participant };
  delete next.readiedAction;
  return {
    ...encounter,
    participants: { ...encounter.participants, [participantId]: next },
  };
}

export function setEncounterReady(
  encounter: EncounterState,
  participantId: string,
  declaration: Omit<EncounterReadyAction, "declaredRound">,
): EncounterState {
  const participant = Object.hasOwn(encounter.participants, participantId)
    ? encounter.participants[participantId]
    : undefined;
  const action = declaration.action.trim();
  const trigger = declaration.trigger.trim();
  if (
    !encounter.started ||
    encounter.activeParticipantId !== participantId ||
    !participant ||
    participant.kind === "object" ||
    participant.readiedAction
  )
    throw new Error("Preparar exige o turno ativo e não acumula ações.");
  if (
    !["standard", "move", "free"].includes(declaration.actionKind) ||
    action.length === 0 ||
    action.length > 200 ||
    trigger.length === 0 ||
    trigger.length > 200
  )
    throw new Error("Informe uma ação e um gatilho com até 200 caracteres.");
  return {
    ...encounter,
    participants: {
      ...encounter.participants,
      [participantId]: {
        ...participant,
        readiedAction: {
          actionKind: declaration.actionKind,
          action,
          trigger,
          declaredRound: encounter.round,
          ...(declaration.destination
            ? { destination: { ...declaration.destination } }
            : {}),
        },
      },
    },
  };
}

// The adjudicated reaction happens before this point in initiative. Keep the
// current combatant active, but the readied combatant's next full turn will be
// at this new place in the following round, rather than at its previous slot.
export function commitEncounterReadyReaction(
  encounter: EncounterState,
  participantId: string,
  expectedActiveId: string,
): EncounterState {
  const participant = Object.hasOwn(encounter.participants, participantId)
    ? encounter.participants[participantId]
    : undefined;
  if (
    !encounter.started ||
    !participant?.readiedAction ||
    participantId === expectedActiveId ||
    encounter.activeParticipantId !== expectedActiveId ||
    !encounter.initiativeOrder.includes(participantId)
  )
    throw new Error("A janela para essa ação preparada terminou.");
  const order = encounter.initiativeOrder.filter((id) => id !== participantId);
  const point = order.indexOf(expectedActiveId);
  if (point < 0) throw new Error("A iniciativa da reação não está disponível.");
  order.splice(point, 0, participantId);
  const after = expireEncounterReady(encounter, participantId);
  // Delayed indices identify the original place in the current order; keep
  // them aligned for all actors whose position changed in this reaction.
  const delayed = Object.fromEntries(
    Object.entries(after.delayedTurnsByParticipant ?? {}).map(([id, value]) => [
      id,
      { ...value, initiativeIndex: order.indexOf(id) },
    ]),
  );
  return {
    ...after,
    initiativeOrder: order,
    ...(Object.keys(delayed).length === 0
      ? {}
      : { delayedTurnsByParticipant: delayed }),
  };
}
