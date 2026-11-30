import { hasMatchedFavoredFoe, type FavoredFoeFocus } from "@/modules/advantages/domain/favored-foe";
import { checkedAdd } from "@/lib/checked-arithmetic";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { resolveOpposedCheck, rollCheck, type CheckModifier, type D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { collectTemporaryModifiers, getSessionAbilityRankProjection, getSessionAwareness, getSessionCheckRestriction, type SessionState } from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";

export const SOCIAL_PURPOSES = {
  deceive: "Enganar",
  coerce: "Coagir",
  seduce: "Seduzir",
  "change-attitude": "Tentar mudar a atitude",
  "read-target": "Avaliar uma pessoa",
  observe: "Observar o alvo",
} as const;
export type SocialPurpose = keyof typeof SOCIAL_PURPOSES;

export type SocialInteractionCommand = {
  type: "social-interaction"; expectedVersion: number; participantId: string; targetId: string;
  foeContext?: FavoredFoeFocus;
  appearanceMatters: boolean; targetNature: "animal" | "other"; communication: "understands" | "cannot-understand";
} & (
  | { purpose: "deceive" | "coerce" | "read-target" }
  | { purpose: "seduce" | "change-attitude" | "observe"; difficulty: number }
);

export interface SocialInteractionReceipt {
  participantId: string;
  targetId: string;
  purpose: SocialPurpose;
  outcome: "success" | "failure";
  total: number;
  opposingTotal?: number;
  difficulty?: number;
  animalEmpathy?: true;
  attractiveBonus?: 2 | 5;
  favoredFoe?: true;
}

export function isSocialPurpose(value: unknown): value is SocialPurpose {
  return typeof value === "string" && Object.hasOwn(SOCIAL_PURPOSES, value);
}

function getSkillModifiers(
  skillId: string, sheet: CharacterDocument, session: SessionState, participantId: string,
) {
  const skill = sheet.skills.find(({ id }) => id === skillId) ?? INITIAL_SKILLS.find(({ id }) => id === skillId);
  if (!skill) throw new Error("Perícia social indisponível.");
  return getCharacterSkillCheckModifiers({
    skill, attributes: sheet.attributes, session, participantId,
    ...(skillId === "PERCEPCAO" ? { checkTrait: "perception" as const } : {}),
  });
}
function sum(modifiers: readonly CheckModifier[]) {
  return modifiers.reduce((total, modifier) => checkedAdd(total, modifier.value), 0);
}

/** Deluxe pp. 114, 118, 122, 125, 131–132. Resolve a real check, never an NPC attitude or service. */
export function resolveSocialInteraction(
  encounter: EncounterState, session: SessionState, command: SocialInteractionCommand,
  actor: CharacterDocument, target: CharacterDocument, roll: D20Roller,
): EncounterState {
  assertEncounterMutationAllowed(encounter);
  const { participantId, targetId, purpose, targetNature, communication } = command;
  if (participantId === targetId || !isSocialPurpose(purpose) ||
      (targetNature !== "animal" && targetNature !== "other") ||
      (communication !== "understands" && communication !== "cannot-understand") ||
      typeof command.appearanceMatters !== "boolean")
    throw new Error("Escolha dois personagens e uma interação válida.");
  const matches = (id: string, sheet: CharacterDocument) => {
    const participant = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
    const condition = Object.hasOwn(session.participants, id) ? session.participants[id] : undefined;
    return participant && condition && participant.kind !== "object" && condition.kind === "character" &&
      participant.characterId === sheet.id && getEncounterParticipantUserId(participant) === sheet.userId;
  };
  if (!matches(participantId, actor) || !matches(targetId, target))
    throw new Error("Autor e alvo precisam de fichas vinculadas.");
  assertSessionActionAllowed(session, participantId, "standard", "mental");
  const observation = purpose === "observe";
  if (!observation && command.foeContext?.category === "animal" && targetNature !== "animal")
    throw new Error("Confirme que este alvo é um animal.");
  const readsTarget = purpose === "read-target";
  if (getSessionAwareness(session, participantId) === "unaware" ||
      getSessionCheckRestriction(session, participantId, observation || readsTarget ? "PRO" : "PRE") === "automatic-failure" ||
      (!observation && (getSessionAwareness(session, targetId) === "unaware" ||
        (["INT", "PRO", "PRE"] as const).some((ability) => getSessionCheckRestriction(session, targetId, ability) === "automatic-failure"))))
    throw new Error("O autor ou o alvo não pode participar da interação.");
  const skillId = purpose === "deceive" ? "ENGANACAO" : purpose === "coerce" ? "INTIMIDACAO"
    : readsTarget ? "INTUICAO" : observation ? "PERCEPCAO" : "PERSUASAO";
  const modifiers = [...getSkillModifiers(skillId, actor, session, participantId)];
  const social = !observation && !readsTarget;
  const empathy = (social || readsTarget) && targetNature === "animal" && hasPositiveAdvantage(actor.advantages, "empatia_animal");
  if (!observation && targetNature === "animal") {
    if (!empathy) modifiers.push({ label: "Interação com animal", value: -10 });
  } else if (social) {
    if (communication === "cannot-understand") modifiers.push({ label: "Comunicação", value: -5 });
    const intelligence = getSessionAbilityRankProjection(session, targetId, "INT");
    const rank = intelligence.status === "known" ? intelligence.effectiveRank
      : target.attributes.find(({ id }) => id === "INT")?.value;
    if (rank === -5) modifiers.push({ label: "Intelecto do alvo", value: -5 });
  }
  const favoredFoe = (skillId === "ENGANACAO" || skillId === "INTIMIDACAO" ||
    skillId === "INTUICAO" || skillId === "PERCEPCAO") &&
    command.foeContext !== undefined && hasMatchedFavoredFoe(actor.advantages, command.foeContext);
  if (favoredFoe) modifiers.push({ label: "Inimigo Favorito", value: 2 });

  const attractive = actor.advantages.filter((entry) => entry.advantageId === "atrativo");
  const ranks = attractive.length === 1 ? attractive[0].ranks : 0;
  const attractiveBonus: 2 | 5 | undefined = command.appearanceMatters && social && purpose !== "coerce"
    ? (ranks === 2 ? 5 : ranks === 1 ? 2 : undefined)
    : undefined;
  if (attractiveBonus) modifiers.push({ label: "Atrativo", value: attractiveBonus });
  const receipt = {
    participantId, targetId, purpose, ...(empathy ? { animalEmpathy: true as const } : {}),
    ...(attractiveBonus === undefined ? {} : { attractiveBonus }),
    ...(favoredFoe ? { favoredFoe: true as const } : {}),
  };

  if (purpose === "seduce" || purpose === "change-attitude" || purpose === "observe") {
    const difficulty = command.difficulty;
    if (!Number.isSafeInteger(difficulty) || difficulty < 0 || difficulty > 100)
      throw new Error("Informe uma CD válida escolhida pelo mestre.");
    const result = rollCheck({
      kind: "pericia", modifiers, target: { kind: "cd", label: SOCIAL_PURPOSES[purpose], value: difficulty },
      ...(observation ? { checkTrait: "perception" as const } : {}),
    }, roll);
    return { ...encounter, lastSocialInteraction: { ...receipt, outcome: result.outcome, total: result.total, difficulty } };
  }

  const insight = { label: "Intuição", kind: "pericia", modifiers: getSkillModifiers("INTUICAO", target, session, targetId) } as const;
  const other = purpose === "deceive" || readsTarget
    ? { label: "Enganação", kind: "pericia", modifiers: getSkillModifiers("ENGANACAO", target, session, targetId) } as const
    : { label: "Vontade", kind: "defesa", modifiers: [
      { label: "Vontade", value: projectCharacterDefenses({
        attributes: target.attributes, defenses: target.defenses, session, participantId: targetId,
      }).vontade.total },
      ...collectTemporaryModifiers(session, targetId, "defesa"),
    ] } as const;
  const second = readsTarget || sum(other.modifiers) > sum(insight.modifiers) ? other : insight;
  const result = resolveOpposedCheck({
    first: { label: SOCIAL_PURPOSES[purpose], kind: "pericia", modifiers },
    second,
  }, roll);
  return { ...encounter, lastSocialInteraction: {
    ...receipt, outcome: result.winner === "first" ? "success" : "failure",
    total: result.first.total, opposingTotal: result.second.total,
  } };
}
