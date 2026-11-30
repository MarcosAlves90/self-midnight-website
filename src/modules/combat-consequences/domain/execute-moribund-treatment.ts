import { hasEnvironmentalAirRestriction } from "@/modules/session-state/domain/air-restriction";
import {
  resolveCharacterSkillCheckOutcome,
  type CharacterSkillCheckOutcome,
} from "../../skill-resolution";
import type { Attribute, Skill } from "@/lib/types/character";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";

const TREATMENT_SKILL_ID = "TRATAMENTO";
const TREATMENT_DIFFICULTY = {
  label: "CD de Tratamento",
  value: 15,
  kind: "cd" as const,
};

export interface MoribundTreatmentRequest {
  actorId: string;
  targetId: string;
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  modifiers?: readonly CheckModifier[];
}

export type MoribundTreatmentStatus = "continues" | "stabilized";

export interface MoribundTreatmentResult {
  request: MoribundTreatmentRequest;
  resolution: CharacterSkillCheckOutcome;
  status: MoribundTreatmentStatus;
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

function validateRequest(request: MoribundTreatmentRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("moribund treatment request must be an object");
  }
  assertOwnProperties(
    request,
    ["actorId", "targetId", "skills", "attributes"],
    "moribund treatment request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "moribund treatment actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "moribund treatment target id must not be empty",
  );
  if (request.actorId === request.targetId) {
    throw new Error("Treatment cannot stabilize self");
  }
  if (!Array.isArray(request.skills)) {
    throw new Error("moribund treatment skills must be a list");
  }
  if (!Array.isArray(request.attributes)) {
    throw new Error("moribund treatment attributes must be a list");
  }
  if (request.modifiers !== undefined && !Array.isArray(request.modifiers)) {
    throw new Error("moribund treatment modifiers must be a list");
  }
}

function hasParticipant(session: SessionState, participantId: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

function getMoribundCondition(session: SessionState, targetId: string) {
  const condition = session.participants[targetId]?.conditions.find(
    (candidate) => candidate.conditionId === "moribundo",
  );
  if (condition === undefined) {
    throw new Error("treatment target must have moribundo condition");
  }
  return condition;
}

export function executeMoribundTreatment(
  session: SessionState,
  request: MoribundTreatmentRequest,
  rollD20?: D20Roller,
): MoribundTreatmentResult {
  validateSession(session);
  validateRequest(request);

  if (!hasParticipant(session, request.actorId)) {
    throw new Error("treatment actor must be a session participant");
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error("treatment target must be a session participant");
  }
  if (hasEnvironmentalAirRestriction(session, request.targetId))
    throw new Error("O alvo precisa voltar a respirar antes de ser estabilizado.");
  const condition = getMoribundCondition(session, request.targetId);
  const resolution = resolveCharacterSkillCheckOutcome(
    {
      skillId: TREATMENT_SKILL_ID,
      skills: request.skills,
      attributes: request.attributes,
      target: TREATMENT_DIFFICULTY,
      modifiers: request.modifiers,
      session,
      participantId: request.actorId,
    },
    rollD20,
  );

  if (
    resolution.kind === "automatic-failure" ||
    resolution.result.skill.check.outcome === "failure"
  ) {
    return {
      request,
      resolution,
      status: "continues",
      session,
      events: [],
    };
  }

  const event: Extract<SessionEvent, { type: "remove-condition" }> = {
    type: "remove-condition",
    participantId: condition.participantId,
    conditionInstanceId: condition.id,
  };
  const applied = applySessionEvent(session, event);

  return {
    request,
    resolution,
    status: "stabilized",
    session: applied.state,
    events: [event],
  };
}
