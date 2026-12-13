import { sceneNoteStyle } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { groupMemberKey, type GroupMember, type GroupMemberStamp } from "./tabletop-groups";
import { imageFrame, mapArtTextWidth, strokeFrame, type MapArtImage, type MapArtPoint, type MapArtStroke, type MapArtText } from "./tabletop-map-art";
import { isCreatedObjectParticipant, listEncounterMapParticipantIds } from "@/modules/encounter-state/domain/created-object-participants";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export type CanvasGroupBoard = {
  encounter: EncounterDocument;
  images: readonly MapArtImage[];
  strokes: readonly MapArtStroke[];
  texts: readonly MapArtText[];
};
type ArtworkDimensions = { width: number; height: number };
type PlacedMember = GroupMemberStamp & { position: MapArtPoint; locked: boolean; artSize?: ArtworkDimensions };
/** The renderer uses this same placed-token inventory. Attachments that move
 * implicitly are intentionally excluded: a group may only move its own members. */
export function listGroupableCanvasMembers(board: CanvasGroupBoard) {
  const { state, version } = board.encounter;
  const carriers = new Set(Object.values(state.participants).flatMap(({ ridingVehicleParticipantId }) =>
    ridingVehicleParticipantId ? [ridingVehicleParticipantId] : []));
  const members = new Map<string, PlacedMember>();
  const add = (kind: GroupMember["kind"], id: string, position: MapArtPoint, locked: boolean | undefined,
    revision = version, artSize?: ArtworkDimensions) => {
    const item = { kind, id, revision, position: { x: position.x, y: position.y }, locked: locked === true, artSize };
    members.set(groupMemberKey(item), item);
  };
  for (const id of listEncounterMapParticipantIds(state)) {
    if (!Object.hasOwn(state.participants, id)) continue;
    const token = state.participants[id];
    if (token.remoteCampaignVehicle || carriers.has(id) || token.ridingVehicleParticipantId ||
        isCreatedObjectParticipant(state, id)) continue;
    if (token.position) add("participant", id, token.position, token.positionLocked);
    if (token.vehicleControlMode === "remote" && token.vehiclePosition)
      add("remote-vehicle", id, token.vehiclePosition, token.vehiclePositionLocked);
  }
  for (const marker of state.tabletopAssets?.markers ?? []) {
    const size = marker.kind === "note" ? sceneNoteStyle(marker).size : undefined;
    add("marker", marker.id, marker.position, marker.positionLocked, version, size ? { width: size, height: size } : undefined);
  }
  for (const item of board.images) {
    const { x, y, width, height } = imageFrame(item);
    add("image", item.id, { x, y }, item.positionLocked, item.revision ?? 0, { width, height });
  }
  for (const item of board.strokes) {
    const { x, y, width, height } = strokeFrame(item);
    add("stroke", item.id, { x, y }, item.positionLocked, item.revision ?? 0, { width, height });
  }
  for (const item of board.texts)
    add("text", item.id, item.anchor, item.positionLocked, item.revision ?? 0, { width: mapArtTextWidth, height: 1 });
  return members;
}
