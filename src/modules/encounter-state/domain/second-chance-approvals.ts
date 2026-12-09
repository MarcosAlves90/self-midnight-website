import {
  getSecondChanceFocuses, hasApprovedSecondChanceCombatFocus, hasSecondChanceFocus, isSecondChanceCombatFocus, secondChanceFocusKey,
  type SecondChanceCombatFocus, type SecondChanceCombatFact,
} from "@/modules/advantages/domain/second-chance";
import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId } from "./participant-identity";
import type { EncounterState } from "./types";

export interface SecondChanceApproval {
  participantId: string;
  characterId: string;
  userId: string;
  focus: SecondChanceCombatFocus;
}

export function getEncounterSecondChanceApprovals(
  state: EncounterState, participantId: string, sheet: Pick<CharacterDocument, "id" | "userId">,
): readonly SecondChanceCombatFocus[] {
  const participant = Object.hasOwn(state.participants, participantId)
    ? state.participants[participantId] : undefined;
  if (!participant || participant.kind === "object" || participant.characterId !== sheet.id ||
      getEncounterParticipantUserId(participant) !== sheet.userId) return [];
  return (state.secondChanceApprovals ?? []).flatMap((entry) =>
    entry.participantId === participantId && entry.characterId === sheet.id && entry.userId === sheet.userId &&
      isSecondChanceCombatFocus(entry.focus) ? [entry.focus] : []);
}

/** Call only after checking the encounter's GM authority and version in the same transaction. */
export function setEncounterSecondChanceApproval(
  state: EncounterState,
  participantId: string,
  sheet: Pick<CharacterDocument, "id" | "userId" | "advantages">,
  focus: SecondChanceCombatFocus,
  approved: boolean,
): EncounterState {
  if (!isSecondChanceCombatFocus(focus)) throw new Error("Escolha um foco específico de Segunda Chance.");
  const participant = Object.hasOwn(state.participants, participantId)
    ? state.participants[participantId] : undefined;
  if (!participant || participant.kind === "object" || participant.characterId !== sheet.id ||
      getEncounterParticipantUserId(participant) !== sheet.userId)
    throw new Error("A aprovação exige a ficha vinculada ao participante.");
  if (approved && !hasSecondChanceFocus(sheet.advantages, focus))
    throw new Error("O foco precisa estar registrado na vantagem do personagem.");
  const key = secondChanceFocusKey(focus);
  const before = state.secondChanceApprovals ?? [];
  const match = (entry: SecondChanceApproval) =>
    entry.participantId === participantId && entry.characterId === sheet.id &&
    entry.userId === sheet.userId && secondChanceFocusKey(entry.focus) === key;
  if (before.some(match) === approved) return state;
  const remaining = before.filter((entry) => !match(entry));
  if (approved && remaining.length >= 512) throw new Error("Limite de aprovações atingido.");
  return { ...state, secondChanceApprovals: approved
    ? [...remaining, { participantId, characterId: sheet.id, userId: sheet.userId, focus: { ...focus } }]
    : remaining };
}

/** The caller supplies verified participant-sheet data, not a profile-shaped
 * description of a roll. Reducer-only synthetic opponents have no approval. */
export function allowsEncounterSecondChance(
  state: EncounterState, participantId: string,
  sheet: object | undefined,
  fact: SecondChanceCombatFact,
): boolean {
  if (!sheet || !("id" in sheet) || typeof sheet.id !== "string" ||
      !("userId" in sheet) || typeof sheet.userId !== "string" ||
      !("advantages" in sheet) || !Array.isArray(sheet.advantages)) return false;
  return hasApprovedSecondChanceCombatFocus(sheet.advantages,
    getEncounterSecondChanceApprovals(state, participantId, { id: sheet.id, userId: sheet.userId }), fact);
}

export function listEncounterSecondChanceOptions(state: EncounterState, participantId: string, sheet: CharacterDocument) {
  const approved = getEncounterSecondChanceApprovals(state, participantId, sheet);
  const byKey = new Map(approved.map((focus) => [secondChanceFocusKey(focus), { focus, approved: true }]));
  const purchases = sheet.advantages.filter((entry) => entry?.advantageId === "segunda_chance");
  for (const focus of purchases.length === 1 ? getSecondChanceFocuses(purchases[0]) : []) {
    if (!isSecondChanceCombatFocus(focus)) continue;
    const key = secondChanceFocusKey(focus);
    if (!byKey.has(key)) byKey.set(key, { focus, approved: false });
  }
  return [...byKey.values()];
}
