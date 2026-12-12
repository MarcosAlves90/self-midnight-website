import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { isTabletopAccountDocumentId, readTabletopOwnedSheet } from "@/lib/tabletop-account-access";
import { TabletopError } from "@/services/repository/tabletop-roster";
import type { DocumentReference } from "firebase-admin/firestore";
import { prepareDiceReceipt, tabletopDiceAvailable, validD20Faces } from "./tabletop-dice-receipts";
import { readDiceTableAccess } from "./tabletop-dice-settings";
import { mapStoredEncounter } from "./[encounterId]/encounter-route-support";

type Actor = { uid: string; isAdministrator: boolean };
type PublishedEvent = Extract<EncounterEventCommand, { type: "vehicle-maneuver" | "resolve-vehicle-pursuit" }>;
export function isPublishedDiceEvent(command: EncounterEventCommand): command is PublishedEvent {
  return command.type === "vehicle-maneuver" || command.type === "resolve-vehicle-pursuit";
}

/** Only exact raw faces which the ordinary table snapshot already exposes.
 * Do not scan arbitrary check results, totals, audit logs, or request bodies for faces. */
export function projectPublishedEventDice(command: PublishedEvent, result: EncounterDocument, beforeVersion: number) {
  if (!result.tabletop || result.status !== "active" || result.version !== beforeVersion + 1) return;
  if (command.type === "vehicle-maneuver") {
    const resolution = result.state.lastVehicleManeuver;
    if (resolution?.participantId !== command.participantId || resolution.maneuverId !== command.maneuverId ||
        !resolution.check || resolution.check.request.rollSource) return;
    const faces = [resolution.check.request.d20];
    return validD20Faces(faces) ? { faces, subjectIds: [resolution.participantId] } : undefined;
  }
  const chase = result.state.lastVehiclePursuit;
  if (!chase || chase.pursuerParticipantId !== command.pursuerParticipantId ||
      chase.pursuedParticipantId !== command.pursuedParticipantId) return;
  const faces = [
    ...(chase.pursuer.kind === "resolved" ? [chase.pursuer.d20] : []),
    ...(chase.pursued.kind === "resolved" ? [chase.pursued.d20] : []),
    ...(chase.tieBreak ? [chase.tieBreak.d20] : []),
  ];
  return validD20Faces(faces) ? {
    faces, subjectIds: [chase.pursuerParticipantId, chase.pursuedParticipantId],
  } : undefined;
}

/** Called after accepting the ordinary action. This separate transaction is
 * dispensable: outages, newer snapshots and delayed tasks can drop animation. */
export async function publishVehicleDice(
  table: DocumentReference, actor: Actor, command: PublishedEvent, version: number,
  sharingAtRoll: boolean,
) {
  if (!tabletopDiceAvailable()) return;
  const db = table.firestore;
  await db.runTransaction(async (tx) => {
    const { raw } = await readDiceTableAccess(db, tx, table, actor);
    const document = mapStoredEncounter(table.id, raw);
    if (document.version !== version || Date.now() - document.updatedAt.getTime() > 4_000) return;
    const dice = projectPublishedEventDice(command, document, version - 1);
    if (!dice) return;
    // A player's sheet may be visible to its owner but not to the rest of the
    // table. Never place such a roll in a table-wide receipt.
    for (const id of dice.subjectIds) {
      const participant = Object.hasOwn(document.state.participants, id) ? document.state.participants[id] : undefined;
      if (!participant) return;
      if (participant.kind === "object") continue;
      const owner = getEncounterParticipantUserId(participant);
      if (!isTabletopAccountDocumentId(owner) || !isTabletopAccountDocumentId(participant.characterId) || participant.npcCampaignId) return;
      try {
        await readTabletopOwnedSheet(db, tx, owner, participant.characterId, "");
      } catch (error) {
        if (error instanceof TabletopError) return;
        throw error;
      }
    }
    const stage = await prepareDiceReceipt(tx, table, { rollerId: actor.uid,
      rollerRole: actor.isAdministrator ? "gm" : "player", audience: "eligible-table" }, version - 1, version, sharingAtRoll);
    stage?.(version, dice.faces, dice.faces.length, dice.subjectIds);
  });
}
