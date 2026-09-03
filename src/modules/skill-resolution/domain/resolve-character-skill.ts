import { resolveSkillCheck } from "./resolve-skill";
import type {
  CheckModifier,
  D20Roller,
} from "../../check-resolution";
import type { Attribute, Skill } from "@/lib/types/character";
import type {
  CharacterSkillCheckRequest,
  CharacterSkillCheckResolution,
  SkillModifierProjectionInput,
  SkillCheckRequest,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertFinite(value: unknown, message: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(message);
  }
}

function validateCollection(value: unknown, name: string): void {
  if (!Array.isArray(value)) {
    throw new Error(`${name} must be a list`);
  }
}

function getSkill(
  skills: readonly Skill[],
  skillId: string,
): Skill {
  const skill = skills.find((candidate) => candidate.id === skillId);
  if (!skill) throw new Error(`skill not found: ${skillId}`);
  return skill;
}

function getAttribute(
  attributes: readonly Attribute[],
  attributeId: string,
): Attribute {
  const attribute = attributes.find((candidate) => candidate.id === attributeId);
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
}

export function buildCharacterSkillCheckRequest(
  request: CharacterSkillCheckRequest,
): SkillCheckRequest {
  validateRequest(request);

  const skill = getSkill(request.skills, request.skillId);
  const modifiers = getCharacterSkillCheckModifiers({
    skill,
    attributes: request.attributes,
  });

  return {
    skillId: request.skillId,
    modifiers: [...modifiers, ...(request.modifiers ?? [])],
    target: request.target,
  };
}

export function resolveCharacterSkillCheck(
  request: CharacterSkillCheckRequest,
  rollD20?: D20Roller,
): CharacterSkillCheckResolution {
  const skillResolution = resolveSkillCheck(
    buildCharacterSkillCheckRequest(request),
    rollD20,
  );

  return { request, skill: skillResolution };
}

export function getCharacterSkillCheckModifiers({
  skill,
  attributes,
}: SkillModifierProjectionInput): readonly CheckModifier[] {
  const attribute = getAttribute(attributes, skill.attribute);
  validateSkillValues(skill, attribute);

  const modifiers = [
    { label: attribute.name, value: attribute.value },
    { label: skill.name, value: skill.value ?? 0 },
  ];

  if ((skill.others ?? 0) !== 0) {
    modifiers.push({ label: "Outros", value: skill.others ?? 0 });
  }

  return modifiers;
}
