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
import {
  executeTeamAttackWithDamage,
  type TeamAttackDamageExecutionResult,
  type TeamAttackDamageMemberRequest,
} from "@/modules/combat-actions";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import type { D20Roller } from "@/modules/check-resolution";
import type { SessionState } from "@/modules/session-state";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";

const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_DAMAGE_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "dividido",
] as const;

export interface EncounterTeamDamageAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close" | "ranged";
}

export interface EncounterTeamDamageParticipantOption {
  participantId: string;
  label: string;
  isActive: boolean;
  isDelayed: boolean;
  attacks: readonly EncounterTeamDamageAttackOption[];
}

export interface EncounterTeamDamageTargetOption {
  participantId: string;
  label: string;
}

export interface ExecuteCharacterTeamDamageMemberRequest {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
  character: CharacterDocument;
}

export interface ExecuteCharacterTeamDamageAttackRequest {
  targetId: string;
  members: readonly ExecuteCharacterTeamDamageMemberRequest[];
  targetCharacter: CharacterDocument;
}

export interface EncounterTeamDamageMemberSummary {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
  outcome: "hit" | "miss" | "automatic-hit";
  attackTotal: number | null;
  defenseClass: number;
}

export interface EncounterTeamDamageSummary {
  targetId: string;
  outcome: "hit" | "miss";
  bonus: 0 | 2 | 5;
  criticalHit: boolean;
  members: readonly EncounterTeamDamageMemberSummary[];
  resistance?: {
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  target: {
    damage: number;
    damageResistancePenalty: number;
    conditions: readonly string[];
  };
}

export interface ExecuteCharacterTeamDamageAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterTeamDamageSummary;
  engine: TeamAttackDamageExecutionResult;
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

function getSupportedDamageProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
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

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano";
}

export function listCharacterTeamDamageAttackOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterTeamDamageAttackOption[] {
  const options: EncounterTeamDamageAttackOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getSupportedDamageProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
        });
      } catch {
        // Unsupported Damage variants stay unavailable until their complete
        // Team Attack targeting and resolution semantics are integrated.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function listCharacterTeamDamageOptions(
  encounter: EncounterState,
  charactersByParticipantId: Readonly<Record<string, CharacterDocument>>,
): {
  participants: EncounterTeamDamageParticipantOption[];
  targets: EncounterTeamDamageTargetOption[];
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
      if (!participant || !character) {
        return [];
      }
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
          attacks: listCharacterTeamDamageAttackOptions(character),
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
    throw new Error("Team Attack Damage participant has no linked character");
  }
  if (
    character.id !== participant.characterId ||
    character.userId !== getEncounterParticipantUserId(participant)
  ) {
    throw new Error(
      "Team Attack Damage character is not linked to the participant",
    );
  }
}

function buildAttackMember(
  encounter: EncounterState,
  targetId: string,
  targetCharacter: CharacterDocument,
  session: SessionState,
  member: ExecuteCharacterTeamDamageMemberRequest,
): TeamAttackDamageMemberRequest {
  const power = member.character.powers.find(
    (candidate) => candidate.id === member.powerId,
  );
  if (!power) {
    throw new Error(
      "Team Attack Damage power was not found on the actor sheet",
    );
  }
  const profile = getSupportedDamageProfile(power, member.effectId);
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
    modifiers.push({
      label: "Acurado",
      value: accurateRanks * 2,
    });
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
    resistanceId: "resistencia",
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

export function executeCharacterTeamDamageAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterTeamDamageAttackRequest,
  rollD20?: D20Roller,
): ExecuteCharacterTeamDamageAttackResult {
  const targetId = normalizeRequiredString(
    request.targetId,
    "Team Attack Damage target is required",
  );
  if (!encounter.participants[targetId]) {
    throw new Error("Team Attack Damage target must belong to the encounter");
  }
  if (!session.participants[targetId]) {
    throw new Error("Team Attack Damage target must belong to the session");
  }
  assertLinkedCharacter(encounter, targetId, request.targetCharacter);
  if (!Array.isArray(request.members) || request.members.length < 2) {
    throw new Error("Team Attack Damage requires at least two members");
  }

  const memberIds = new Set<string>();
  const teamMembers = request.members.map((member) => {
    const participantId = normalizeRequiredString(
      member.participantId,
      "Team Attack Damage participant is required",
    );
    if (memberIds.has(participantId)) {
      throw new Error("Team Attack Damage participants must be unique");
    }
    memberIds.add(participantId);
    if (participantId === targetId) {
      throw new Error("Team Attack Damage target must not be a member");
    }
    if (!session.participants[participantId]) {
      throw new Error("Team Attack Damage member must belong to the session");
    }
    assertLinkedCharacter(encounter, participantId, member.character);
    requireEncounterDevicePowerAvailable(encounter, session, participantId, member.powerId);
    return buildAttackMember(encounter, targetId, request.targetCharacter, session, {
      ...member,
      participantId,
    });
  });

  const attackEncounter = [...memberIds].reduce((scene, id) => consumeEncounterFeint(scene, id, targetId), encounter);
  const engine = executeTeamAttackWithDamage(
    attackEncounter,
    session,
    {
      teamAttack: { targetId, members: teamMembers },
      actionType: "standard",
      targetCharacter: request.targetCharacter,
    },
    rollD20,
  );
  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Team Attack Damage target session state was lost");
  }

  const members = engine.resolution.members.map((member) => ({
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
  }));

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      targetId,
      outcome: engine.resolution.outcome,
      bonus: engine.resolution.bonus,
      criticalHit: isTeamAttackCritical(encounter, engine.resolution),
      members,
      ...(engine.damage?.resistance === undefined
        ? {}
        : {
            resistance: {
              outcome: engine.damage.resistance.outcome,
              total: engine.damage.resistance.check.total,
              difficultyClass:
                engine.damage.resistance.request.difficulty.value,
              degree: engine.damage.resistance.check.degree,
            },
          }),
      target: {
        damage: targetState.damage,
        damageResistancePenalty: getDamageResistancePenalty(targetState),
        conditions: targetState.conditions.map((condition) => condition.label),
      },
    },
    engine,
  };
}
