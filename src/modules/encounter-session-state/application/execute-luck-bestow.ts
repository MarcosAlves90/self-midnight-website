import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { getEncounterParticipantUserId, isLineOfEffectBlocked, isValidEncounterPosition, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { cloneLuckBestowReceipt, isBasicBestowLuckControl } from "@/modules/power-uses/domain/luck-control-profile";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { applySessionEvent, getSessionActionRestriction, type SessionState } from "@/modules/session-state";

export interface LuckBestowCommand {
  type: "bestow-hero-point";
  participantId: string;
  powerId: string;
  targetId: string;
  expectedVersion: number;
  perceptionConfirmed: true;
}

/** Bestow is voluntary and may happen outside the donor's turn. It moves one
 * real point, records the recipient, and spends no standard, move or free action.
 */
export function executeLuckBestow(
  encounter: EncounterState, session: SessionState, version: number, command: LuckBestowCommand, character: CharacterDocument,
) {
  assertEncounterMutationAllowed(encounter);
  const { participantId: id, targetId, powerId } = command;
  if (command.expectedVersion !== version || !Number.isSafeInteger(version) || version < 1) throw new Error("O encontro mudou.");
  const actor = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
  const target = Object.hasOwn(encounter.participants, targetId) ? encounter.participants[targetId] : undefined;
  const row = session.participants[id];
  const recipient = session.participants[targetId];
  if (!encounter.started || targetId === id || !actor?.characterId || actor.kind === "object" ||
      actor.characterId !== character.id || getEncounterParticipantUserId(actor) !== character.userId ||
      row?.kind !== "character" || !target?.characterId || target.kind === "object" || recipient?.kind !== "character")
    throw new Error("Controle de Sorte exige duas fichas distintas no encontro.");
  const position = actor.position;
  const destination = target.position;
  if (command.perceptionConfirmed !== true || !isValidEncounterPosition(position) || !isValidEncounterPosition(destination) ||
      isLineOfEffectBlocked(position, destination, encounter.lineOfEffectBlockers))
    throw new Error("Confirme a percepção precisa do destinatário e a linha de efeito.");
  const powers = character.powers.filter((power) => power.id === powerId);
  if (powers.length !== 1 || !isBasicBestowLuckControl(powers[0]) ||
      !isEncounterDevicePowerAvailable(encounter, session, id, powerId) ||
      hasSuppressedActivePower(encounter.nullifySuppressions, id, powerId) || getSessionActionRestriction(session, id) === "stunned")
    throw new Error("A fonte de Controle de Sorte não está disponível.");
  const previous = row.luckBestowReceipt;
  if (previous && previous.round > encounter.round) throw new Error("Rodada do recibo inválida.");
  const recipients = previous?.round === encounter.round ? previous.recipients : [];
  if (recipients.includes(targetId)) throw new Error("Este personagem já recebeu um ponto deste doador nesta rodada.");
  if (!Number.isSafeInteger(recipient.heroPoints) || recipient.heroPoints < 0 || !Number.isSafeInteger(recipient.heroPoints + 1))
    throw new Error("Saldo do destinatário inválido.");
  const luckBestowReceipt = cloneLuckBestowReceipt({ round: encounter.round, recipients: [...recipients, targetId] });
  const spent = applySessionEvent(session, { type: "spend-hero-point", participantId: id, purpose: "luck-control" }).state;
  return { encounter, session: { ...spent, participants: { ...spent.participants,
    [id]: { ...spent.participants[id], luckBestowReceipt },
    [targetId]: { ...recipient, heroPoints: recipient.heroPoints + 1 },
  } } };
}
