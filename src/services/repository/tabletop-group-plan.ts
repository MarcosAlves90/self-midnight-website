import { groupMemberKey, tabletopGroupCellFeet, type GroupMemberStamp, type GroupOffset } from "@/lib/tabletop-groups";
import { imageFrame, parseMapArtPoint, placeStroke, strokeFrame, type MapArtImage, type MapArtPoint, type MapArtStroke, type MapArtText } from "@/lib/tabletop-map-art";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { isSceneMarkerPosition } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { listGroupableCanvasMembers, type CanvasGroupBoard } from "@/lib/tabletop-group-members";
export { listGroupableCanvasMembers, type CanvasGroupBoard } from "@/lib/tabletop-group-members";
import { TabletopError } from "./tabletop-roster";

const error = (message: string) => new TabletopError(409, message);
const stale = () => error("A posição ou os membros do grupo mudaram. Selecione-o novamente.");

export function resolveGroupMembers(board: CanvasGroupBoard, expected: readonly GroupMemberStamp[]) {
  const inventory = listGroupableCanvasMembers(board);
  return expected.map((stamp) => {
    const placed = inventory.get(groupMemberKey(stamp));
    if (!placed || placed.revision !== stamp.revision) throw stale();
    return placed;
  });
}

/** Calculate everything before the caller writes any document. Offsets are in
 * grid cells; materialized artwork and gameplay positions keep native units. */
export function planTabletopGroupMove(
  board: CanvasGroupBoard, expected: readonly GroupMemberStamp[], offset: GroupOffset,
): CanvasGroupBoard {
  assertEncounterMutationAllowed(board.encounter.state);
  const members = resolveGroupMembers(board, expected);
  if (members.some(({ locked }) => locked)) throw error("Uma peça do grupo está com a posição travada.");
  const markerDestinations = new Map<string, MapArtPoint>();
  const imageUpdates = new Map<string, MapArtImage>();
  const strokeUpdates = new Map<string, MapArtStroke>();
  const textUpdates = new Map<string, MapArtText>();
  let state = board.encounter.state;
  for (const member of members) {
    const { x, y } = member.position;
    if (member.kind === "participant" || member.kind === "remote-vehicle" || member.kind === "marker") {
      const position = { x: x + offset.columns * tabletopGroupCellFeet, y: y + offset.rows * tabletopGroupCellFeet };
      if (!Number.isSafeInteger(position.x) || !Number.isSafeInteger(position.y))
        throw error("Uma peça do grupo ficaria fora do mapa.");
      if (member.kind === "marker") {
        if (!isSceneMarkerPosition(position)) throw error("Um marcador do grupo ficaria fora da grade.");
        markerDestinations.set(member.id, position);
      } else {
        try {
          const next = applyEncounterEvent(state, {
            type: member.kind === "participant" ? "set-position" : "set-vehicle-position", participantId: member.id, position,
          }, board.encounter.session);
          if (!next.changed) throw stale();
          state = next.state;
        } catch (cause) {
          if (cause instanceof TabletopError) throw cause;
          throw error("Uma peça do grupo não pode ser movida para este ponto.");
        }
      }
      continue;
    }
    const position = parseMapArtPoint({ x: x + offset.columns, y: y + offset.rows });
    if (!position) throw error("Uma marcação do grupo ficaria fora dos limites.");
    if (member.kind === "image") {
      const image = board.images.find(({ id }) => id === member.id)!;
      const { width, height } = imageFrame(image);
      if (position.x + width > 4096 || position.y + height > 4096 || height > 4096)
        throw error("Uma imagem do grupo ficaria fora dos limites.");
      imageUpdates.set(image.id, { ...image, placement: { ...position, width }, revision: member.revision + 1 });
    } else if (member.kind === "stroke") {
      const stroke = board.strokes.find(({ id }) => id === member.id)!;
      const moved = placeStroke(stroke, { ...position, width: strokeFrame(stroke).width });
      if (!moved) throw error("Um desenho do grupo ficaria fora dos limites.");
      strokeUpdates.set(stroke.id, moved);
    } else {
      const item = board.texts.find(({ id }) => id === member.id)!;
      textUpdates.set(item.id, { ...item, anchor: position, revision: member.revision + 1 });
    }
  }
  const assets = state.tabletopAssets;
  if (assets && markerDestinations.size) {
    // Check occupancy in the finished formation, not in the order of moves.
    const occupied = new Map<string, boolean>();
    const markers = assets.markers.map((marker) => {
      const position = markerDestinations.get(marker.id);
      const next = position ?? marker.position;
      const key = next.x + ":" + next.y;
      if (occupied.has(key) && (position || occupied.get(key))) throw error("Uma casa do grupo já tem um marcador.");
      occupied.set(key, !!position);
      return position ? { ...marker, position } : marker;
    });
    state = { ...state, tabletopAssets: { ...assets, markers } };
  }
  return {
    encounter: { ...board.encounter, state },
    images: imageUpdates.size ? board.images.map((item) => imageUpdates.get(item.id) ?? item) : board.images,
    strokes: strokeUpdates.size ? board.strokes.map((item) => strokeUpdates.get(item.id) ?? item) : board.strokes,
    texts: textUpdates.size ? board.texts.map((item) => textUpdates.get(item.id) ?? item) : board.texts,
  };
}
