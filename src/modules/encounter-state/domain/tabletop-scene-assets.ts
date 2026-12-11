import { isValidEncounterPosition } from "./area-geometry";
import { INANIMATE_OBJECT_MATERIAL_TOUGHNESS } from "@/modules/session-state/domain/inanimate-object";

export type TabletopObjectMaterial = keyof typeof INANIMATE_OBJECT_MATERIAL_TOUGHNESS;
export type SceneAssetDraft = { label: string } & ({ kind: "object"; material: TabletopObjectMaterial } | { kind: "mount" });
export type SceneAsset = SceneAssetDraft & { id: string };
export const NOTE_COLORS = ["yellow", "pink", "blue", "green"] as const;
export type NoteColor = typeof NOTE_COLORS[number];
export type SceneMapPosition = { x: number; y: number };
export type SceneMarker = { positionLocked?: true } & (
  | { id: string; kind: "note"; position: SceneMapPosition; color: NoteColor; text: string }
  | { id: string; kind: "mount"; position: SceneMapPosition; assetId: string });

export type TabletopSceneAssets = {
  library: readonly SceneAsset[];
  markers: readonly SceneMarker[];
};

type Versioned = { expectedVersion: number };
export type TabletopSceneAssetCommand = Versioned & (
  | { type: "create-scene-asset"; draft: SceneAssetDraft }
  | { type: "place-scene-asset"; assetId: string; position: SceneMapPosition }
  | { type: "place-scene-note"; color: NoteColor; position: SceneMapPosition }
  | { type: "edit-scene-note"; markerId: string; text: string }
  | { type: "set-scene-marker-position-lock"; markerId: string; locked: boolean }
  | { type: "move-scene-marker"; markerId: string; position: SceneMapPosition }
  | { type: "remove-scene-marker"; markerId: string }
);

export function isTabletopSceneAssetCommand(command: { type: string }): command is TabletopSceneAssetCommand {
  return ["create-scene-asset", "place-scene-asset", "place-scene-note", "edit-scene-note", "move-scene-marker", "set-scene-marker-position-lock", "remove-scene-marker"]
    .includes(command.type);
}

export function isNoteColor(value: unknown): value is NoteColor {
  return NOTE_COLORS.some((color) => color === value);
}

export function isSceneMarkerPosition(value: unknown): value is SceneMapPosition {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2) return false;
  const { x, y } = value as Partial<SceneMapPosition>;
  return typeof x === "number" && typeof y === "number" &&
    Number.isSafeInteger(x) && Number.isSafeInteger(y) && x % 5 === 0 && y % 5 === 0 &&
    isValidEncounterPosition({ x, y });
}

function isAssetId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(value);
}

export function parseTabletopSceneAssetCommand(input: Record<string, unknown>): TabletopSceneAssetCommand | undefined {
  const { type, expectedVersion } = input;
  if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) return;
  const only = (...keys: string[]) => Object.keys(input).every((key) => key === "type" || key === "expectedVersion" || keys.includes(key));
  switch (type) {
    case "create-scene-asset": {
      if (!only("draft") || !input.draft || typeof input.draft !== "object" || Array.isArray(input.draft)) return;
      const draft = input.draft as Partial<SceneAssetDraft>;
      const label = typeof draft.label === "string" ? draft.label.trim() : "";
      if (!label || label.length > 80) return;
      if (draft.kind === "mount" && Object.keys(draft).length === 2)
        return { type, draft: { kind: "mount", label }, expectedVersion };
      if (draft.kind === "object" && Object.keys(draft).length === 3 &&
          typeof draft.material === "string" && Object.hasOwn(INANIMATE_OBJECT_MATERIAL_TOUGHNESS, draft.material))
        return { type, draft: { kind: "object", label, material: draft.material }, expectedVersion };
      return;
    }
    case "place-scene-asset":
      if (only("assetId", "position") && isAssetId(input.assetId) && isSceneMarkerPosition(input.position))
        return { type, assetId: input.assetId, position: input.position, expectedVersion };
      return;
    case "place-scene-note":
      if (only("color", "position") && isNoteColor(input.color) && isSceneMarkerPosition(input.position))
        return { type, color: input.color, position: input.position, expectedVersion };
      return;
    case "edit-scene-note":
      if (only("markerId", "text") && isAssetId(input.markerId) && typeof input.text === "string" && input.text.length <= 400)
        return { type, markerId: input.markerId, text: input.text.trim(), expectedVersion };
      return;
    case "set-scene-marker-position-lock":
      if (only("markerId", "locked") && isAssetId(input.markerId) && typeof input.locked === "boolean")
        return { type, markerId: input.markerId, locked: input.locked, expectedVersion };
      return;
    case "move-scene-marker":
      if (only("markerId", "position") && isAssetId(input.markerId) && isSceneMarkerPosition(input.position))
        return { type, markerId: input.markerId, position: input.position, expectedVersion };
      return;
    case "remove-scene-marker":
      if (only("markerId") && isAssetId(input.markerId))
        return { type, markerId: input.markerId, expectedVersion };
  }
}

export function isNarrativePieceId(id: string) {
  return id.startsWith("note:") || id.startsWith("asset:mount:");
}

export function sceneObjectParticipantId(assetId: string) {
  return "scene-object:" + assetId;
}
