import type { D20Roller } from "../../check-resolution";
import {
  validateEncounterActionNature,
  type EncounterActionNature,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  assertEncounterActionAllowed,
  consumeEncounterAction,
  validateEncounterActionType,
} from "./consume-encounter-action";
import {
  resolveAid,
  type AidRequest,
  type AidResolution,
} from "../../combat-resolution";

export const AID_SOURCE = "aid";

export type AidBenefit = "attack" | "defense";

export interface AidExecutionRequest {
  aid: AidRequest;
  actionType: "standard";
  benefit?: AidBenefit;
  /** The chosen attack profile already applied conditions and Inspire. */
  contextModifiersIncluded?: true;
  actionNature?: EncounterActionNature;
}

export interface AidExecutionResult {
  request: AidExecutionRequest;
  resolution: AidResolution;
  encounter: EncounterState;
  action: EncounterEvent;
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

function validateRequest(request: AidExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("aid execution request must be an object");
  }
  assertOwnProperties(
    request,
    ["aid", "actionType"],
    "aid execution request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "actionNature") &&
    "actionNature" in request
  ) {
    throw new Error("aid execution request fields must be own properties");
  }
  if ("benefit" in request && (!Object.hasOwn(request, "benefit") ||
      (request.benefit !== undefined && request.benefit !== "attack" && request.benefit !== "defense")))
    throw new Error("aid benefit is invalid");
  validateEncounterActionType(request.actionType, "aid action type is invalid");
  if (request.actionType !== "standard") {
    throw new Error("aid action type must be standard");
  }
  validateEncounterActionNature(
    request.actionNature,
    "aid action nature is invalid",
  );
  if (typeof request.aid !== "object" || request.aid === null) {
    throw new Error("aid request must be an object");
  }
}

function validateSession(session: SessionState): void {
  if (typeof session !== "object" || session === null) {
    throw new Error("aid session state must be an object");
  }
  if (
    typeof session.participants !== "object" ||
    session.participants === null
  ) {
    throw new Error("aid session participants must be an object");
  }
}

function hasParticipant(
  participants: Readonly<Record<string, unknown>>,
  participantId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(participants, participantId);
}

function getNextModifierId(
  session: SessionState,
  participantId: string,
  targetId: string,
): string {
  const ids = new Set<string>();
  for (const participant of Object.values(session.participants)) {
    for (const condition of participant.conditions) ids.add(condition.id);
    for (const modifier of participant.temporaryModifiers) ids.add(modifier.id);
  }

  let index = 1;
  let id = AID_SOURCE + ":" + participantId + ":" + targetId + ":" + index;
  while (ids.has(id)) {
    index += 1;
    id = AID_SOURCE + ":" + participantId + ":" + targetId + ":" + index;
  }
  return id;
}

function createAidModifier(
  session: SessionState,
  aid: AidRequest,
  bonus: Exclude<AidResolution["bonus"], 0>,
  benefit: AidBenefit,
): Extract<SessionEvent, { type: "apply-temporary-modifier" }> {
  return {
    type: "apply-temporary-modifier",
    modifier: {
      id: getNextModifierId(session, aid.allyId, aid.targetId),
      participantId: aid.allyId,
      label: "Auxílio",
      value: bonus,
      appliesTo: [benefit === "defense" ? "defesa" : "ataque"],
      appliesToDescriptors: [aid.targetId],
      ...(benefit === "attack" ? { consumption: "next-applicable-check" as const } : {}),
      duration: { kind: "turns", remaining: 1 },
      source: AID_SOURCE,
    },
  };
}

export function executeAid(
  encounter: EncounterState,
  session: SessionState,
  request: AidExecutionRequest,
  rollD20?: D20Roller,
): AidExecutionResult {
  validateRequest(request);
  validateSession(session);
  assertNonEmpty(request.aid.supporterId, "aid supporter id must not be empty");
  assertNonEmpty(request.aid.allyId, "aid ally id must not be empty");
  assertNonEmpty(request.aid.targetId, "aid target id must not be empty");
  if (new Set([request.aid.supporterId, request.aid.allyId, request.aid.targetId]).size !== 3)
    throw new Error("aid requires distinct supporter, ally and opponent");
  if (!hasParticipant(session.participants, request.aid.supporterId)) {
    throw new Error("aid supporter must be a session participant");
  }
  if (!hasParticipant(session.participants, request.aid.allyId)) {
    throw new Error("aid ally must be a session participant");
  }
  if (!hasParticipant(encounter.participants, request.aid.supporterId)) {
    throw new Error("aid supporter must be an encounter participant");
  }
  if (!hasParticipant(encounter.participants, request.aid.allyId)) {
    throw new Error("aid ally must be an encounter participant");
  }
  if (!hasParticipant(encounter.participants, request.aid.targetId)) {
    throw new Error("aid target must be an encounter participant");
  }

  assertEncounterActionAllowed(
    encounter,
    request.aid.supporterId,
    request.actionType,
    session,
    undefined,
    request.actionNature,
  );

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.aid.supporterId,
    "ataque",
    [request.aid.targetId],
    undefined,
    { checkTrait: request.aid.checkTrait, includeContext: request.contextModifiersIncluded !== true },
  );
  const resolution = resolveAid(
    {
      ...request.aid,
      modifiers: [...request.aid.modifiers, ...temporary.modifiers],
    },
    rollD20,
  );
  const consumed = consumeEncounterAction(
    encounter,
    request.aid.supporterId,
    request.actionType,
    temporary.state,
    undefined,
    request.actionNature,
  );

  let nextSession = temporary.state;
  const events = [...temporary.events];
  if (resolution.bonus !== 0) {
    const event = createAidModifier(nextSession, request.aid, resolution.bonus, request.benefit ?? "attack");
    nextSession = applySessionEvent(nextSession, event).state;
    events.push(event);
  }

  return {
    request,
    resolution,
    encounter: consumed.encounter,
    action: consumed.action,
    session: nextSession,
    events,
  };
}
