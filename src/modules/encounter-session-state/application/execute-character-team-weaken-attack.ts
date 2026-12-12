import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { isTeamAttackCritical } from "@/modules/combat-actions/domain/execute-team-attack";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  createCharacterDefenseTarget,
  type SavingThrowKind,
  type TeamAttackMemberRole,
} from "@/modules/combat-resolution";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import type { D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import {
  executeTeamAttackWithWeaken,
  type TeamAttackWeakenExecutionResult,
  type TeamAttackWeakenMemberRequest,
} from "@/modules/combat-actions";
import { getWeakenResistance } from "@/modules/power-uses/domain/weaken-resolution";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";

const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_WEAKEN_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "concentracao-enfraquecer",
  "dividido",
] as const;

export interface EncounterTeamWeakenAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close" | "ranged";
  targetTrait: string;
  resistance: SavingThrowKind;
}

export interface EncounterTeamWeakenParticipantOption {
  participantId: string;
  label: string;
  isActive: boolean;
  isDelayed: boolean;
  attacks: readonly EncounterTeamWeakenAttackOption[];
}

export interface EncounterTeamWeakenTargetOption {
  participantId: string;
  label: string;
}

export interface ExecuteCharacterTeamWeakenMemberRequest {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
  character: CharacterDocument;
}

export interface ExecuteCharacterTeamWeakenAttackRequest {
  targetId: string;
  members: readonly ExecuteCharacterTeamWeakenMemberRequest[];
  targetCharacter: CharacterDocument;
}

export interface EncounterTeamWeakenMemberSummary {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
  outcome: "hit" | "miss" | "automatic-hit";
  attackTotal: number | null;
  defenseClass: number;
}

export interface EncounterTeamWeakenSummary {
  targetId: string;
  outcome: "hit" | "miss";
  bonus: 0 | 2 | 5;
  criticalHit: boolean;
  members: readonly EncounterTeamWeakenMemberSummary[];
  resistance?: {
    save: SavingThrowKind;
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  automaticFailure?: {
    save: SavingThrowKind;
    absentAbilities: readonly string[];
  };
  lostPoints: number;
  target: {
    traitId: string;
    weakenedPoints: number;
    weakenedMaximum: number;
  };
}

export interface ExecuteCharacterTeamWeakenAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterTeamWeakenSummary;
  engine: TeamAttackWeakenExecutionResult;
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

function getTargetTrait(power: Power, effectId: string): string {
  const configured = power.effectOptions?.[effectId]?.enfraquecerAlvo;
  if (typeof configured !== "string" || configured.trim() === "") {
    throw new Error("Team Attack Weaken target trait is required");
  }
  return configured.trim();
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Enfraquecer";
}

export function listCharacterTeamWeakenAttackOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterTeamWeakenAttackOption[] {
  const options: EncounterTeamWeakenAttackOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "enfraquecer") continue;
      try {
        const profile = getSupportedWeakenProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
          targetTrait: getTargetTrait(power, effect.id),
          resistance: getWeakenResistance(power, effect.id),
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

export function listCharacterTeamWeakenOptions(
  encounter: EncounterState,
  charactersByParticipantId: Readonly<Record<string, CharacterDocument>>,
): {
  participants: EncounterTeamWeakenParticipantOption[];
  targets: EncounterTeamWeakenTargetOption[];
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
          attacks: listCharacterTeamWeakenAttackOptions(character),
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
    throw new Error("Team Attack Weaken participant has no linked character");
  }
  if (
    character.id !== participant.characterId ||
    character.userId !== getEncounterParticipantUserId(participant)
  ) {
    throw new Error(
      "Team Attack Weaken character is not linked to the participant",
    );
  }
}

function buildAttackMember(
  encounter: EncounterState,
  targetId: string,
  targetCharacter: CharacterDocument,
  session: SessionState,
  member: ExecuteCharacterTeamWeakenMemberRequest,
): TeamAttackWeakenMemberRequest {
  const power = member.character.powers.find(
    (candidate) => candidate.id === member.powerId,
  );
  if (!power) {
    throw new Error(
      "Team Attack Weaken power was not found on the actor sheet",
    );
  }
  const profile = getSupportedWeakenProfile(power, member.effectId);
  const targetTrait = getTargetTrait(power, member.effectId);
  const resistance = getWeakenResistance(power, member.effectId);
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
    traitId: targetTrait,
    effectRank: profile.rank,
    resistanceId: resistance,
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

export function executeCharacterTeamWeakenAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterTeamWeakenAttackRequest,
  rollD20?: D20Roller,
): ExecuteCharacterTeamWeakenAttackResult {
  const targetId = normalizeRequiredString(
    request.targetId,
    "Team Attack Weaken target is required",
  );
  if (!encounter.participants[targetId]) {
    throw new Error("Team Attack Weaken target must belong to the encounter");
  }
  if (!session.participants[targetId]) {
    throw new Error("Team Attack Weaken target must belong to the session");
  }
  assertLinkedCharacter(encounter, targetId, request.targetCharacter);
  if (!Array.isArray(request.members) || request.members.length < 2) {
    throw new Error("Team Attack Weaken requires at least two members");
  }

  const memberIds = new Set<string>();
  const teamMembers = request.members.map((member) => {
    const participantId = normalizeRequiredString(
      member.participantId,
      "Team Attack Weaken participant is required",
    );
    if (memberIds.has(participantId)) {
      throw new Error("Team Attack Weaken participants must be unique");
    }
    memberIds.add(participantId);
    if (participantId === targetId) {
      throw new Error("Team Attack Weaken target must not be a member");
    }
    if (!session.participants[participantId]) {
      throw new Error("Team Attack Weaken member must belong to the session");
    }
    assertLinkedCharacter(encounter, participantId, member.character);
    requireEncounterDevicePowerAvailable(encounter, session, participantId, member.powerId);
    return buildAttackMember(encounter, targetId, request.targetCharacter, session, {
      ...member,
      participantId,
    });
  });

  const attackEncounter = [...memberIds].reduce((scene, id) => consumeEncounterFeint(scene, id, targetId), encounter);
  const engine = executeTeamAttackWithWeaken(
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
    throw new Error("Team Attack Weaken target session state was lost");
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
  const weaken = engine.weaken;
  const resolvedWeaken = weaken?.kind === "resolved" ? weaken.resolution : null;
  const resistance = resolvedWeaken?.resistance;
  const weakenedTrait = resolvedWeaken?.weakenedTrait;
  const automaticFailure = weaken?.kind === "automatic-failure" ? weaken : null;
  const selectedMain = teamMembers.find(
    (member) => member.attack.attackerId === engine.resolution.mainMemberId,
  );
  const fallbackMember = teamMembers[0];
  const traitId = selectedMain?.traitId ?? fallbackMember?.traitId ?? "";
  const maximum =
    weakenedTrait?.maximum ??
    selectedMain?.effectRank ??
    fallbackMember?.effectRank ??
    0;

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      targetId,
      outcome: engine.resolution.outcome,
      bonus: engine.resolution.bonus,
      criticalHit: isTeamAttackCritical(encounter, engine.resolution),
      members,
      ...(resistance === undefined
        ? {}
        : {
            resistance: {
              save: resistance.request.save,
              outcome: resistance.outcome,
              total: resistance.check.total,
              difficultyClass: resistance.request.difficulty.value,
              degree: resistance.check.degree,
            },
          }),
      ...(automaticFailure === null
        ? {}
        : {
            automaticFailure: {
              save: automaticFailure.savingThrow.save,
              absentAbilities: automaticFailure.absentAbilities,
            },
          }),
      lostPoints: resolvedWeaken?.lostPoints ?? 0,
      target: {
        traitId,
        weakenedPoints: weakenedTrait?.points ?? 0,
        weakenedMaximum: maximum,
      },
    },
    engine,
  };
}
