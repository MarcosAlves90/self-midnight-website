import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { PrivateChallengeState } from "./execute-sensory-challenge";

interface BoundParticipant { id: string; sheet: string; owner: string }
export interface PrivateSensoryChallengeRecord {
  encounterId: string;
  gmId: string;
  ownerId: string;
  targetOwnerId: string;
  actor: BoundParticipant;
  target: BoundParticipant;
  powerId: string;
  challenge: PrivateChallengeState;
}

function participant(current: EncounterDocument, id: string): BoundParticipant | undefined {
  const row = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
  if (!row?.characterId || row.kind === "object") return;
  const owner = getEncounterParticipantUserId(row);
  if (!owner || (owner !== current.adminId && !current.participantUserIds.includes(owner))) return;
  return { id, sheet: row.characterId, owner };
}

export function bindSensoryChallenge(
  current: EncounterDocument, actorId: string, targetId: string, powerId: string, challenge: PrivateChallengeState,
): PrivateSensoryChallengeRecord {
  const actor = participant(current, actorId);
  const target = participant(current, targetId);
  if (!actor || !target || actor.id === target.id) throw new Error("O teste precisa de fichas vinculadas.");
  return { encounterId: current.id, gmId: current.adminId, ownerId: actor.owner, targetOwnerId: target.owner,
    actor, target, powerId, challenge };
}

export function readSensoryChallenge(
  current: EncounterDocument, actorId: string, targetId: string, powerId: string,
  stored: PrivateSensoryChallengeRecord | undefined,
): PrivateChallengeState | undefined {
  if (!stored || stored.encounterId !== current.id || stored.gmId !== current.adminId ||
      stored.powerId !== powerId || stored.actor?.id !== actorId || stored.target?.id !== targetId) return;
  const actor = participant(current, actorId);
  const target = participant(current, targetId);
  if (actor && target && actor.owner === stored.ownerId && actor.owner === stored.actor.owner && actor.sheet === stored.actor.sheet &&
      target.owner === stored.targetOwnerId && target.owner === stored.target.owner && target.sheet === stored.target.sheet) return stored.challenge;
}
