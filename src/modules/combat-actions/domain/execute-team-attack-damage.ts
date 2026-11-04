import type { CharacterDocument } from "@/lib/types/character";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  type EncounterActionNature,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  type TeamAttackMemberRequest,
  type TeamAttackRequest,
  type TeamAttackResolution,
} from "../../combat-resolution";
import type { SessionEvent, SessionState } from "../../session-state";
import {
  executeTeamAttack,
  type TeamAttackExecutionRequest,
} from "./execute-team-attack";
import {
  countModifierApplications,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  getDamageResistanceRank,
  getTargetImpervious,
  resolvePowerDamageResistance,
  validateDamageEffect,
  type DamageResistanceResolution,
} from "../../power-uses/domain/execute-power-attack-damage-resistance";

const UNSUPPORTED_DAMAGE_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "dividido",
] as const;

export interface TeamAttackDamageMemberRequest extends TeamAttackMemberRequest {
  power: Power;
}

export interface TeamAttackDamageExecutionRequest {
  teamAttack: {
    targetId: string;
    members: readonly TeamAttackDamageMemberRequest[];
  };
  actionType: "standard";
  actionNature?: EncounterActionNature;
  targetCharacter: CharacterDocument;
}

export interface TeamAttackDamageExecutionResult {
  request: TeamAttackDamageExecutionRequest;
  resolution: TeamAttackResolution;
  action: EncounterEvent;
  damage: DamageResistanceResolution | null;
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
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

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getSupportedDamageProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = validateDamageEffect(power, effectId);
  if (profile.action !== "padrao") {
    throw new Error("Team Attack Damage action is not supported by this flow");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error(
      "Team Attack Damage duration is not supported by this flow",
    );
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Team Attack Damage range is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_DAMAGE_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Team Attack Damage modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function validateTargetCharacter(targetCharacter: CharacterDocument): void {
  if (typeof targetCharacter !== "object" || targetCharacter === null) {
    throw new Error("Team Attack Damage target character must be an object");
  }
}

function validateRequest(request: TeamAttackDamageExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("Team Attack Damage execution request must be an object");
  }
  assertOwnProperties(
    request,
    ["teamAttack", "actionType", "targetCharacter"],
    "Team Attack Damage execution request fields must be own properties",
  );
  if (request.actionType !== "standard") {
    throw new Error("Team Attack Damage action type must be standard");
  }
  validateTargetCharacter(request.targetCharacter);
  if (typeof request.teamAttack !== "object" || request.teamAttack === null) {
    throw new Error("Team Attack Damage team attack must be an object");
  }
  assertOwnProperties(
    request.teamAttack,
    ["targetId", "members"],
    "Team Attack Damage team attack fields must be own properties",
  );
  assertNonEmpty(
    request.teamAttack.targetId,
    "Team Attack Damage target id must not be empty",
  );
  if (!Array.isArray(request.teamAttack.members)) {
    throw new Error("Team Attack Damage members must be a list");
  }

  for (const member of request.teamAttack.members) {
    if (typeof member !== "object" || member === null) {
      throw new Error("Team Attack Damage member must be an object");
    }
    if (typeof member.power !== "object" || member.power === null) {
      throw new Error("Team Attack Damage member power must be an object");
    }
    const profile = getSupportedDamageProfile(
      member.power,
      member.attack.effectId,
    );
    if (member.effectRank !== profile.rank) {
      throw new Error(
        "Team Attack Damage effect rank must match the selected power",
      );
    }
    if (member.resistanceId !== "resistencia") {
      throw new Error("Team Attack Damage resistance must be Resistência");
    }
  }
}

function toTeamAttackRequest(
  request: TeamAttackDamageExecutionRequest,
): TeamAttackRequest {
  return {
    targetId: request.teamAttack.targetId,
    members: request.teamAttack.members.map(
      ({ power: _power, ...member }): TeamAttackMemberRequest => member,
    ),
  };
}

function getMainMember(
  request: TeamAttackDamageExecutionRequest,
  resolution: TeamAttackResolution,
): TeamAttackDamageMemberRequest {
  const member = request.teamAttack.members.find(
    (candidate) => candidate.attack.attackerId === resolution.mainMemberId,
  );
  if (member === undefined) {
    throw new Error("Team Attack Damage main member was not resolved");
  }
  return member;
}

function createResistanceUse(member: TeamAttackDamageMemberRequest): {
  power: Power;
  actorId: string;
  targetId: string;
  rule: { effectId: string; actionType: "standard" };
  modifiers: readonly CheckModifier[];
  targetDefense: TeamAttackMemberRequest["attack"]["targetDefense"];
  checkTrait?: TeamAttackMemberRequest["attack"]["checkTrait"];
} {
  return {
    power: member.power,
    actorId: member.attack.attackerId,
    targetId: member.attack.targetId,
    rule: { effectId: member.attack.effectId, actionType: "standard" },
    modifiers: member.attack.modifiers,
    targetDefense: member.attack.targetDefense,
    ...(member.attack.checkTrait === undefined
      ? {}
      : { checkTrait: member.attack.checkTrait }),
  };
}

export function executeTeamAttackWithDamage(
  encounter: EncounterState,
  session: SessionState,
  request: TeamAttackDamageExecutionRequest,
  rollD20?: D20Roller,
): TeamAttackDamageExecutionResult {
  validateRequest(request);

  const executionRequest: TeamAttackExecutionRequest = {
    teamAttack: toTeamAttackRequest(request),
    actionType: request.actionType,
    ...(request.actionNature === undefined
      ? {}
      : { actionNature: request.actionNature }),
  };
  const teamAttack = executeTeamAttack(
    encounter,
    executionRequest,
    rollD20,
    session,
  );

  if (teamAttack.resolution.outcome === "miss") {
    return {
      request,
      resolution: teamAttack.resolution,
      action: teamAttack.action,
      damage: null,
      encounter: teamAttack.encounter,
      session,
      events: [],
    };
  }

  const mainMember = getMainMember(request, teamAttack.resolution);
  const mainAttack = teamAttack.resolution.members.find(
    (member) =>
      member.request.attack.attackerId === mainMember.attack.attackerId,
  );
  const damageRank = getDamageResistanceRank(
    mainMember.effectRank,
    getTargetImpervious(
      request.targetCharacter,
      session,
      request.teamAttack.targetId,
    ),
    countModifierApplications(
      mainMember.power.modifiers,
      mainMember.attack.effectId,
      "penetrante",
    ),
  );

  if (damageRank === null) {
    return {
      request,
      resolution: teamAttack.resolution,
      action: teamAttack.action,
      damage: null,
      encounter: teamAttack.encounter,
      session,
      events: [],
    };
  }

  const damage = resolvePowerDamageResistance({
    encounter: teamAttack.encounter,
    session,
    request: {
      use: createResistanceUse(mainMember),
      resistanceModifiers: [],
      targetCharacter: request.targetCharacter,
    },
    rank: damageRank,
    criticalHit: mainAttack?.attack?.check.naturalResult === "attack-threat",
    criticalEffect: "increased-effect",
    resistanceDifficultyBonus: teamAttack.resolution.bonus,
    activeParticipantId: teamAttack.encounter.activeParticipantId,
    rollD20,
  });

  return {
    request,
    resolution: teamAttack.resolution,
    action: teamAttack.action,
    damage,
    encounter: damage.encounter,
    session: damage.session,
    events: damage.events,
  };
}
