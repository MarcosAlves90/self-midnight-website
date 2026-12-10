import { projectArrayDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { resolveArrayDevice } from "@/modules/asset-uses/domain/array-device-links";
import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { hasSuppressedArray } from "./nullify-suppression-ledger";
import type { CharacterDocument } from "@/lib/types/character";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { EncounterState } from "@/modules/encounter-state/domain/types";
import { DYNAMIC_ALTERNATE_MODIFIER_ID, isRemovableModifier } from "@/modules/powers/domain/power-cost";
import { reviewStaticDamageArray, selectVerifiedStaticPreview, type StaticArrayReview } from "@/modules/powers/domain/static-array-readiness";
import { findAlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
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

function qualifyArray(character: Pick<CharacterDocument, "powers" | "assets">, array: Power): StaticArrayReview {
  const review = reviewStaticDamageArray(array);
  if (review.status !== "eligible") return review;
  const membership = findAlternateArrayMembership(character.powers, array.id);
  if (!membership || membership.arrayId !== array.id)
    return { status: "ineligible", reason: "Os IDs do arranjo precisam ser únicos na ficha." };
  if (resolveArrayDevice(character.assets ?? [], membership).kind === "invalid")
    return { status: "not-evaluable", reason: "Vincule o arranjo inteiro a um único Device pelo poder principal." };
  return review;
}

function isSuppressed(state: Pick<EncounterState, "nullifySuppressions">, actorId: string, character: Pick<CharacterDocument, "powers" | "assets">, array: Power) {
  const membership = findAlternateArrayMembership(character.powers, array.id);
  return membership !== undefined && hasSuppressedArray(state.nullifySuppressions, actorId, membership);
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
      ? (isSuppressed(state, actorId, character, power) ? "O arranjo está suprimido." : undefined) ??
        (!isSessionDevicePowerAvailable(session, actorId, power.id) ? "O Device do arranjo está indisponível." : undefined) ?? restriction ?? (soFar?.round === state.round ? "Você já trocou neste turno." : undefined)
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
  if (isSuppressed(state, actorId, character, array)) throw new Error("O arranjo está suprimido.");
  if (!isSessionDevicePowerAvailable(session, actorId, array.id))
    throw new Error("O Device do arranjo está indisponível.");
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

export function projectStaticArrayPowers<T extends Pick<CharacterDocument, "powers" | "assets">>(
  state: Pick<EncounterState, "staticArraySelections" | "nullifySuppressions">,
  actorId: string,
  character: T,
): T {
  if (!character.powers.some(isStaticArray)) return character;
  return {
    ...character,
    powers: character.powers.flatMap((power) => {
      if (!isStaticArray(power)) return [power];
      if (isSuppressed(state, actorId, character, power)) return [];
      const review = qualifyArray(character, power);
      const selectedId = previous(state, actorId, power.id)?.memberId ?? power.id;
      if (!selectVerifiedStaticPreview(review, selectedId)) return [];
      const selected = [power, ...(power.alternatives ?? [])].find((entry) => entry.id === selectedId);
      if (!selected) return [];
      const projected = { ...selected, descriptors: projectArrayDescriptors(power, selected), modifiers: selected.modifiers.filter((entry) => !isRemovableModifier(entry)) };
      delete projected.alternatives;
      delete projected.primaryArrangementName;
      delete projected.primaryArrangementDescriptors;
      return [projected];
    }),
  };
}
