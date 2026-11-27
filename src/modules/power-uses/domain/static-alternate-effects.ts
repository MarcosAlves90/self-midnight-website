import type { CharacterDocument } from "@/lib/types/character";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { EncounterState } from "@/modules/encounter-state/domain/types";
import { DYNAMIC_ALTERNATE_MODIFIER_ID } from "@/modules/powers/domain/power-cost";
import { reviewStaticDamageArray, selectVerifiedStaticPreview, type StaticArrayReview } from "@/modules/powers/domain/static-array-readiness";
import type { Power } from "@/modules/powers/domain/types";
import type { SessionState } from "@/modules/session-state";

export interface StaticArraySelection {
  actorId: string;
  arrayId: string;
  memberId: string;
  round: number;
}

export interface StaticArrayOption {
  arrayId: string;
  label: string;
  review: StaticArrayReview;
  activeMemberId?: string;
  canSelect: boolean;
  blockedReason?: string;
}

export interface SelectStaticArrayCommand {
  type: "select-static-array";
  participantId: string;
  arrayId: string;
  memberId: string;
  expectedVersion: number;
}

function isStaticArray(power: Power) {
  if (power.alternatives === undefined) return false;
  if (!Array.isArray(power.alternatives)) return true;
  return power.alternatives.length > 0 &&
    ![power, ...power.alternatives].some((member) =>
      Array.isArray(member?.modifiers) &&
      member.modifiers.some((modifier) => modifier?.modifierId === DYNAMIC_ALTERNATE_MODIFIER_ID),
    );
}

function qualifyArray(character: CharacterDocument, array: Power): StaticArrayReview {
  const review = reviewStaticDamageArray(array);
  if (review.status !== "eligible") return review;
  const counts = new Map<string, number>();
  for (const power of character.powers) {
    const alternatives = Array.isArray(power.alternatives) ? power.alternatives : [];
    for (const member of [power, ...alternatives]) {
      if (typeof member?.id === "string")
        counts.set(member.id, (counts.get(member.id) ?? 0) + 1);
    }
  }
  if (review.members.some((member) => counts.get(member.id) !== 1))
    return { status: "ineligible", reason: "Os IDs do arranjo precisam ser únicos na ficha." };
  const memberIds = new Set(review.members.map((member) => member.id));
  if (character.assets?.some((asset) => asset.linkedPowerIds?.some((id) => memberIds.has(id))))
    return { status: "not-evaluable", reason: "O arranjo ligado a um item exige um ciclo de uso próprio." };
  return review;
}

function previous(state: Pick<EncounterState, "staticArraySelections">, actorId: string, arrayId: string) {
  return state.staticArraySelections?.find((entry) => entry.actorId === actorId && entry.arrayId === arrayId);
}

function unavailable(state: EncounterState, session: SessionState, actorId: string) {
  if (!state.started || state.activeParticipantId !== actorId)
    return "A troca fica disponível no turno do personagem.";
  try {
    assertEncounterActionAllowed(state, actorId, "free", session);
  } catch (cause) {
    return cause instanceof Error ? cause.message : "O personagem não pode fazer esta ação livre.";
  }
  return undefined;
}

export function listStaticArrayOptions(
  state: EncounterState,
  session: SessionState,
  actorId: string,
  character: CharacterDocument,
): StaticArrayOption[] {
  const restriction = unavailable(state, session, actorId);
  return character.powers.filter(isStaticArray).map((power) => {
    const review = qualifyArray(character, power);
    const soFar = previous(state, actorId, power.id);
    const blockedReason = review.status === "eligible"
      ? restriction ?? (soFar?.round === state.round ? "Você já trocou neste turno." : undefined)
      : review.status === "not-an-array" ? "Não há efeitos alternativos." : review.reason;
    const activeMemberId = review.status === "eligible"
      ? selectVerifiedStaticPreview(review, soFar?.memberId ?? power.id)?.id
      : undefined;
    return {
      arrayId: power.id,
      label: power.name,
      review,
      canSelect: review.status === "eligible" && blockedReason === undefined,
      ...(activeMemberId === undefined ? {} : { activeMemberId }),
      ...(blockedReason === undefined ? {} : { blockedReason }),
    };
  });
}

export function selectStaticArray(
  state: EncounterState,
  session: SessionState,
  character: CharacterDocument,
  command: SelectStaticArrayCommand,
): EncounterState {
  const actorId = command.participantId;
  const restriction = unavailable(state, session, actorId);
  if (restriction) throw new Error(restriction);
  const array = character.powers.find((power) => power.id === command.arrayId && isStaticArray(power));
  if (!array) throw new Error("Arranjo estático não encontrado.");
  const review = qualifyArray(character, array);
  if (!selectVerifiedStaticPreview(review, command.memberId))
    throw new Error("O efeito escolhido não pertence a um arranjo estático verificável.");
  const soFar = previous(state, actorId, array.id);
  const currentMember = soFar?.memberId ?? array.id;
  if (currentMember === command.memberId) return state;
  if (soFar?.round === state.round) throw new Error("Você já trocou neste turno.");
  return {
    ...state,
    staticArraySelections: [
      ...(state.staticArraySelections ?? []).filter((entry) => entry.actorId !== actorId || entry.arrayId !== array.id),
      { actorId, arrayId: array.id, memberId: command.memberId, round: state.round },
    ],
  };
}

export function projectStaticArrayPowers(
  state: Pick<EncounterState, "staticArraySelections">,
  actorId: string,
  character: CharacterDocument,
): CharacterDocument {
  if (!character.powers.some(isStaticArray)) return character;
  return {
    ...character,
    powers: character.powers.flatMap((power) => {
      if (!isStaticArray(power)) return [power];
      const review = qualifyArray(character, power);
      const selectedId = previous(state, actorId, power.id)?.memberId ?? power.id;
      if (!selectVerifiedStaticPreview(review, selectedId)) return [];
      const selected = [power, ...(power.alternatives ?? [])].find((entry) => entry.id === selectedId);
      if (!selected) return [];
      const projected = { ...selected };
      delete projected.alternatives;
      delete projected.primaryArrangementName;
      return [projected];
    }),
  };
}
