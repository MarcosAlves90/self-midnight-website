import type {
  CheckModifier,
  CheckTarget,
  D20Roller,
} from "../../check-resolution";
import {
  resolveCharacterSkillCheckOutcome,
  type CharacterSkillCheckOutcome,
} from "../../skill-resolution";
import type { Attribute, Skill } from "@/lib/types/character";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";

const TREATMENT_SKILL_ID = "TRATAMENTO";
const TREATMENT_SOURCE = "treatment:disease-poison";
const SELF_TREATMENT_MODIFIER = {
  label: "Tratamento de si mesmo",
  value: -5,
};

const SUPPORTED_DESCRIPTORS = [
  { canonical: "doença", normalized: "doenca" },
  { canonical: "veneno", normalized: "veneno" },
] as const;

export interface TreatmentDiseasePoisonRequest {
  actorId: string;
  targetId: string;
  descriptors: readonly string[];
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  difficulty: CheckTarget & { kind: "cd" };
  modifiers?: readonly CheckModifier[];
}

export interface TreatmentDiseasePoisonResult {
  request: TreatmentDiseasePoisonRequest;
  resolution: CharacterSkillCheckOutcome;
  bonus: 0 | 2 | 5;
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

function normalizeDescriptor(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function canonicalizeDescriptors(descriptors: readonly string[]): string[] {
  if (!Array.isArray(descriptors) || descriptors.length === 0) {
    throw new Error("disease poison descriptors must not be empty");
  }

  const canonical = descriptors.map((descriptor) => {
    assertNonEmpty(
      descriptor,
      "disease poison descriptor must be a non-empty string",
    );
    const match = SUPPORTED_DESCRIPTORS.find(
      (candidate) => candidate.normalized === normalizeDescriptor(descriptor),
    );
    if (match === undefined) {
      throw new Error("descriptors must include disease or poison");
    }
    return match.canonical;
  });

  return [...new Set(canonical)];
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

function validateDifficulty(difficulty: CheckTarget): void {
  if (typeof difficulty !== "object" || difficulty === null) {
    throw new Error("treatment difficulty must be an object");
  }
  assertOwnProperties(
    difficulty,
    ["label", "value", "kind"],
    "treatment difficulty fields must be own properties",
  );
  assertNonEmpty(
    difficulty.label,
    "treatment difficulty label must not be empty",
  );
  if (!Number.isFinite(difficulty.value)) {
    throw new Error("treatment difficulty value must be finite");
  }
  if (difficulty.kind !== "cd") {
    throw new Error("treatment difficulty must be a cd");
  }
}

function validateRequest(request: TreatmentDiseasePoisonRequest): string[] {
  if (typeof request !== "object" || request === null) {
    throw new Error("disease poison treatment request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "actorId",
      "targetId",
      "descriptors",
      "skills",
      "attributes",
      "difficulty",
    ],
    "disease poison treatment request fields must be own properties",
  );
  assertNonEmpty(request.actorId, "treatment actor id must not be empty");
  assertNonEmpty(request.targetId, "treatment target id must not be empty");
  const descriptors = canonicalizeDescriptors(request.descriptors);
  if (!Array.isArray(request.skills)) {
    throw new Error("treatment skills must be a list");
  }
  if (!Array.isArray(request.attributes)) {
    throw new Error("treatment attributes must be a list");
  }
  validateDifficulty(request.difficulty);
  if (request.modifiers !== undefined && !Array.isArray(request.modifiers)) {
    throw new Error("treatment modifiers must be a list");
  }
  return descriptors;
}

function hasParticipant(session: SessionState, participantId: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

function getNextModifierId(
  session: SessionState,
  participantId: string,
): string {
  const ids = new Set<string>();
  for (const participant of Object.values(session.participants)) {
    for (const condition of participant.conditions) ids.add(condition.id);
    for (const modifier of participant.temporaryModifiers ?? []) {
      ids.add(modifier.id);
    }
  }

  let index = 1;
  let id = `${TREATMENT_SOURCE}:${participantId}:${index}`;
  while (ids.has(id)) {
    index += 1;
    id = `${TREATMENT_SOURCE}:${participantId}:${index}`;
  }
  return id;
}

export function executeTreatmentDiseasePoison(
  session: SessionState,
  request: TreatmentDiseasePoisonRequest,
  rollD20?: D20Roller,
): TreatmentDiseasePoisonResult {
  validateSession(session);
  const descriptors = validateRequest(request);
  if (!hasParticipant(session, request.actorId)) {
    throw new Error("treatment actor must be a session participant");
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error("treatment target must be a session participant");
  }

  const modifiers = [
    ...(request.actorId === request.targetId ? [SELF_TREATMENT_MODIFIER] : []),
    ...(request.modifiers ?? []),
  ];
  const resolution = resolveCharacterSkillCheckOutcome(
    {
      skillId: TREATMENT_SKILL_ID,
      skills: request.skills,
      attributes: request.attributes,
      target: request.difficulty,
      modifiers,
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
      bonus: 0,
      session,
      events: [],
    };
  }

  const bonus = resolution.result.skill.check.degree >= 3 ? 5 : 2;
  const modifier = {
    id: getNextModifierId(session, request.targetId),
    participantId: request.targetId,
    label: `Tratamento contra ${descriptors.join(" e ")}`,
    value: bonus,
    appliesTo: ["salvamento" as const],
    appliesToDescriptors: descriptors,
    consumption: "next-applicable-check" as const,
    source: TREATMENT_SOURCE,
  };
  const event: Extract<SessionEvent, { type: "apply-temporary-modifier" }> = {
    type: "apply-temporary-modifier",
    modifier,
  };
  const applied = applySessionEvent(session, event);

  return {
    request,
    resolution,
    bonus,
    session: applied.state,
    events: [event],
  };
}
