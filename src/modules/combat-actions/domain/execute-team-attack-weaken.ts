import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "../../check-resolution";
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
  getPowerEffectProfile,
  countModifierApplications,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  resolvePowerWeakenAfterHitOutcome,
  type PowerAttackUseRequest,
  type PowerAttackWithWeakenRequest,
  type PowerWeakenAfterHitOutcome,
} from "../../power-uses";
import { getWeakenResistance } from "../../power-uses/domain/weaken-resolution";
import {
  executeTeamAttack,
  type TeamAttackExecutionRequest,
} from "./execute-team-attack";

const UNSUPPORTED_WEAKEN_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "concentracao-enfraquecer",
  "dividido",
] as const;

export interface TeamAttackWeakenMemberRequest extends TeamAttackMemberRequest {
  power: Power;
  traitId: string;
}

export interface TeamAttackWeakenExecutionRequest {
  teamAttack: {
    targetId: string;
    members: readonly TeamAttackWeakenMemberRequest[];
  };
  actionType: "standard";
  actionNature?: EncounterActionNature;
  targetCharacter: CharacterDocument;
}

export interface TeamAttackWeakenExecutionResult {
  request: TeamAttackWeakenExecutionRequest;
  resolution: TeamAttackResolution;
  action: EncounterEvent;
  weaken: PowerWeakenAfterHitOutcome | null;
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

function getTargetTrait(power: Power, effectId: string): string {
  const configured = power.effectOptions?.[effectId]?.enfraquecerAlvo;
  if (typeof configured !== "string" || configured.trim() === "") {
    throw new Error("Team Attack Weaken target trait is required");
  }
  return configured.trim();
}

function getSupportedWeakenProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "enfraquecer") {
    throw new Error("selected power effect is not Weaken");
  }
  if (profile.action !== "padrao") {
    throw new Error("Team Attack Weaken action is not supported by this flow");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error(
      "Team Attack Weaken duration is not supported by this flow",
    );
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Team Attack Weaken range is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_WEAKEN_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Team Attack Weaken modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function validateTargetCharacter(targetCharacter: CharacterDocument): void {
  if (typeof targetCharacter !== "object" || targetCharacter === null) {
    throw new Error("Team Attack Weaken target character must be an object");
  }
}

function validateRequest(request: TeamAttackWeakenExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("Team Attack Weaken execution request must be an object");
  }
  assertOwnProperties(
    request,
    ["teamAttack", "actionType", "targetCharacter"],
    "Team Attack Weaken execution request fields must be own properties",
  );
  if (request.actionType !== "standard") {
    throw new Error("Team Attack Weaken action type must be standard");
  }
  validateTargetCharacter(request.targetCharacter);
  if (typeof request.teamAttack !== "object" || request.teamAttack === null) {
    throw new Error("Team Attack Weaken team attack must be an object");
  }
  assertOwnProperties(
    request.teamAttack,
    ["targetId", "members"],
    "Team Attack Weaken team attack fields must be own properties",
  );
  assertNonEmpty(
    request.teamAttack.targetId,
    "Team Attack Weaken target id must not be empty",
  );
  if (!Array.isArray(request.teamAttack.members)) {
    throw new Error("Team Attack Weaken members must be a list");
  }

  let sharedTrait: string | undefined;
  for (const member of request.teamAttack.members) {
    if (typeof member !== "object" || member === null) {
      throw new Error("Team Attack Weaken member must be an object");
    }
    if (typeof member.power !== "object" || member.power === null) {
      throw new Error("Team Attack Weaken member power must be an object");
    }
    assertNonEmpty(
      member.traitId,
      "Team Attack Weaken target trait is required",
    );
    const profile = getSupportedWeakenProfile(
      member.power,
      member.attack.effectId,
    );
    const configuredTrait = getTargetTrait(
      member.power,
      member.attack.effectId,
    );
    if (member.traitId !== configuredTrait) {
      throw new Error(
        "Team Attack Weaken target trait does not match the power",
      );
    }
    if (sharedTrait === undefined) sharedTrait = member.traitId;
    if (member.traitId !== sharedTrait) {
      throw new Error("Team Attack Weaken members must share the target trait");
    }
    if (member.effectRank !== profile.rank) {
      throw new Error(
        "Team Attack Weaken effect rank must match the selected power",
      );
    }
    if (
      member.resistanceId !==
      getWeakenResistance(member.power, member.attack.effectId)
    ) {
      throw new Error(
        "Team Attack Weaken resistance must match the selected power",
      );
    }
  }
}

function toTeamAttackRequest(
  request: TeamAttackWeakenExecutionRequest,
): TeamAttackRequest {
  return {
    targetId: request.teamAttack.targetId,
    members: request.teamAttack.members.map(
      ({
        power: _power,
        traitId: _traitId,
        ...member
      }): TeamAttackMemberRequest => member,
    ),
  };
}

function getEffectiveMainMember(
  request: TeamAttackWeakenExecutionRequest,
  resolution: TeamAttackResolution,
): TeamAttackWeakenMemberRequest {
  const member = request.teamAttack.members.find(
    (candidate) => candidate.attack.attackerId === resolution.mainMemberId,
  );
  if (member === undefined) {
    throw new Error("Team Attack Weaken main member was not resolved");
  }
  return member;
}

function createWeakenUse(
  member: TeamAttackWeakenMemberRequest,
): PowerAttackUseRequest {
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

export function executeTeamAttackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: TeamAttackWeakenExecutionRequest,
  rollD20?: D20Roller,
): TeamAttackWeakenExecutionResult {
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
      weaken: null,
      encounter: teamAttack.encounter,
      session,
      events: [],
    };
  }

  const mainMember = getEffectiveMainMember(request, teamAttack.resolution);
  const use = createWeakenUse(mainMember);
  const effect = getSupportedWeakenProfile(mainMember.power, use.rule.effectId);
  const weakenRequest: PowerAttackWithWeakenRequest = {
    use,
    traitId: mainMember.traitId,
    resistanceModifiers: [],
    targetCharacter: request.targetCharacter,
  };
  const weaken = resolvePowerWeakenAfterHitOutcome({
    encounter,
    attack: {
      powerId: mainMember.power.id,
      effectId: use.rule.effectId,
      effect,
      request: use,
      effectRank: mainMember.effectRank,
    },
    request: weakenRequest,
    session,
    resistanceDifficultyBonus: teamAttack.resolution.bonus,
    rollD20,
  });

  return {
    request,
    resolution: teamAttack.resolution,
    action: teamAttack.action,
    weaken,
    encounter: teamAttack.encounter,
    session:
      weaken.kind === "resolved" ? weaken.resolution.session : weaken.session,
    events:
      weaken.kind === "resolved" ? weaken.resolution.events : weaken.events,
  };
}
