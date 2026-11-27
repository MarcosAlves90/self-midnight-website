import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import {
  applyEncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  commitEncounterReadyReaction,
  setEncounterReady,
  type ReadyActionKind,
} from "@/modules/encounter-state/domain/ready-maneuver";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";

export type ReadyInput = { actorId: string; expectedVersion: number } & (
  | {
      operation: "declare";
      actionKind: ReadyActionKind;
      action: string;
      trigger: string;
    }
  | { operation: "confirm-adjudicated"; activeId: string }
);

export function parseReadyInput(raw: unknown): ReadyInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Ação preparada inválida.");
  const input = raw as Record<string, unknown>;
  const { actorId, expectedVersion, operation } = input;
  const id = (value: unknown): value is string =>
    typeof value === "string" &&
    value.trim() !== "" &&
    value.trim() === value &&
    value.length <= 240;
  if (
    !id(actorId) ||
    typeof expectedVersion !== "number" ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 1
  )
    throw new Error("Informe o personagem e uma versão válida.");
  const exact = (...args: string[]) => {
    const fields = ["actorId", "expectedVersion", "operation", ...args];
    return (
      Object.keys(input).length === fields.length &&
      fields.every((field) => Object.hasOwn(input, field))
    );
  };
  const base = { actorId, expectedVersion };
  if (operation === "declare" && exact("actionKind", "action", "trigger")) {
    const { action, trigger, actionKind } = input;
    if (
      typeof action === "string" &&
      typeof trigger === "string" &&
      action.trim().length > 0 &&
      action.trim().length <= 200 &&
      trigger.trim().length > 0 &&
      trigger.trim().length <= 200 &&
      (actionKind === "standard" ||
        actionKind === "move" ||
        actionKind === "free")
    ) {
      return {
        ...base,
        operation,
        actionKind,
        action: action.trim(),
        trigger: trigger.trim(),
      };
    }
  }
  if (
    operation === "confirm-adjudicated" &&
    exact("activeId") &&
    id(input.activeId) &&
    input.activeId !== actorId
  ) {
    return { ...base, operation, activeId: input.activeId };
  }
  throw new Error("Campos da ação preparada inválidos.");
}

export function executeReadyCommand(
  encounter: EncounterState,
  session: SessionState,
  input: ReadyInput,
): EncounterState {
  assertEncounterMutationAllowed(encounter);
  const { actorId } = input;
  if (session.participants[actorId]?.kind !== "character")
    throw new Error("O personagem não está disponível na sessão.");

  if (input.operation === "declare") {
    assertEncounterActionAllowed(encounter, actorId, "standard", session);
    const spent = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: actorId,
      actionType:
        getSessionActionRestriction(session, actorId) === "dazed"
          ? "full"
          : "standard",
    }).state;
    return setEncounterReady(spent, actorId, input);
  }

  const action = encounter.participants[actorId]?.readiedAction;
  if (!action) throw new Error("Não há ação preparada válida.");
  // This branch explicitly records a narrative action resolved by the GM
  // at the table. It cannot bypass a dedicated damage or movement endpoint.
  if (getSessionActionRestriction(session, actorId) === "stunned")
    throw new Error("O personagem não pode realizar a reação.");
  const reacted = commitEncounterReadyReaction(
    encounter,
    actorId,
    input.activeId,
  );
  return {
    ...reacted,
    lastReady: {
      actorId,
      duringParticipantId: input.activeId,
      round: encounter.round,
      action: action.action,
      trigger: action.trigger,
      actionKind: action.actionKind,
    },
  };
}
