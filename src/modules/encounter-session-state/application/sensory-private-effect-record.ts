import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { PrivateSensoryEffect } from "./sensory-scene-state";

export interface PrivateSensoryEffectRecord {
  readonly encounterId: string;
  readonly gmId: string;
  readonly ownerId: string;
  readonly sheetId: string;
  readonly effect: PrivateSensoryEffect;
}

function activeLink(current: EncounterDocument, actorId: string) {
  const actor = Object.hasOwn(current.state.participants, actorId) ? current.state.participants[actorId] : undefined;
  if (!actor?.characterId || actor.kind === "object") return;
  const ownerId = getEncounterParticipantUserId(actor);
  if (!ownerId || (ownerId !== current.adminId && !current.participantUserIds.includes(ownerId))) return;
  return { sheetId: actor.characterId, ownerId };
}

export function bindPrivateSensoryEffect(
  current: EncounterDocument, effect: PrivateSensoryEffect,
): PrivateSensoryEffectRecord {
  const linked = activeLink(current, effect.actorId);
  if (!linked) throw new Error("O efeito sensorial precisa de uma ficha vinculada.");
  return { ...linked, gmId: current.adminId, encounterId: current.id, effect };
}

export function readBoundPrivateSensoryEffect(
  current: EncounterDocument, record: PrivateSensoryEffectRecord,
): PrivateSensoryEffect | undefined {
  if (record.encounterId !== current.id || record.gmId !== current.adminId || !record.effect) return;
  const link = activeLink(current, record.effect.actorId);
  return link?.ownerId === record.ownerId && link.sheetId === record.sheetId ? record.effect : undefined;
}
