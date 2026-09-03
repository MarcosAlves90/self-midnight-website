import type {
  EncounterEvent,
  EncounterParticipant,
  EncounterState,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertInteger(value: unknown, message: string): void {
  if (!Number.isInteger(value) || !Number.isFinite(value)) {
    throw new Error(message);
  }
}

function validateParticipant(participant: EncounterParticipant): void {
  if (typeof participant !== "object" || participant === null) {
    throw new Error("participant must be an object");
  }

  if (
    !Object.prototype.hasOwnProperty.call(participant, "id") ||
    !Object.prototype.hasOwnProperty.call(participant, "label") ||
    !Object.prototype.hasOwnProperty.call(participant, "initiative")
  ) {
    throw new Error("participant fields must be own properties");
  }

  assertNonEmpty(participant.id, "participant id must be a non-empty string");
  assertNonEmpty(
    participant.label,
    "participant label must be a non-empty string",
  );
  assertInteger(
    participant.initiative,
    "participant initiative must be a finite integer",
  );

  if (participant.tiebreaker !== undefined) {
    assertInteger(
      participant.tiebreaker,
      "participant tiebreaker must be a finite integer",
    );
  }
}

function cloneParticipant(
  participant: EncounterParticipant,
): EncounterParticipant {
  return { ...participant };
}

function cloneParticipants(
  participants: Readonly<Record<string, EncounterParticipant>>,
): Record<string, EncounterParticipant> {
  return Object.fromEntries(
    Object.entries(participants).map(([id, participant]) => [
      id,
      cloneParticipant(participant),
    ]),
  );
}

function cloneState(state: EncounterState): EncounterState {
  return {
    ...state,
    participants: cloneParticipants(state.participants),
    initiativeOrder: [...state.initiativeOrder],
  };
}

function sortParticipantIds(
  participants: Readonly<Record<string, EncounterParticipant>>,
): string[] {
  return Object.values(participants)
    .sort((left, right) => {
      if (left.initiative !== right.initiative) {
        return right.initiative - left.initiative;
      }

      const leftTiebreaker = left.tiebreaker ?? 0;
      const rightTiebreaker = right.tiebreaker ?? 0;
      if (leftTiebreaker !== rightTiebreaker) {
        return rightTiebreaker - leftTiebreaker;
      }

      if (left.id < right.id) return -1;
      if (left.id > right.id) return 1;
      return 0;
    })
    .map((participant) => participant.id);
}

function hasOwnParticipant(
  participants: Readonly<Record<string, EncounterParticipant>>,
  participantId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(participants, participantId);
}

function assertValidInitiativeOrder(state: EncounterState): void {
  const participantIds = Object.keys(state.participants);
  const order = state.initiativeOrder;
  const uniqueIds = new Set(order);

  if (
    order.length !== participantIds.length ||
    uniqueIds.size !== order.length ||
    order.some((participantId) =>
      !hasOwnParticipant(state.participants, participantId),
    )
  ) {
    throw new Error("initiative order must match participants");
  }
}

function withParticipant(
  participants: Readonly<Record<string, EncounterParticipant>>,
  participantId: string,
  participant: EncounterParticipant,
): Record<string, EncounterParticipant> {
  return Object.fromEntries([
    ...Object.entries(participants),
    [participantId, participant],
  ]);
}

function assertNotStarted(state: EncounterState): void {
  if (state.started) {
    throw new Error("encounter has already started");
  }
}

export function createEncounterState(id: string): EncounterState {
  assertNonEmpty(id, "encounter id must be a non-empty string");

  return {
    id,
    started: false,
    round: 0,
    participants: {},
    initiativeOrder: [],
    activeParticipantId: null,
  };
}

export function applyEncounterEvent(
  state: EncounterState,
  event: EncounterEvent,
): { state: EncounterState; changed: boolean } {
  if (typeof event !== "object" || event === null) {
    throw new Error("encounter event must be an object");
  }

  switch (event.type) {
    case "add-participant": {
      assertNotStarted(state);
      validateParticipant(event.participant);

      if (hasOwnParticipant(state.participants, event.participant.id)) {
        throw new Error("participant id must be unique");
      }

      const participants = withParticipant(
        cloneParticipants(state.participants),
        event.participant.id,
        cloneParticipant(event.participant),
      );
      return {
        state: {
          ...state,
          participants,
          initiativeOrder: sortParticipantIds(participants),
        },
        changed: true,
      };
    }

    case "remove-participant": {
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertNotStarted(state);

      if (!hasOwnParticipant(state.participants, event.participantId)) {
        return { state, changed: false };
      }

      const participants = Object.fromEntries(
        Object.entries(state.participants)
          .filter(([participantId]) => participantId !== event.participantId)
          .map(([participantId, participant]) => [
            participantId,
            cloneParticipant(participant),
          ]),
      );
      return {
        state: {
          ...state,
          participants,
          initiativeOrder: sortParticipantIds(participants),
        },
        changed: true,
      };
    }

    case "set-initiative": {
      assertNotStarted(state);
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertInteger(
        event.initiative,
        "participant initiative must be a finite integer",
      );
      if (event.tiebreaker !== undefined) {
        assertInteger(
          event.tiebreaker,
          "participant tiebreaker must be a finite integer",
        );
      }

      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      const participant = state.participants[event.participantId];

      const participants = cloneParticipants(state.participants);
      const updatedParticipant = {
        ...participant,
        initiative: event.initiative,
        ...(event.tiebreaker === undefined
          ? {}
          : { tiebreaker: event.tiebreaker }),
      };
      const updatedParticipants = withParticipant(
        participants,
        event.participantId,
        updatedParticipant,
      );
      return {
        state: {
          ...state,
          participants: updatedParticipants,
          initiativeOrder: sortParticipantIds(updatedParticipants),
        },
        changed: true,
      };
    }

    case "start-encounter": {
      if (state.started) {
        return { state, changed: false };
      }
      assertValidInitiativeOrder(state);
      if (state.initiativeOrder.length === 0) {
        throw new Error("encounter must have participants before starting");
      }

      const nextState = cloneState(state);
      nextState.started = true;
      nextState.round = 1;
      nextState.activeParticipantId = nextState.initiativeOrder[0];
      return { state: nextState, changed: true };
    }

    case "advance-turn": {
      if (!state.started) {
        throw new Error("encounter must be started before advancing a turn");
      }
      assertValidInitiativeOrder(state);

      const activeIndex = state.initiativeOrder.indexOf(
        state.activeParticipantId ?? "",
      );
      if (activeIndex === -1) {
        throw new Error("active participant is not in initiative order");
      }

      const wrapsRound = activeIndex === state.initiativeOrder.length - 1;
      const nextState = cloneState(state);
      nextState.activeParticipantId = state.initiativeOrder[
        wrapsRound ? 0 : activeIndex + 1
      ];
      if (wrapsRound) {
        nextState.round += 1;
      }
      return { state: nextState, changed: true };
    }

    default:
      throw new Error("encounter event type is invalid");
  }
}
