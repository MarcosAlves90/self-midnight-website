import { hasEnvironmentalAirRestriction } from "@/modules/session-state/domain/air-restriction";
import { getInspirationModifier } from "../../session-state/domain/fortune-scene";
import {
  createCharacterSavingThrowModifier,
  getCharacterSavingThrowAbsentAbilities,
  type CharacterSavingThrowModifierRequest,
} from "../../combat-resolution/domain/create-character-saving-throw-modifier";
import {
  resolveSavingThrow,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applySessionEvent,
  hasSessionDebilitatedAbility,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";

export interface MoribundFortitudeCheckRequest {
  participantId: string;
  modifiers: readonly CheckModifier[];
}

export type MoribundFortitudeStatus = "continues" | "stabilized" | "dead";

export interface MoribundFortitudeCheckResult {
  request: MoribundFortitudeCheckRequest;
  resolution: SavingThrowResolution;
  status: MoribundFortitudeStatus;
  totalFailureDegrees: number;
  session: SessionState;
  events: readonly SessionEvent[];
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateSession(session: SessionState): void {
  if (typeof session !== "object" || session === null) {
    throw new Error("session state must be an object");
  }
  if (
    typeof session.participants !== "object" ||
    session.participants === null
  ) {
    throw new Error("session participants must be an object");
  }
}

function validateRequest(request: MoribundFortitudeCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("moribund fortitude request must be an object");
  }
  assertOwnProperties(
    request,
    ["participantId", "modifiers"],
    "moribund fortitude request fields must be own properties",
  );
  assertNonEmpty(
    request.participantId,
    "moribund fortitude participant id must not be empty",
  );
  if (!Array.isArray(request.modifiers)) {
    throw new Error("moribund fortitude modifiers must be a list");
  }
}

function getMoribundCondition(
  session: SessionState,
  participantId: string,
): ConditionInstance {
  const row = session.participants[participantId];
  if (row?.conditions.some(({ conditionId }) => conditionId === "morto" || conditionId === "dead"))
    throw new Error("Um personagem morto não faz mais testes de moribundo.");
  const condition = row?.conditions.find(
    (candidate) => candidate.conditionId === "moribundo",
  );
  if (condition === undefined) {
    throw new Error("participant must have moribundo condition");
  }
  return condition;
}

function replaceCondition(
  session: SessionState,
  condition: ConditionInstance,
): { session: SessionState; events: readonly SessionEvent[] } {
  const removeEvent: Extract<SessionEvent, { type: "remove-condition" }> = {
    type: "remove-condition",
    participantId: condition.participantId,
    conditionInstanceId: condition.id,
  };
  const removed = applySessionEvent(session, removeEvent);
  const applyEvent: Extract<SessionEvent, { type: "apply-condition" }> = {
    type: "apply-condition",
    condition,
  };
  const applied = applySessionEvent(removed.state, applyEvent);
  return {
    session: applied.state,
    events: [removeEvent, applyEvent],
  };
}

function replaceWithDeath(
  session: SessionState,
  condition: ConditionInstance,
): { session: SessionState; events: readonly SessionEvent[] } {
  const deadCondition = { ...condition };
  delete deadCondition.failureDegrees;
  deadCondition.conditionId = "morto";
  deadCondition.label = "Morto";
  deadCondition.duration = { kind: "permanent" };
  return replaceCondition(session, deadCondition);
}

export function hasDiehardAdvantage(
  character: CharacterSavingThrowModifierRequest["character"] | undefined,
): boolean {
  return character?.advantages?.some(
    ({ advantageId, ranks }) => advantageId === "duro_de_matar" && ranks === 1,
  ) ?? false;
}

export function getMoribundFortitudeModifiers(
  session: SessionState,
  participantId: string,
  character: CharacterSavingThrowModifierRequest["character"],
): readonly CheckModifier[] | undefined {
  const participant = session.participants[participantId];
  if (
    !participant ||
    participant.kind === "object" ||
    participant.noStamina === true ||
    participant.conditions.some(({ conditionId }) => conditionId === "morto" || conditionId === "dead")
  ) return undefined;
  const request = { character, save: "fortitude", session, participantId } as const;
  if (getCharacterSavingThrowAbsentAbilities(request).length > 0)
    return undefined;
  return [createCharacterSavingThrowModifier(request), ...getInspirationModifier(session, participantId)];
}

export function executeMoribundFortitudeCheck(
  session: SessionState,
  request: MoribundFortitudeCheckRequest,
  rollD20?: D20Roller,
): MoribundFortitudeCheckResult {
  validateSession(session);
  validateRequest(request);
  const condition = getMoribundCondition(session, request.participantId);
  const modifiers = [
    ...request.modifiers,
    ...(hasSessionDebilitatedAbility(session, request.participantId, "VIG")
      ? [{ label: "Vigor debilitado: evitar a morte", value: -5 }]
      : []),
  ];
  const resolution = resolveSavingThrow(
    {
      attackerId: request.participantId,
      targetId: request.participantId,
      effectId: "moribundo",
      save: "fortitude",
      modifiers,
      difficulty: { label: "CD de Fortitude", value: 15, kind: "cd" },
    },
    rollD20,
  );

  if (resolution.outcome === "resisted") {
    if (resolution.check.degree < 2 || hasEnvironmentalAirRestriction(session, request.participantId)) {
      return {
        request,
        resolution,
        status: "continues",
        totalFailureDegrees: condition.failureDegrees ?? 0,
        session,
        events: [],
      };
    }
    const removed = applySessionEvent(session, {
      type: "remove-condition",
      participantId: request.participantId,
      conditionInstanceId: condition.id,
    });
    return {
      request,
      resolution,
      status: "stabilized",
      totalFailureDegrees: condition.failureDegrees ?? 0,
      session: removed.state,
      events: [
        {
          type: "remove-condition",
          participantId: request.participantId,
          conditionInstanceId: condition.id,
        },
      ],
    };
  }

  const totalFailureDegrees =
    (condition.failureDegrees ?? 0) + Math.abs(resolution.check.degree);
  if (totalFailureDegrees >= 3) {
    const dead = replaceWithDeath(session, condition);
    return {
      request,
      resolution,
      status: "dead",
      totalFailureDegrees,
      session: dead.session,
      events: dead.events,
    };
  }

  const updated = replaceCondition(session, {
    ...condition,
    failureDegrees: totalFailureDegrees,
  });
  return {
    request,
    resolution,
    status: "continues",
    totalFailureDegrees,
    session: updated.session,
    events: updated.events,
  };
}
