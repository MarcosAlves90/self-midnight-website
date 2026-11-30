import { resolveEideticSkillUse } from "./eidetic-memory";
import { hasPositiveAdvantage } from "../../advantages";
import { getBeginnersLuckSceneRanks, getInspirationModifier } from "../../session-state/domain/fortune-scene";
import { resolveSkillCheck } from "./resolve-skill";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import { isCheckTrait } from "../../check-resolution";
import type { Attribute, Skill } from "@/lib/types/character";
import {
  collectSessionConditionModifiers,
  getAbilityIdFromTraitId,
  getSessionCheckRestriction,
  getWeakenedTraitPoints,
} from "../../session-state";
import type { SessionState } from "../../session-state";
import { getWeakenedAbilityRankLoss } from "../../session-state/domain/weakened-ability-rank-loss";
import type {
  CharacterSkillCheckAutomaticFailure,
  CharacterSkillCheckRequest,
  CharacterSkillCheckOutcome,
  CharacterSkillCheckResolution,
  SkillModifierProjectionInput,
  SkillCheckRequest,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertFinite(
  value: unknown,
  message: string,
): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(message);
  }
}

function validateCollection(value: unknown, name: string): void {
  if (!Array.isArray(value)) {
    throw new Error(`${name} must be a list`);
  }
}

function getWeakenedPoints(
  session: SkillModifierProjectionInput["session"],
  participantId: SkillModifierProjectionInput["participantId"],
  traitId: string,
): number {
  if (session === undefined && participantId === undefined) return 0;
  if (session === undefined || participantId === undefined) {
    throw new Error("weakened projection requires session and participant id");
  }
  return getWeakenedTraitPoints(session, participantId, traitId);
}

function getSkill(skills: readonly Skill[], skillId: string): Skill {
  const skill = skills.find((candidate) => candidate.id === skillId);
  if (!skill) throw new Error(`skill not found: ${skillId}`);
  return skill;
}

export type CharacterSkillCheckAutomaticFailureDetails = Pick<
  CharacterSkillCheckAutomaticFailure,
  "requiredAbilityId" | "outcome" | "explanation"
>;

export function getCharacterSkillAutomaticFailureDetails(
  skill: Skill,
  session?: SessionState,
  participantId?: string,
): CharacterSkillCheckAutomaticFailureDetails | undefined {
  const requiredAbilityId = getAbilityIdFromTraitId(skill.attribute);

  if (
    requiredAbilityId === undefined ||
    session === undefined ||
    participantId === undefined ||
    getSessionCheckRestriction(session, participantId, requiredAbilityId) !==
      "automatic-failure"
  ) {
    return undefined;
  }

  return {
    requiredAbilityId,
    outcome: "failure",
    explanation: `falha automática: habilidade requerida ${requiredAbilityId} está ausente`,
  };
}

export function getCharacterSkillCheckAutomaticFailureDetails(
  request: CharacterSkillCheckRequest,
): CharacterSkillCheckAutomaticFailureDetails | undefined {
  const skill = getSkill(request.skills, request.skillId);
  return getCharacterSkillAutomaticFailureDetails(
    skill,
    request.session,
    request.participantId,
  );
}

function getAttribute(
  attributes: readonly Attribute[],
  attributeId: string,
): Attribute {
  const attribute = attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute) throw new Error(`attribute not found: ${attributeId}`);
  return attribute;
}

function validateSkillValues(skill: Skill, attribute: Attribute): void {
  const ranks = skill.value ?? 0;
  const otherBonus = skill.others ?? 0;

  assertFinite(ranks, "skill value must be finite");
  assertFinite(otherBonus, "skill other bonus must be finite");
  assertFinite(attribute.value, "attribute value must be finite");

  if (skill.onlyTrained && ranks <= 0) {
    throw new Error("skill requires training");
  }
}

function validateRequest(request: CharacterSkillCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("character skill check request must be an object");
  }

  assertNonEmpty(request.skillId, "skill id must not be empty");
  validateCollection(request.skills, "skills");
  validateCollection(request.attributes, "attributes");
  if (request.modifiers !== undefined && !Array.isArray(request.modifiers)) {
    throw new Error("modifiers must be a list");
  }
  if (
    request.targetMode !== undefined &&
    request.targetMode !== "difficulty" &&
    request.targetMode !== "passive-opposition"
  ) {
    throw new Error("skill check target mode is invalid");
  }
  const adjudication = request.expertiseUntrainedAdjudication as unknown;
  if (adjudication !== undefined) {
    if (typeof adjudication !== "object" || adjudication === null) {
      throw new Error("untrained Expertise adjudication must be an object");
    }
    const decision = adjudication as Record<string, unknown>;
    if (typeof decision.taskContext !== "string") {
      throw new Error("untrained Expertise task context must be a string");
    }
    if (typeof decision.gmApproved !== "boolean") {
      throw new Error("untrained Expertise GM approval must be a boolean");
    }
  }
  if (
    (request.session === undefined) !==
    (request.participantId === undefined)
  ) {
    throw new Error("weakened projection requires session and participant id");
  }
  if (request.participantId !== undefined) {
    assertNonEmpty(request.participantId, "participant id must not be empty");
  }
  if (request.checkTrait !== undefined && !isCheckTrait(request.checkTrait)) {
    throw new Error("character skill check trait is invalid");
  }
}

function isUntrainedExpertiseSpecialization(skill: Skill): boolean {
  return (
    skill.onlyTrained === true &&
    (skill.value ?? 0) <= 0 &&
    (skill.id === "ESPECIALIDADE" || skill.parentId === "ESPECIALIDADE") &&
    typeof skill.specialization === "string" &&
    skill.specialization.trim() !== ""
  );
}

export function buildCharacterSkillCheckRequest(
  request: CharacterSkillCheckRequest,
  {
    allowUntrainedExpertise = false,
  }: { allowUntrainedExpertise?: boolean } = {},
): SkillCheckRequest {
  validateRequest(request);

  const skill = getSkill(request.skills, request.skillId);
  const adjudication = request.expertiseUntrainedAdjudication;
  const eidetic = resolveEideticSkillUse(request.eideticUse, skill, request.advantages ?? []);
  if (adjudication !== undefined && request.eideticUse !== undefined)
    throw new Error("Escolha apenas um fundamento para o teste de Especialidade.");
  if (eidetic.untrainedExpertise &&
      (request.targetMode !== "difficulty" || request.target?.kind !== "cd"))
    throw new Error("Uma consulta de conhecimento exige uma Classe de Dificuldade.");
  if (adjudication !== undefined && !allowUntrainedExpertise) {
    throw new Error(
      "untrained Expertise exception is only valid for normal skill checks",
    );
  }
  if (adjudication !== undefined) {
    if (!isUntrainedExpertiseSpecialization(skill)) {
      throw new Error(
        "untrained Expertise adjudication is only valid for an untrained Expertise specialization",
      );
    }
    assertNonEmpty(
      adjudication.taskContext,
      "untrained Expertise task context must not be empty",
    );
    if (!adjudication.gmApproved) {
      throw new Error("untrained Expertise requires GM approval");
    }
    if (
      request.target === null ||
      typeof request.target !== "object" ||
      request.targetMode !== "difficulty" ||
      request.target.kind !== "cd"
    ) {
      throw new Error("untrained Expertise requires a difficulty target");
    }
    if (
      !Number.isInteger(request.target.value) ||
      request.target.value < 10 ||
      request.target.value > 15
    ) {
      throw new Error("untrained Expertise requires DC from 10 to 15");
    }
  }
  // Deluxe pp. 135 and 138. Remove the training gate, not any tools/context requirement.
  const canUseUntrained = hasPositiveAdvantage(request.advantages ?? [], "faz_tudo") || eidetic.untrainedExpertise;
  const modifiers = getCharacterSkillCheckModifiers({
    skill: adjudication === undefined && !canUseUntrained
      ? skill : { ...skill, onlyTrained: false },
    attributes: request.attributes,
    session: request.session,
    participantId: request.participantId,
    checkTrait: request.checkTrait,
  });

  return {
    skillId: request.skillId,
    ...(request.checkTrait === undefined
      ? {}
      : { checkTrait: request.checkTrait }),
    modifiers: [...modifiers, ...eidetic.modifiers, ...(request.modifiers ?? [])],
    target: request.target,
  };
}

export function resolveCharacterSkillCheck(
  request: CharacterSkillCheckRequest,
  rollD20?: D20Roller,
): CharacterSkillCheckResolution {
  const skillResolution = resolveSkillCheck(
    buildCharacterSkillCheckRequest(request, { allowUntrainedExpertise: true }),
    rollD20,
  );

  return { request, skill: skillResolution };
}

export function resolveCharacterSkillCheckOutcome(
  request: CharacterSkillCheckRequest,
  rollD20?: D20Roller,
): CharacterSkillCheckOutcome {
  const skillRequest = buildCharacterSkillCheckRequest(request, {
    allowUntrainedExpertise: true,
  });
  const automaticFailure =
    getCharacterSkillCheckAutomaticFailureDetails(request);

  if (automaticFailure !== undefined) {
    return {
      kind: "automatic-failure",
      request,
      skill: skillRequest,
      ...automaticFailure,
    };
  }

  return {
    kind: "resolved",
    result: {
      request,
      skill: resolveSkillCheck(skillRequest, rollD20),
    },
  };
}

export function getCharacterSkillCheckModifiers({
  skill,
  attributes,
  session,
  participantId,
  checkTrait,
}: SkillModifierProjectionInput): readonly CheckModifier[] {
  const attribute = getAttribute(attributes, skill.attribute);
  const temporaryRanks = getBeginnersLuckSceneRanks(session, participantId, skill.id);
  validateSkillValues(
    temporaryRanks === 0 ? skill : { ...skill, value: (skill.value ?? 0) + temporaryRanks }, attribute,
  );

  const attributePoints = getWeakenedPoints(
    session,
    participantId,
    attribute.id,
  );
  const attributeLoss =
    getAbilityIdFromTraitId(attribute.id) === undefined
      ? attributePoints
      : getWeakenedAbilityRankLoss(attributePoints);
  const skillLoss = getWeakenedPoints(session, participantId, skill.id);

  const modifiers = [
    { label: attribute.name, value: attribute.value - attributeLoss },
    { label: skill.name, value: (skill.value ?? 0) - skillLoss },
  ];

  if ((skill.others ?? 0) !== 0) {
    modifiers.push({ label: "Outros", value: skill.others ?? 0 });
  }

  const conditionModifiers =
    session === undefined || participantId === undefined
      ? []
      : collectSessionConditionModifiers(
          session.participants[participantId]?.conditions ?? [],
          "pericia",
          checkTrait,
        );

  if (temporaryRanks > 0) modifiers.push({ label: "Sorte de Principiante", value: temporaryRanks });
  const inspiration = session && participantId ? getInspirationModifier(session, participantId) : [];
  return [...modifiers, ...inspiration, ...conditionModifiers];
}
