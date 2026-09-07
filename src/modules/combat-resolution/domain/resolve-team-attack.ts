import {
  hasPositiveAdvantage,
  TEAMWORK_ADVANTAGE_ID,
  type AdvantageInstance,
} from "../../advantages";
import {
  isCheckTrait,
  type CheckModifier,
  type D20Roller,
} from "../../check-resolution";
import { resolveAttack } from "./resolve-combat";
import type {
  AttackRequest,
  TeamAttackMemberRequest,
  TeamAttackMemberResolution,
  TeamAttackRequest,
  TeamAttackResolution,
} from "./types";

const TEAMWORK_MODIFIER: CheckModifier = {
  label: "Trabalho em equipe",
  value: 5,
};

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

function validateModifiers(modifiers: readonly CheckModifier[]): void {
  if (!Array.isArray(modifiers)) {
    throw new Error("team attack modifiers must be a list");
  }
  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error("team attack modifier must be an object");
    }
    assertOwnProperties(
      modifier,
      ["label", "value"],
      "team attack modifier fields must be own properties",
    );
    assertNonEmpty(
      modifier.label,
      "team attack modifier label must not be empty",
    );
    if (!Number.isFinite(modifier.value)) {
      throw new Error("team attack modifier value must be finite");
    }
  }
}

function validateAttackRequest(request: AttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("team attack member attack must be an object");
  }
  assertOwnProperties(
    request,
    ["attackerId", "targetId", "effectId", "modifiers", "targetDefense"],
    "team attack member attack fields must be own properties",
  );
  assertNonEmpty(
    request.attackerId,
    "team attack attacker id must not be empty",
  );
  assertNonEmpty(request.targetId, "team attack target id must not be empty");
  assertNonEmpty(request.effectId, "team attack effect id must not be empty");
  validateModifiers(request.modifiers);
  if (request.checkTrait !== undefined && !isCheckTrait(request.checkTrait)) {
    throw new Error("team attack check trait is invalid");
  }
  if (
    typeof request.targetDefense !== "object" ||
    request.targetDefense === null
  ) {
    throw new Error("team attack target defense must be an object");
  }
  assertOwnProperties(
    request.targetDefense,
    ["label", "value", "kind"],
    "team attack target defense fields must be own properties",
  );
  assertNonEmpty(
    request.targetDefense.label,
    "team attack target defense label must not be empty",
  );
  if (!Number.isFinite(request.targetDefense.value)) {
    throw new Error("team attack target defense value must be finite");
  }
  if (request.targetDefense.kind !== "defesa") {
    throw new Error("team attack target must be a defense");
  }
}

function validateAdvantages(
  advantages: readonly AdvantageInstance[] | undefined,
): void {
  if (advantages === undefined) return;
  if (!Array.isArray(advantages)) {
    throw new Error("team attack advantages must be a list");
  }
  for (const advantage of advantages) {
    if (typeof advantage !== "object" || advantage === null) {
      throw new Error("team attack advantage must be an object");
    }
    assertOwnProperties(
      advantage,
      ["id", "advantageId", "ranks"],
      "team attack advantage fields must be own properties",
    );
    assertNonEmpty(advantage.id, "team attack advantage id must not be empty");
    assertNonEmpty(
      advantage.advantageId,
      "team attack advantage id must not be empty",
    );
    if (!Number.isFinite(advantage.ranks)) {
      throw new Error("team attack advantage ranks must be finite");
    }
  }
}

function validateMember(member: TeamAttackMemberRequest): void {
  if (typeof member !== "object" || member === null) {
    throw new Error("team attack member must be an object");
  }
  assertOwnProperties(
    member,
    ["attack", "effectRank", "resistanceId", "role"],
    "team attack member fields must be own properties",
  );
  validateAttackRequest(member.attack);
  if (
    !Number.isInteger(member.effectRank) ||
    !Number.isFinite(member.effectRank) ||
    member.effectRank < 0
  ) {
    throw new Error("team attack effect rank must be a non-negative integer");
  }
  assertNonEmpty(
    member.resistanceId,
    "team attack resistance id must not be empty",
  );
  if (member.role !== "main" && member.role !== "support") {
    throw new Error("team attack member role is invalid");
  }
  if (
    member.requiresAttackCheck !== undefined &&
    typeof member.requiresAttackCheck !== "boolean"
  ) {
    throw new Error("team attack check requirement must be boolean");
  }
  validateAdvantages(member.advantages);
}

export function validateTeamAttackRequest(request: TeamAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("team attack request must be an object");
  }
  assertOwnProperties(
    request,
    ["targetId", "members"],
    "team attack request fields must be own properties",
  );
  assertNonEmpty(request.targetId, "team attack target id must not be empty");
  if (!Array.isArray(request.members) || request.members.length < 2) {
    throw new Error("team attack requires at least two members");
  }

  let mainCount = 0;
  const attackerIds = new Set<string>();
  let effectId: string | undefined;
  let resistanceId: string | undefined;
  let minimumRank = Number.POSITIVE_INFINITY;
  let maximumRank = Number.NEGATIVE_INFINITY;

  for (const member of request.members) {
    validateMember(member);
    if (member.role === "main") mainCount += 1;
    if (attackerIds.has(member.attack.attackerId)) {
      throw new Error("team attack attacker ids must be unique");
    }
    attackerIds.add(member.attack.attackerId);
    if (member.attack.targetId !== request.targetId) {
      throw new Error("team attack members must share the target");
    }
    if (effectId === undefined) effectId = member.attack.effectId;
    if (member.attack.effectId !== effectId) {
      throw new Error("team attack members must share the effect");
    }
    if (resistanceId === undefined) resistanceId = member.resistanceId;
    if (member.resistanceId !== resistanceId) {
      throw new Error("team attack members must share the resistance");
    }
    minimumRank = Math.min(minimumRank, member.effectRank);
    maximumRank = Math.max(maximumRank, member.effectRank);
  }

  if (mainCount !== 1) {
    throw new Error("team attack requires exactly one main member");
  }
  if (maximumRank - minimumRank > 5) {
    throw new Error("team attack effect ranks must be within five ranks");
  }
}

function validateRoller(rollD20: D20Roller | undefined): void {
  if (rollD20 !== undefined && typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }
}

function getTeamworkModifiers(
  member: TeamAttackMemberRequest,
): readonly CheckModifier[] {
  return member.role === "support" &&
    hasPositiveAdvantage(member.advantages, TEAMWORK_ADVANTAGE_ID)
    ? [TEAMWORK_MODIFIER]
    : [];
}

function getEffectiveMainIndex(
  members: readonly TeamAttackMemberRequest[],
  resolutions: readonly TeamAttackMemberResolution[],
): number | null {
  let selectedIndex: number | null = null;
  for (let index = 0; index < members.length; index += 1) {
    const resolution = resolutions[index];
    if (resolution.outcome === "miss") continue;
    if (
      selectedIndex === null ||
      members[index].effectRank > members[selectedIndex].effectRank ||
      (members[index].effectRank === members[selectedIndex].effectRank &&
        members[index].role === "main" &&
        members[selectedIndex].role !== "main")
    ) {
      selectedIndex = index;
    }
  }
  return selectedIndex;
}

export function resolveTeamAttack(
  request: TeamAttackRequest,
  rollD20?: D20Roller,
): TeamAttackResolution {
  validateTeamAttackRequest(request);
  validateRoller(rollD20);

  const preliminary = request.members.map((member) => {
    const requiresAttackCheck = member.requiresAttackCheck !== false;
    if (!requiresAttackCheck) {
      return {
        request: member,
        attack: null,
        outcome: "automatic-hit" as const,
        degrees: member.role === "support" ? 1 : 0,
      };
    }

    const modifiers = [
      ...member.attack.modifiers,
      ...getTeamworkModifiers(member),
    ];
    const attack = resolveAttack(
      {
        ...member.attack,
        modifiers,
      },
      rollD20,
    );
    return {
      request: member,
      attack,
      outcome: attack.outcome,
      degrees: attack.outcome === "hit" ? attack.check.degree : 0,
    };
  });

  const mainIndex = getEffectiveMainIndex(request.members, preliminary);
  const members = preliminary.map((member, index) => ({
    ...member,
    degrees: mainIndex === null || index === mainIndex ? 0 : member.degrees,
  }));
  const supportingDegrees = members.reduce(
    (total, member) => total + member.degrees,
    0,
  );
  const bonus: 0 | 2 | 5 =
    supportingDegrees >= 3 ? 5 : supportingDegrees >= 1 ? 2 : 0;

  return {
    request,
    members,
    outcome: mainIndex === null ? "miss" : "hit",
    effectRank:
      mainIndex === null ? null : request.members[mainIndex].effectRank,
    resistanceId:
      mainIndex === null ? null : request.members[mainIndex].resistanceId,
    mainMemberId:
      mainIndex === null ? null : request.members[mainIndex].attack.attackerId,
    supportingDegrees,
    bonus,
  };
}
