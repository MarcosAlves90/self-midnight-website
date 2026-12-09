import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { isTerminalCondition } from "@/modules/session-state/domain/condition-implications";
import {
  buildCharacterSkillCheckRequest,
  getCharacterSkillCheckAutomaticFailureDetails,
} from "@/modules/skill-resolution/domain/resolve-character-skill";

import type { AdventureMapSnapshot } from "./adventure-map-transfer";

export interface PreparedAdventureSkill {
  id: string;
  participantId: string;
  skillId: string;
  difficulty: number;
}

export function projectAdventureSkill({
  map, ownerId, character, check,
}: {
  map: AdventureMapSnapshot;
  ownerId: string;
  character: CharacterDocument;
  check: PreparedAdventureSkill;
}) {
  const { participantId, skillId, difficulty, id } = check;
  const token = Object.hasOwn(map.encounter.participants, participantId) ? map.encounter.participants[participantId] : undefined;
  const actor = Object.hasOwn(map.session.participants, participantId) ? map.session.participants[participantId] : undefined;
  if (map.status !== "active" || !token?.characterId || token.kind === "object" || actor?.kind !== "character" ||
      token.characterId !== character.id || character.userId !== ownerId || getEncounterParticipantUserId(token) !== ownerId ||
      (map.encounter.started && map.encounter.activeParticipantId !== token.id) ||
      actor.conditions.some(({ conditionId }) => isTerminalCondition(conditionId))) {
    throw new Error("A ficha não pode fazer este teste neste mapa.");
  }
  if (!Number.isSafeInteger(difficulty) || difficulty < 0 || difficulty > 100)
    throw new Error("Classe de Dificuldade inválida.");
  const available = character.skills.filter((skill) => skill.id === skillId && !skill.isTemplate);
  if (available.length !== 1) throw new Error("Perícia não encontrada na ficha.");
  const base = {
    skillId, skills: available, attributes: character.attributes, advantages: character.advantages,
    targetMode: "difficulty" as const, target: { label: "CD", kind: "cd" as const, value: difficulty },
    session: map.session, participantId,
  };
  if (getCharacterSkillCheckAutomaticFailureDetails(base))
    throw new Error("Este teste tem falha automática e não pode usar Sorte.");
  const breakdown = buildCharacterSkillCheckRequest(base).modifiers;
  const modifier = breakdown.reduce((sum, item) => sum + item.value, 0);
  if (!Number.isSafeInteger(modifier)) throw new Error("O bônus do teste é inválido.");
  const label = available[0].name.trim();
  if (!label || label.length > 120) throw new Error("Nome de perícia inválido.");
  return { id, participantId, label, modifier, difficulty, ownerId, characterId: character.id, encounterId: map.encounter.id };
}
