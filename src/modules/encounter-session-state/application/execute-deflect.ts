import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { projectCharacterToughness } from "@/modules/character-defense";
import { applyEncounterEvent, getEncounterParticipantUserId, isLineOfEffectBlocked, isValidEncounterPosition, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { capDeflectRank, cloneActiveDeflect, readBasicDeflectSource } from "@/modules/power-uses/domain/deflect-profile";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { getSessionActionRestriction } from "@/modules/session-state";
import type { SessionState } from "@/modules/session-state";
import type { AttackTarget } from "@/modules/combat-resolution";
import { checkDirectDamageRange } from "./check-direct-damage-range";

export interface DeflectCommand {
  type: "prepare-deflect";
  participantId: string;
  powerId: string;
  targetId: string;
  expectedVersion: number;
}

function range(encounter: EncounterState, id: string, target: string, rank: number) {
  const a = encounter.participants[id]?.position;
  const b = encounter.participants[target]?.position;
  if (!isValidEncounterPosition(a) || !isValidEncounterPosition(b) || isLineOfEffectBlocked(a, b, encounter.lineOfEffectBlockers)) return;
  const checked = checkDirectDamageRange(a, b, { range: "ranged", rank });
  return checked.eligible ? checked.attackPenalty : undefined;
}

export function executeDeflect(
  encounter: EncounterState, session: SessionState, version: number, command: DeflectCommand, character: CharacterDocument,
) {
  assertEncounterMutationAllowed(encounter);
  const { participantId: id, targetId, powerId } = command;
  if (command.expectedVersion !== version || !Number.isSafeInteger(version) || version < 1) throw new Error("O encontro mudou.");
  const actor = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
  const ward = Object.hasOwn(encounter.participants, targetId) ? encounter.participants[targetId] : undefined;
  const row = session.participants[id];
  if (!encounter.started || encounter.activeParticipantId !== id || !actor || actor.kind === "object" ||
      actor.characterId !== character.id || getEncounterParticipantUserId(actor) !== character.userId ||
      row?.kind !== "character" || !ward?.characterId || ward.kind === "object" || session.participants[targetId]?.kind !== "character")
    throw new Error("Deflexão exige a ficha ativa e um personagem válido para proteger.");
  if (row.activeDeflect) throw new Error("Já existe uma Deflexão ativa.");
  const source = character.powers.filter((power) => power.id === powerId);
  const verified = source.length === 1 ? readBasicDeflectSource(source[0]) : undefined;
  if (!verified || !isEncounterDevicePowerAvailable(encounter, session, id, powerId) ||
      hasSuppressedActivePower(encounter.nullifySuppressions, id, powerId))
    throw new Error("A fonte de Deflexão não é verificável ou está indisponível.");
  if (range(encounter, id, targetId, verified.rank) === undefined)
    throw new Error("O personagem protegido precisa estar dentro do alcance e da linha de efeito.");
  const activeDeflect = cloneActiveDeflect({ ...verified, targetId, powerLevel: character.status.powerLevel, startedRound: encounter.round });
  const state = applyEncounterEvent(encounter, { type: "spend-action", participantId: id, actionType: "standard", actionNature: "physical" }, session).state;
  return { encounter: state, session: { ...session, participants: { ...session.participants, [id]: { ...row, activeDeflect } } } };
}

/** Direct Dodge/Parry rolls only. Standard cost was paid by the deflector; this does not spend a reaction. */
export function applyPreparedDeflect(
  encounter: EncounterState, session: SessionState, targetId: string, character: CharacterDocument, target: AttackTarget,
): AttackTarget {
  if (target.defenseless) return target;
  const eligible = Object.entries(session.participants).flatMap(([id, row]) => {
    const receipt = row.activeDeflect;
    if (!receipt || receipt.targetId !== targetId || !Object.hasOwn(encounter.participants, id) ||
        receipt.startedRound > encounter.round || receipt.startedRound + 1 < encounter.round ||
        !isEncounterDevicePowerAvailable(encounter, session, id, receipt.powerId) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, id, receipt.powerId) ||
        getSessionActionRestriction(session, id) === "stunned") return [];
    const penalty = range(encounter, id, targetId, receipt.rank);
    if (penalty === undefined) return [];
    const toughness = projectCharacterToughness({ ...character, session, participantId: targetId, powerLevel: character.status.powerLevel }).total;
    return [capDeflectRank(receipt.rank, receipt.powerLevel, character.status.powerLevel, toughness) + penalty];
  });
  if (!eligible.length) return target;
  const rank = Math.max(...eligible);
  const alternative = target.defendCheck ? target.defendCheck.rank + (target.defendCheck.improved ? 2 : 0) : target.value - 10;
  if (rank < alternative) return target; // Do not replace a better active defense with a weaker Deflect.
  return { ...target, label: "Deflexão", defendCheck: { rank, improved: false } };
}

export function clearDeflectForIncomingTurn(session: SessionState, participantId: string | null) {
  const row = participantId ? session.participants[participantId] : undefined;
  if (!row?.activeDeflect || !participantId) return session;
  const next = { ...row };
  delete next.activeDeflect;
  return { ...session, participants: { ...session.participants, [participantId]: next } };
}

export function reconcilePreparedDeflect(encounter: EncounterState, session: SessionState): SessionState {
  let updated = session;
  for (const [id, actor] of Object.entries(session.participants)) {
    const receipt = actor.activeDeflect;
    if (receipt && (!Object.hasOwn(encounter.participants, id) ||
        !Object.hasOwn(encounter.participants, receipt.targetId) || receipt.startedRound > encounter.round ||
        receipt.startedRound + 1 < encounter.round || getSessionActionRestriction(session, id) === "stunned" ||
        !isEncounterDevicePowerAvailable(encounter, session, id, receipt.powerId) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, id, receipt.powerId)))
      updated = clearDeflectForIncomingTurn(updated, id);
  }
  return updated;
}
