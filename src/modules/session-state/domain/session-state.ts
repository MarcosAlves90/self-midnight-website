import type {
  ConditionDuration,
  ConditionInstance,
  ParticipantSessionState,
  SessionEvent,
  SessionState,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateConditionDuration(duration: ConditionDuration): void {
  if (typeof duration !== "object" || duration === null) {
    throw new Error("condition duration must be an object");
  }

  if (duration.kind === "rounds") {
    if (!Number.isInteger(duration.remaining) || duration.remaining < 0) {
      throw new Error(
        "condition duration remaining must be a non-negative integer",
      );
    }
    return;
  }

  if (
    duration.kind !== "scene" &&
    duration.kind !== "until-recovery" &&
    duration.kind !== "permanent"
  ) {
    throw new Error("condition duration kind is invalid");
  }
}

function validateCondition(condition: ConditionInstance): void {
  if (
    typeof condition !== "object" ||
    condition === null ||
    typeof condition.components === "undefined"
  ) {
    throw new Error("condition must be an object");
  }

  if (
    typeof condition.id !== "string" ||
    typeof condition.participantId !== "string" ||
    typeof condition.conditionId !== "string" ||
    condition.id.trim() === "" ||
    condition.participantId.trim() === "" ||
    condition.conditionId.trim() === ""
  ) {
    throw new Error("condition identifiers must not be empty");
  }

  assertNonEmpty(condition.label, "condition label must be a non-empty string");
  if (condition.source !== undefined) {
    assertNonEmpty(
      condition.source,
      "condition source must be a non-empty string",
    );
  }

  if (
    !Array.isArray(condition.components) ||
    condition.components.length === 0 ||
    condition.components.some(
      (component) => typeof component !== "string" || component.trim() === "",
    )
  ) {
    throw new Error("condition components must contain non-empty values");
  }

  if (
    condition.stage !== undefined &&
    (!Number.isInteger(condition.stage) || condition.stage <= 0)
  ) {
    throw new Error("condition stage must be a positive integer");
  }

  if (condition.duration !== undefined) {
    validateConditionDuration(condition.duration);
  }
}

function validateConsequenceEvent(event: {
  participantId: string;
  amount: number;
}): void {
  assertNonEmpty(event.participantId, "participant id must not be empty");
  if (!Number.isInteger(event.amount) || event.amount <= 0) {
    throw new Error("consequence amount must be a positive integer");
  }
}

function emptyParticipant(): ParticipantSessionState {
  return { conditions: [], damage: 0, fatigue: 0 };
}

function cloneCondition(condition: ConditionInstance): ConditionInstance {
  const copy: ConditionInstance = {
    ...condition,
    components: [...condition.components],
  };

  if (condition.duration !== undefined) {
    copy.duration = { ...condition.duration };
  }

  return copy;
}

function cloneParticipant(
  participant: ParticipantSessionState,
): ParticipantSessionState {
  return {
    ...participant,
    conditions: participant.conditions.map(cloneCondition),
  };
}

function withParticipant(
  state: SessionState,
  participantId: string,
  participant: ParticipantSessionState,
): SessionState {
  return {
    participants: {
      ...state.participants,
      [participantId]: participant,
    },
  };
}

function hasConditionInstanceId(state: SessionState, conditionId: string) {
  return Object.values(state.participants).some((participant) =>
    participant.conditions.some((condition) => condition.id === conditionId),
  );
}

export function createSessionState(): SessionState {
  return { participants: {} };
}

export function advanceConditionDurations(state: SessionState): SessionState {
  const participants: Record<string, ParticipantSessionState> = {};

  for (const [participantId, participant] of Object.entries(
    state.participants,
  )) {
    participants[participantId] = {
      ...participant,
      conditions: participant.conditions.flatMap((condition) => {
        if (condition.duration?.kind !== "rounds") {
          return [cloneCondition(condition)];
        }

        if (condition.duration.remaining <= 1) {
          return [];
        }

        return [
          {
            ...cloneCondition(condition),
            duration: {
              kind: "rounds",
              remaining: condition.duration.remaining - 1,
            },
          },
        ];
      }),
    };
  }

  return { participants };
}

export function applySessionEvent(
  state: SessionState,
  event: SessionEvent,
): { state: SessionState; changed: boolean } {
  switch (event.type) {
    case "apply-condition": {
      validateCondition(event.condition);
      if (hasConditionInstanceId(state, event.condition.id)) {
        throw new Error("condition instance id must be unique");
      }
      const participant = state.participants[event.condition.participantId];
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();

      nextParticipant.conditions = [
        ...nextParticipant.conditions,
        cloneCondition(event.condition),
      ];

      return {
        state: withParticipant(
          state,
          event.condition.participantId,
          nextParticipant,
        ),
        changed: true,
      };
    }

    case "remove-condition": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(
        event.conditionInstanceId,
        "condition instance id must not be empty",
      );
      const participant = state.participants[event.participantId];
      if (
        participant === undefined ||
        !participant.conditions.some(
          (condition) => condition.id === event.conditionInstanceId,
        )
      ) {
        return { state, changed: false };
      }

      const nextParticipant = cloneParticipant(participant);
      nextParticipant.conditions = nextParticipant.conditions.filter(
        (condition) => condition.id !== event.conditionInstanceId,
      );
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "record-damage": {
      validateConsequenceEvent(event);
      const participant = state.participants[event.participantId];
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();
      nextParticipant.damage += event.amount;
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "record-fatigue": {
      validateConsequenceEvent(event);
      const participant = state.participants[event.participantId];
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();
      nextParticipant.fatigue += event.amount;
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    default:
      throw new Error("session event type is invalid");
  }
}
