import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { isTeamAttackCritical } from "@/modules/combat-actions/domain/execute-team-attack";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  createCharacterDefenseTarget,
  type TeamAttackMemberRole,
} from "@/modules/combat-resolution";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  createAfflictionRecoverySchedule,
  createAfflictionStages,
  type AfflictionResistance,
} from "@/modules/power-uses";
import {
  executeTeamAttackWithAffliction,
  type TeamAttackAfflictionExecutionResult,
  type TeamAttackAfflictionMemberRequest,
} from "@/modules/combat-actions";
import type { SessionState } from "@/modules/session-state";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";

const ACCURATE_MODIFIER_ID = "acurado";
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

export interface EncounterTeamAfflictionAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close" | "ranged";
  resistance: AfflictionResistance;
}

export interface EncounterTeamAfflictionParticipantOption {
  participantId: string;
  label: string;
  isActive: boolean;
  isDelayed: boolean;
  attacks: readonly EncounterTeamAfflictionAttackOption[];
}

export interface EncounterTeamAfflictionTargetOption {
  participantId: string;
  label: string;
}

export interface ExecuteCharacterTeamAfflictionMemberRequest {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
  character: CharacterDocument;
}

export interface ExecuteCharacterTeamAfflictionAttackRequest {
  targetId: string;
  conditionInstanceIdPrefix: string;
  members: readonly ExecuteCharacterTeamAfflictionMemberRequest[];
  targetCharacter: CharacterDocument;
}

export interface EncounterTeamAfflictionMemberSummary {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
  outcome: "hit" | "miss" | "automatic-hit";
  attackTotal: number | null;
  defenseClass: number;
}

export interface EncounterTeamAfflictionSummary {
  targetId: string;
  outcome: "hit" | "miss";
  bonus: 0 | 2 | 5;
  criticalHit: boolean;
  members: readonly EncounterTeamAfflictionMemberSummary[];
  resistance?: {
    save: AfflictionResistance;
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  automaticFailure?: {
    save: AfflictionResistance;
    absentAbilities: readonly string[];
  };
  appliedStage: number | null;
  recoveryScheduled: boolean;
  target: {
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterTeamAfflictionAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterTeamAfflictionSummary;
  engine: TeamAttackAfflictionExecutionResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function getAttributeRank(
  character: CharacterDocument,
  attributeId: "LUT" | "DES",
): number {
  const attribute = character.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute || !Number.isInteger(attribute.value)) {
    throw new Error(`character ${attributeId} rank must be an integer`);
  }
  return attribute.value;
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

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Aflição";
}

export function listCharacterTeamAfflictionAttackOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterTeamAfflictionAttackOption[] {
  const options: EncounterTeamAfflictionAttackOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "aflicao") continue;
      try {
        const profile = getSupportedAfflictionProfile(power, effect.id);
        const { save } = createAfflictionStages(
          power,
          effect.id,
          "preview-target",
          "preview-affliction",
        );
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
          resistance: save,
        });
      } catch {
        // Unsupported variants stay unavailable until their dedicated
        // Team Attack semantics are integrated.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function listCharacterTeamAfflictionOptions(
  encounter: EncounterState,
  charactersByParticipantId: Readonly<Record<string, CharacterDocument>>,
): {
  participants: EncounterTeamAfflictionParticipantOption[];
  targets: EncounterTeamAfflictionTargetOption[];
} {
  const activeParticipantId = encounter.activeParticipantId;
  if (activeParticipantId === null) {
    return { participants: [], targets: [] };
  }
  const activeIndex = encounter.initiativeOrder.indexOf(activeParticipantId);
  if (activeIndex === -1) return { participants: [], targets: [] };

  const participants = encounter.initiativeOrder.flatMap(
    (participantId, initiativeIndex) => {
      const participant = encounter.participants[participantId];
      const character = charactersByParticipantId[participantId];
      if (!participant || !character) return [];
      const delayedTurn = encounter.delayedTurnsByParticipant?.[participantId];
      const isActive = participantId === activeParticipantId;
      const isDelayed = delayedTurn?.round === encounter.round;
      if (!isActive && (!isDelayed || initiativeIndex > activeIndex)) {
        return [];
      }
      return [
        {
          participantId,
          label: participant.label,
          isActive,
          isDelayed,
          attacks: listCharacterTeamAfflictionAttackOptions(character),
        },
      ];
    },
  );

  const targets = encounter.initiativeOrder.flatMap((participantId) => {
    const participant = encounter.participants[participantId];
    if (
      !participant ||
      participantId === activeParticipantId ||
      !charactersByParticipantId[participantId]
    ) {
      return [];
    }
    return [{ participantId, label: participant.label }];
  });

  return { participants, targets };
}

function assertLinkedCharacter(
  encounter: EncounterState,
  participantId: string,
  character: CharacterDocument,
): void {
  const participant = encounter.participants[participantId];
  if (!participant || !participant.characterId) {
    throw new Error(
      "Team Attack Affliction participant has no linked character",
    );
  }
  if (
    character.id !== participant.characterId ||
    character.userId !== getEncounterParticipantUserId(participant)
  ) {
    throw new Error(
      "Team Attack Affliction character is not linked to the participant",
    );
  }
}

function buildAttackMember(
  encounter: EncounterState,
  targetId: string,
  targetCharacter: CharacterDocument,
  session: SessionState,
  member: ExecuteCharacterTeamAfflictionMemberRequest,
): TeamAttackAfflictionMemberRequest {
  const power = member.character.powers.find(
    (candidate) => candidate.id === member.powerId,
  );
  if (!power) {
    throw new Error(
      "Team Attack Affliction power was not found on the actor sheet",
    );
  }
  const profile = getSupportedAfflictionProfile(power, member.effectId);
  const { save } = createAfflictionStages(
    power,
    member.effectId,
    targetId,
    "preview-affliction",
  );
  const isClose = profile.range === "perto";
  const attackAbility = isClose ? "LUT" : "DES";
  const attackAbilityLabel = isClose ? "Luta" : "Destreza";
  const modifiers = [
    {
      label: attackAbilityLabel,
      value: getAttributeRank(member.character, attackAbility),
    },
  ];
  const accurateRanks = countModifierApplications(
    power.modifiers,
    member.effectId,
    ACCURATE_MODIFIER_ID,
  );
  if (accurateRanks > 0) {
    modifiers.push({ label: "Acurado", value: accurateRanks * 2 });
  }

  modifiers.push(...linkedSheetAttackModifiers({
    character: member.character, power, effectId: member.effectId, range: isClose ? "perto" : "distancia",
    rank: profile.rank, permanentBase: modifiers, session, participantId: member.participantId,
  }));
  const aim = resolveMaintainedAimBonus(
    encounter, member.participantId, targetId, isClose ? "close" : "ranged", member.character.advantages,
  );
  if (aim) modifiers.push(aim);
  const targetDefense = createCharacterDefenseTarget({
    character: targetCharacter,
    defense: isClose ? "aparar" : "esquiva",
    session,
    participantId: targetId,
    ...getEncounterManeuverDefenseFlags(encounter, member.participantId, targetId),
  });

  return {
    power,
    effectRank: profile.rank,
    resistanceId: save,
    role: member.role,
    advantages: member.character.advantages,
    attack: {
      attackerId: member.participantId,
      targetId,
      effectId: member.effectId,
      criticalThreatMinimum: getImprovedCriticalThreatMinimum(member.character.advantages, { powerId: member.powerId, effectId: member.effectId }),
      modifiers,
      targetDefense,
      ...(isClose ? { checkTrait: "fighting" as const } : {}),
    },
  };
}

function applyRecoverySchedule(
  encounter: EncounterState,
  engine: TeamAttackAfflictionExecutionResult,
  mainMember: TeamAttackAfflictionMemberRequest | undefined,
): { encounter: EncounterState; scheduled: boolean } {
  const resolved =
    engine.affliction?.kind === "resolved"
      ? engine.affliction.resolution
      : null;
  const appliedStage = resolved?.application.stage?.failureDegree ?? null;
  if (appliedStage === null || !mainMember || !resolved) {
    return { encounter, scheduled: false };
  }

  const recoveryDifficulty = resolved.resistance.request.difficulty;
  const recoverySchedule = createAfflictionRecoverySchedule({
    power: mainMember.power,
    actorId: mainMember.attack.attackerId,
    targetId: mainMember.attack.targetId,
    effectId: mainMember.attack.effectId,
    modifiers: [],
    difficulty: recoveryDifficulty,
  });

  if (appliedStage >= 3) {
    return {
      encounter: applyEncounterEvent(encounter, {
        type: "remove-affliction-recovery-schedules",
        scheduleIds: [recoverySchedule.id],
      }).state,
      scheduled: false,
    };
  }

  const alreadyScheduled =
    encounter.afflictionRecoverySchedule?.pending.some(
      (schedule) => schedule.id === recoverySchedule.id,
    ) ?? false;
  if (!resolved.application.changed && alreadyScheduled) {
    return { encounter, scheduled: true };
  }

  const nextEncounter = applyEncounterEvent(encounter, {
    type: "enqueue-affliction-recovery-schedules",
    schedules: [recoverySchedule],
  }).state;
  return { encounter: nextEncounter, scheduled: true };
}

export function executeCharacterTeamAfflictionAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterTeamAfflictionAttackRequest,
  rollD20?: D20Roller,
): ExecuteCharacterTeamAfflictionAttackResult {
  const targetId = normalizeRequiredString(
    request.targetId,
    "Team Attack Affliction target is required",
  );
  const conditionInstanceIdPrefix = normalizeRequiredString(
    request.conditionInstanceIdPrefix,
    "Team Attack Affliction condition prefix is required",
  );
  if (!encounter.participants[targetId]) {
    throw new Error(
      "Team Attack Affliction target must belong to the encounter",
    );
  }
  if (!session.participants[targetId]) {
    throw new Error("Team Attack Affliction target must belong to the session");
  }
  assertLinkedCharacter(encounter, targetId, request.targetCharacter);
  if (!Array.isArray(request.members) || request.members.length < 2) {
    throw new Error("Team Attack Affliction requires at least two members");
  }

  const memberIds = new Set<string>();
  const teamMembers = request.members.map((member) => {
    const participantId = normalizeRequiredString(
      member.participantId,
      "Team Attack Affliction participant is required",
    );
    if (memberIds.has(participantId)) {
      throw new Error("Team Attack Affliction participants must be unique");
    }
    memberIds.add(participantId);
    if (participantId === targetId) {
      throw new Error("Team Attack Affliction target must not be a member");
    }
    if (!encounter.participants[participantId]) {
      throw new Error(
        "Team Attack Affliction member must belong to the encounter",
      );
    }
    if (!session.participants[participantId]) {
      throw new Error(
        "Team Attack Affliction member must belong to the session",
      );
    }
    assertLinkedCharacter(encounter, participantId, member.character);
    requireEncounterDevicePowerAvailable(encounter, session, participantId, member.powerId);
    return buildAttackMember(encounter, targetId, request.targetCharacter, session, {
      ...member,
      participantId,
    });
  });

  const attackEncounter = [...memberIds].reduce((scene, id) => consumeEncounterFeint(scene, id, targetId), encounter);
  const engine = executeTeamAttackWithAffliction(
    attackEncounter,
    session,
    {
      teamAttack: { targetId, members: teamMembers },
      actionType: "standard",
      conditionInstanceIdPrefix,
      targetCharacter: request.targetCharacter,
    },
    rollD20,
  );
  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Team Attack Affliction target session state was lost");
  }

  const selectedMain = teamMembers.find(
    (member) => member.attack.attackerId === engine.resolution.mainMemberId,
  );
  const recovery = applyRecoverySchedule(
    engine.encounter,
    engine,
    selectedMain,
  );
  const resolved =
    engine.affliction?.kind === "resolved"
      ? engine.affliction.resolution
      : null;
  const automaticFailure =
    engine.affliction?.kind === "automatic-failure" ? engine.affliction : null;

  return {
    encounter: recovery.encounter,
    session: engine.session,
    summary: {
      targetId,
      outcome: engine.resolution.outcome,
      bonus: engine.resolution.bonus,
      criticalHit: isTeamAttackCritical(encounter, engine.resolution),
      members: engine.resolution.members.map((member) => ({
        participantId: member.request.attack.attackerId,
        powerId:
          teamMembers.find(
            (candidate) =>
              candidate.attack.attackerId === member.request.attack.attackerId,
          )?.power.id ?? "",
        effectId: member.request.attack.effectId,
        role: member.request.role,
        outcome: member.outcome,
        attackTotal: member.attack?.check.total ?? null,
        defenseClass: member.request.attack.targetDefense.value,
      })),
      ...(resolved === null
        ? {}
        : {
            resistance: {
              save: resolved.resistance.request.save as AfflictionResistance,
              outcome: resolved.resistance.outcome,
              total: resolved.resistance.check.total,
              difficultyClass: resolved.resistance.request.difficulty.value,
              degree: resolved.resistance.check.degree,
            },
          }),
      ...(automaticFailure === null
        ? {}
        : {
            automaticFailure: {
              save: automaticFailure.savingThrow.save as AfflictionResistance,
              absentAbilities: automaticFailure.absentAbilities,
            },
          }),
      appliedStage: resolved?.application.stage?.failureDegree ?? null,
      recoveryScheduled: recovery.scheduled,
      target: {
        conditions: targetState.conditions.map((condition) => condition.label),
      },
    },
    engine,
  };
}
