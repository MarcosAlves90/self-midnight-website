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
  const clone: Record<string, EncounterParticipant> = {};

  for (const [id, participant] of Object.entries(participants)) {
    clone[id] = cloneParticipant(participant);
  }

  return clone;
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

      return left.id.localeCompare(right.id);
    })
    .map((participant) => participant.id);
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
  switch (event.type) {
    case "add-participant": {
      assertNotStarted(state);
      validateParticipant(event.participant);

      if (state.participants[event.participant.id] !== undefined) {
        throw new Error("participant id must be unique");
      }

      const participants = cloneParticipants(state.participants);
      participants[event.participant.id] = cloneParticipant(event.participant);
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

      if (state.participants[event.participantId] === undefined) {
        return { state, changed: false };
      }

      assertNotStarted(state);
      const participants = cloneParticipants(state.participants);
      delete participants[event.participantId];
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

      const participant = state.participants[event.participantId];
      if (participant === undefined) {
        throw new Error("participant was not found");
      }

      const participants = cloneParticipants(state.participants);
      participants[event.participantId] = {
        ...participant,
        initiative: event.initiative,
        ...(event.tiebreaker === undefined
          ? {}
          : { tiebreaker: event.tiebreaker }),
      };
      return {
        state: {
          ...state,
          participants,
          initiativeOrder: sortParticipantIds(participants),
        },
        changed: true,
      };
    }

    case "start-encounter": {
      if (state.started) {
        return { state, changed: false };
      }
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
