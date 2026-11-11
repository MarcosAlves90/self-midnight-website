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
  createAfflictionStages,
  resolvePowerAfflictionAfterHitOutcome,
  type AfflictionResistance,
  type PowerAfflictionAfterHitOutcome,
  type PowerAttackUseRequest,
  type PowerAttackWithAfflictionRequest,
} from "../../power-uses";
import {
  executeTeamAttack,
  type TeamAttackExecutionRequest,
} from "./execute-team-attack";

const UNSUPPORTED_AFFLICTION_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "concentracao-aflicao",
  "cumulativo",
  "condicao-extra",
  "grau-limitado",
  "recuperacao-instantanea",
  "sonifero",
] as const;

export interface TeamAttackAfflictionMemberRequest extends TeamAttackMemberRequest {
  power: Power;
}

export interface TeamAttackAfflictionExecutionRequest {
  teamAttack: {
    targetId: string;
    members: readonly TeamAttackAfflictionMemberRequest[];
  };
  actionType: "standard";
  actionNature?: EncounterActionNature;
  conditionInstanceIdPrefix: string;
  targetCharacter: CharacterDocument;
}

export interface TeamAttackAfflictionExecutionResult {
  request: TeamAttackAfflictionExecutionRequest;
  resolution: TeamAttackResolution;
  action: EncounterEvent;
  affliction: PowerAfflictionAfterHitOutcome | null;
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

function getSupportedAfflictionProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("selected power effect is not Affliction");
  }
  if (profile.action !== "padrao") {
    throw new Error(
      "Team Attack Affliction action is not supported by this flow",
    );
  }
  if (profile.duration !== "instantaneo") {
    throw new Error(
      "Team Attack Affliction duration is not supported by this flow",
    );
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error(
      "Team Attack Affliction range is not supported by this flow",
    );
  }
  const unsupportedModifier = UNSUPPORTED_AFFLICTION_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Team Attack Affliction modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getAfflictionConditionSignature(
  power: Power,
  effectId: string,
): string {
  const { stages } = createAfflictionStages(
    power,
    effectId,
    "preview-target",
    "preview-affliction",
  );
  return stages
    .map((stage) =>
      [
        stage.failureDegree,
        stage.condition.conditionId,
        ...(stage.additionalConditions?.map(
          (condition) => condition.conditionId,
        ) ?? []),
      ].join(":"),
    )
    .join("|");
}

function validateTargetCharacter(targetCharacter: CharacterDocument): void {
  if (typeof targetCharacter !== "object" || targetCharacter === null) {
    throw new Error(
      "Team Attack Affliction target character must be an object",
    );
  }
}

function validateRequest(request: TeamAttackAfflictionExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "Team Attack Affliction execution request must be an object",
    );
  }
  assertOwnProperties(
    request,
    [
      "teamAttack",
      "actionType",
      "conditionInstanceIdPrefix",
      "targetCharacter",
    ],
    "Team Attack Affliction execution request fields must be own properties",
  );
  if (request.actionType !== "standard") {
    throw new Error("Team Attack Affliction action type must be standard");
  }
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "Team Attack Affliction condition prefix must not be empty",
  );
  validateTargetCharacter(request.targetCharacter);
  if (typeof request.teamAttack !== "object" || request.teamAttack === null) {
    throw new Error("Team Attack Affliction team attack must be an object");
  }
  assertOwnProperties(
    request.teamAttack,
    ["targetId", "members"],
    "Team Attack Affliction team attack fields must be own properties",
  );
  assertNonEmpty(
    request.teamAttack.targetId,
    "Team Attack Affliction target id must not be empty",
  );
  if (!Array.isArray(request.teamAttack.members)) {
    throw new Error("Team Attack Affliction members must be a list");
  }

  let sharedSave: AfflictionResistance | undefined;
  let sharedConditions: string | undefined;
  for (const member of request.teamAttack.members) {
    if (typeof member !== "object" || member === null) {
      throw new Error("Team Attack Affliction member must be an object");
    }
    if (typeof member.power !== "object" || member.power === null) {
      throw new Error("Team Attack Affliction member power must be an object");
    }
    const profile = getSupportedAfflictionProfile(
      member.power,
      member.attack.effectId,
    );
    const { save } = createAfflictionStages(
      member.power,
      member.attack.effectId,
      "preview-target",
      "preview-affliction",
    );
    if (member.effectRank !== profile.rank) {
      throw new Error(
        "Team Attack Affliction effect rank must match the selected power",
      );
    }
    if (member.resistanceId !== save) {
      throw new Error(
        "Team Attack Affliction resistance must match the selected power",
      );
    }
    if (sharedSave === undefined) sharedSave = save;
    if (save !== sharedSave) {
      throw new Error(
        "Team Attack Affliction members must share the resistance",
      );
    }
    const conditionSignature = getAfflictionConditionSignature(
      member.power,
      member.attack.effectId,
    );
    if (sharedConditions === undefined) sharedConditions = conditionSignature;
    if (conditionSignature !== sharedConditions) {
      throw new Error(
        "Team Attack Affliction members must share the conditions",
      );
    }
  }
}

function toTeamAttackRequest(
  request: TeamAttackAfflictionExecutionRequest,
): TeamAttackRequest {
  return {
    targetId: request.teamAttack.targetId,
    members: request.teamAttack.members.map(
      ({ power: _power, ...member }): TeamAttackMemberRequest => member,
    ),
  };
}

function getEffectiveMainMember(
  request: TeamAttackAfflictionExecutionRequest,
  resolution: TeamAttackResolution,
): TeamAttackAfflictionMemberRequest {
  const member = request.teamAttack.members.find(
    (candidate) => candidate.attack.attackerId === resolution.mainMemberId,
  );
  if (member === undefined) {
    throw new Error("Team Attack Affliction main member was not resolved");
  }
  return member;
}

function createAfflictionUse(
  member: TeamAttackAfflictionMemberRequest,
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

export function executeTeamAttackWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: TeamAttackAfflictionExecutionRequest,
  rollD20?: D20Roller,
): TeamAttackAfflictionExecutionResult {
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
      affliction: null,
      encounter: teamAttack.encounter,
      session,
      events: [],
    };
  }

  const mainMember = getEffectiveMainMember(request, teamAttack.resolution);
  const mainResolution = teamAttack.resolution.members.find(
    (member) =>
      member.request.attack.attackerId === mainMember.attack.attackerId,
  );
  const use = createAfflictionUse(mainMember);
  const effect = getSupportedAfflictionProfile(
    mainMember.power,
    use.rule.effectId,
  );
  const { save, stages } = createAfflictionStages(
    mainMember.power,
    use.rule.effectId,
    request.teamAttack.targetId,
    request.conditionInstanceIdPrefix,
  );
  const afflictionRequest: PowerAttackWithAfflictionRequest = {
    use,
    resistanceModifiers: [],
    conditionInstanceIdPrefix: request.conditionInstanceIdPrefix,
    criticalEffect: "increased-effect",
    effectRank: mainMember.effectRank,
    targetCharacter: request.targetCharacter,
  };
  const affliction = resolvePowerAfflictionAfterHitOutcome({
    attack: {
      powerId: mainMember.power.id,
      effectId: use.rule.effectId,
      effect,
      request: use,
      criticalHit:
        mainResolution?.attack?.check.naturalResult === "attack-threat",
      effectRank: mainMember.effectRank,
    },
    request: afflictionRequest,
    save,
    stages,
    session,
    resistanceDifficultyBonus: teamAttack.resolution.bonus,
    rollD20,
  });

  return {
    request,
    resolution: teamAttack.resolution,
    action: teamAttack.action,
    affliction,
    encounter: teamAttack.encounter,
    session:
      affliction.kind === "resolved"
        ? affliction.resolution.session
        : affliction.session,
    events:
      affliction.kind === "resolved"
        ? affliction.resolution.events
        : affliction.events,
  };
}
