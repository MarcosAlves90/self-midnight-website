import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { sceneObjectParticipantId, type TabletopSceneAssetCommand } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { equalTabletopLabelStyle } from "@/lib/tabletop-text-style";
import type { EncounterDocument } from "./encounter-repo";
import { addTabletopObject, placeExistingTabletopPiece, TabletopError } from "./tabletop-roster";

const LIMIT = 64;

export function applyTabletopSceneAssetCommand(
  document: EncounterDocument,
  command: TabletopSceneAssetCommand,
  newId: string,
): EncounterDocument {
  if (command.expectedVersion !== document.version)
    throw new TabletopError(409, "A mesa mudou. Confira a cena e tente novamente.");
  assertEncounterMutationAllowed(document.state);
  const { library, markers } = document.state.tabletopAssets ?? { library: [], markers: [] };
  const save = (nextLibrary = library, nextMarkers = markers): EncounterDocument => ({
    ...document,
    state: { ...document.state, tabletopAssets: { library: nextLibrary, markers: nextMarkers } },
    version: document.version + 1,
    updatedAt: new Date(),
  });
  if (command.type === "create-scene-asset") {
    if (library.length >= LIMIT) throw new TabletopError(409, "Esta mesa atingiu o limite de peças salvas.");
    return save([...library, { ...command.draft, id: newId }]);
  }
  if (command.type === "edit-scene-note" || command.type === "move-scene-marker" || command.type === "set-scene-marker-position-lock" || command.type === "remove-scene-marker") {
    const marker = markers.find(({ id }) => id === command.markerId);
    if (!marker || (command.type === "edit-scene-note" && marker.kind !== "note"))
      throw new TabletopError(404, "Este marcador não existe nesta mesa.");
    if (command.type === "remove-scene-marker") return save(library, markers.filter(({ id }) => id !== marker.id));
    if (command.type === "set-scene-marker-position-lock") {
      if ((marker.positionLocked === true) === command.locked) return document;
      const next = { ...marker };
      if (command.locked) next.positionLocked = true;
      else delete next.positionLocked;
      return save(library, markers.map((entry) => entry === marker ? next : entry));
    }
    if (command.type === "move-scene-marker") {
      const { position } = command;
      if (marker.position.x === position.x && marker.position.y === position.y) return document;
      if (marker.positionLocked) throw new TabletopError(409, "A posição desta peça está travada. O mestre precisa destravá-la.");
      if (markers.some((entry) => entry.id !== marker.id && entry.position.x === position.x && entry.position.y === position.y))
        throw new TabletopError(409, "Esta casa já tem um marcador.");
      return save(library, markers.map((entry) => entry.id === marker.id ? { ...entry, position } : entry));
    }
    if (marker.kind !== "note") throw new TabletopError(404, "Esta anotação não existe nesta mesa.");
    if (marker.positionLocked) throw new TabletopError(409, "Destrave esta anotação antes de editá-la.");
    const color = command.color ?? marker.color;
    const style = command.style ?? marker.style;
    if (command.text === marker.text && color === marker.color &&
        style?.size === marker.style?.size && equalTabletopLabelStyle(style, marker.style)) return document;
    return save(library, markers.map((entry) => entry === marker
      ? { ...marker, text: command.text, color, ...(style ? { style } : {}) } : entry));
  }
  const markerCellInUse = markers.some(({ position }) => position.x === command.position.x && position.y === command.position.y);
  if (command.type === "place-scene-asset") {
    const asset = library.find(({ id }) => id === command.assetId);
    if (!asset) throw new TabletopError(404, "Esta peça não existe nesta mesa.");
    if (asset.kind === "object") {
      const participantId = sceneObjectParticipantId(asset.id);
      if (Object.hasOwn(document.state.participants, participantId))
        return placeExistingTabletopPiece(document, { ...command, type: "place-existing-piece", participantId });
      return addTabletopObject(document, { type: "add-object", label: asset.label, material: asset.material },
        participantId, command.position);
    }
    if (markers.some((entry) => entry.kind === "mount" && entry.assetId === asset.id))
      throw new TabletopError(409, "Esta montaria já está no mapa.");
    if (markerCellInUse) throw new TabletopError(409, "Esta casa já tem um marcador.");
    if (markers.length >= LIMIT) throw new TabletopError(409, "Esta mesa atingiu o limite de marcadores.");
    return save(library, [...markers, { id: newId, kind: "mount", position: command.position, assetId: asset.id }]);
  }
  if (markerCellInUse) throw new TabletopError(409, "Esta casa já tem um marcador.");
  if (markers.length >= LIMIT) throw new TabletopError(409, "Esta mesa atingiu o limite de marcadores.");
  return save(library, [...markers, { id: newId, kind: "note", position: command.position, color: command.color, text: command.text ?? "", ...(command.style ? { style: command.style } : {}) }]);
}
