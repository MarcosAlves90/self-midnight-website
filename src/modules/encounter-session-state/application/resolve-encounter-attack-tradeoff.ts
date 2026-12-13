import type { CharacterDocument } from "@/lib/types/character";
import {
  resolveAttackTradeoff,
  type AttackTradeoffChoice,
} from "../../advantages/domain/attack-tradeoff";
import { projectCharacterCombatDefenses } from "../../character-defense/domain/project-character-toughness";
import type { EncounterState } from "../../encounter-state";
import {
  getAttackTradeoffStance,
  storeAttackTradeoffStance,
} from "../../session-state/domain/attack-tradeoff-stance";
import type { SessionState } from "../../session-state";

const labels = {
  accurate: "Ataque Acurado",
  "all-out": "Ataque Tudo ou Nada",
  defensive: "Ataque Defensivo",
} as const;

export function resolveEncounterAttackTradeoff(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  character: Pick<CharacterDocument, "attributes" | "defenses" | "advantages"> &
    Partial<Pick<CharacterDocument, "powers" | "status">>,
  input: {
    choice?: AttackTradeoffChoice;
    attackBonus: number;
    effectRank: number;
    powerAttackPenalty?: number;
  },
) {
  const active = getAttackTradeoffStance(session, actorId);
  const choice = input.choice ?? active;
  if (!choice) return { session, effectRank: input.effectRank };
  if (!encounter.started || encounter.activeParticipantId !== actorId)
    throw new Error("Escolha a manobra na vez do combatente.");
  if (
    (input.powerAttackPenalty ?? 0) > 0 ||
    encounter.participants[actorId]?.powerAttackManeuver !== undefined
  )
    throw new Error("Não combine esta manobra com Ataque Poderoso.");

  // Remove the stored stance from the projection, not the live state: its own
  // adjustment must never raise a cap or be charged twice on another attack.
  const actor = session.participants[actorId];
  const sheetSession =
    active && actor
      ? {
          ...session,
          participants: {
            ...session.participants,
            [actorId]: { ...actor, attackTradeoffStance: undefined },
          },
        }
      : session;
  const baseDefense = projectCharacterCombatDefenses({
    attributes: character.attributes,
    defenses: character.defenses,
    powers: character.powers,
    powerLevel: character.status?.powerLevel,
    advantages: character.advantages,
    session: sheetSession,
    participantId: actorId,
  });
  const adjustment = resolveAttackTradeoff(choice, {
    attackBonus: input.attackBonus,
    effectRank: input.effectRank,
    dodge: baseDefense.esquiva.total,
    parry: baseDefense.aparar.total,
    advantages: character.advantages,
  });
  return {
    session: storeAttackTradeoffStance(session, actorId, choice),
    choice,
    effectRank: adjustment.effectRank,
    attackModifier: {
      label: labels[choice.maneuver],
      value: adjustment.attackAdjustment,
    },
  };
}
