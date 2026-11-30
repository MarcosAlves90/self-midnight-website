import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  isValidEncounterPosition,
  type EncounterState,
  type EncounterPosition,
} from "@/modules/encounter-state";
import {
  findEncounterGrabHold,
  projectEncounterGrabMovement,
} from "@/modules/encounter-state/domain/grab-maneuver";
import { getEnvironmentSpeedReduction } from "./execute-scene-environment";
import { assertGrabMovementPath } from "./grab-movement";
import { getCombatMovementFeet, getGroundMovementRank } from "./prepare-ground-charge";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  commitEncounterReadyReaction,
  setEncounterReady,
  type ReadyActionKind,
} from "@/modules/encounter-state/domain/ready-maneuver";
import {
  getSessionActionRestriction,
  isParalyzedCondition,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";

export type ReadyInput = { actorId: string; expectedVersion: number } & (
  | {
      operation: "declare";
      actionKind: ReadyActionKind;
      action: string;
      trigger: string;
      destination?: EncounterPosition;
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
  const hasDestination = Object.hasOwn(input, "destination");
  if (
    operation === "declare" &&
    exact(
      "actionKind",
      "action",
      "trigger",
      ...(hasDestination ? ["destination"] : []),
    )
  ) {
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
      let destination: EncounterPosition | undefined;
      if (hasDestination) {
        const data = input.destination as Partial<EncounterPosition> | null;
        if (
          actionKind !== "move" ||
          !data ||
          typeof data !== "object" ||
          Array.isArray(data) ||
          Object.keys(data).length !== 2 ||
          !Object.hasOwn(data, "x") ||
          !Object.hasOwn(data, "y") ||
          typeof data.x !== "number" ||
          typeof data.y !== "number" ||
          !Number.isSafeInteger(data.x) ||
          !Number.isSafeInteger(data.y)
        )
          throw new Error("Apenas movimento no mapa aceita um destino válido.");
        destination = { x: data.x, y: data.y };
      }
      return {
        ...base,
        operation,
        actionKind,
        ...(destination === undefined ? {} : { destination }),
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

export function getReadyMovementDestination(encounter: EncounterState, input: ReadyInput) {
  return input.operation === "declare"
    ? input.destination
    : encounter.participants[input.actorId]?.readiedAction?.destination;
}

export function executeReadyCommand(
  encounter: EncounterState,
  session: SessionState,
  input: ReadyInput,
  character?: Pick<CharacterDocument, "powers" | "assets">,
): EncounterState {
  assertEncounterMutationAllowed(encounter);
  const { actorId } = input;
  if (session.participants[actorId]?.kind !== "character")
    throw new Error("O personagem não está disponível na sessão.");

  if (input.operation === "declare") {
    if (input.destination)
      assertReadyMovement(encounter, session, actorId, input.destination, character);
    assertEncounterActionAllowed(encounter, actorId, "standard", session);
    const spent = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: actorId,
      actionType: "standard",
    }, session).state;
    return setEncounterReady(spent, actorId, input);
  }

  const action = encounter.participants[actorId]?.readiedAction;
  if (!action) throw new Error("Não há ação preparada válida.");
  // This branch explicitly records a narrative action resolved by the GM
  // at the table. It cannot bypass a dedicated damage or movement endpoint.
  if (getSessionActionRestriction(session, actorId) === "stunned")
    throw new Error("O personagem não pode realizar a reação.");
  assertSessionActionAllowed(session, actorId, "reaction", action.destination ? "physical" : undefined);
  if (action.destination)
    assertReadyMovement(encounter, session, actorId, action.destination, character);
  const reacted = commitEncounterReadyReaction(
    encounter,
    actorId,
    input.activeId,
  );
  const final = action.destination
    ? applyEncounterEvent(
        reacted,
        {
          type: "set-position",
          participantId: actorId,
          position: action.destination,
        },
        session,
      ).state
    : reacted;
  return {
    ...final,
    lastReady: {
      actorId,
      duringParticipantId: input.activeId,
      round: encounter.round,
      action: action.action,
      trigger: action.trigger,
      actionKind: action.actionKind,
      ...(action.destination === undefined
        ? {}
        : { destination: { ...action.destination } }),
    },
  };
}

function assertReadyMovement(
  encounter: EncounterState,
  session: SessionState,
  participantId: string,
  destination: EncounterPosition,
  character?: Pick<CharacterDocument, "powers" | "assets">,
) {
  const actor = encounter.participants[participantId];
  const movement = projectEncounterGrabMovement(
    encounter,
    session,
    participantId,
  );
  if (
    !actor ||
    !isValidEncounterPosition(actor.position) ||
    actor.ridingVehicleParticipantId ||
    (actor.vehicleAssetId && actor.vehicleControlMode !== "remote") ||
    movement === "immobile" ||
    findEncounterGrabHold(encounter, participantId) ||
    session.participants[participantId]?.conditions.some(
      ({ conditionId }) =>
        isProneCondition(conditionId) || isParalyzedCondition(conditionId),
    )
  )
    throw new Error("O personagem não pode se deslocar no mapa.");
  if (Object.values(encounter.participants).some((row) =>
    row.id !== participantId && row.position?.x === destination.x && row.position.y === destination.y))
    throw new Error("O destino da reação preparada está ocupado.");
  assertGrabMovementPath(
    encounter,
    actor.position,
    destination,
    getCombatMovementFeet(
      getGroundMovementRank(character, { session, participantId, suppressions: encounter.nullifySuppressions }),
      getEnvironmentSpeedReduction(encounter, session, actor.position, destination) + (movement === "hindered" ? 1 : 0),
    ),
  );
}
