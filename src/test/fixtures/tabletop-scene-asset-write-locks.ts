import type { EncounterState } from "@/modules/encounter-state";
import type { TabletopSceneAssetCommand } from "@/modules/encounter-state/domain/tabletop-scene-assets";

export const sceneAssetWriteLocks = [
  { patch: { standaloneAdventure: { id: "story", paused: true } }, message: /Ative este mapa/ },
  {
    // Only the existence of a pending reaction is relevant to the write fence.
    patch: { interposeWindow: { id: "pending" } as NonNullable<EncounterState["interposeWindow"]> },
    message: /Interposição pendente/,
  },
] as const;

export function sceneAssetWrites(expectedVersion: number): TabletopSceneAssetCommand[] {
  return [
    { expectedVersion, type: "create-scene-asset", draft: { kind: "object", label: "Caixa", material: "wood" } },
    { expectedVersion, type: "place-scene-note", color: "yellow", position: { x: 5, y: 5 } },
    { expectedVersion, type: "place-scene-asset", assetId: "mount", position: { x: 10, y: 10 } },
    { expectedVersion, type: "edit-scene-note", markerId: "note", text: "Nova entrada" },
    { expectedVersion, type: "move-scene-marker", markerId: "note", position: { x: 15, y: 5 } },
    { expectedVersion, type: "remove-scene-marker", markerId: "note" },
  ];
}

export const sceneAssetWriteFixture: NonNullable<EncounterState["tabletopAssets"]> = {
  library: [{ id: "mount", kind: "mount", label: "Moto" }],
  markers: [{ id: "note", kind: "note", color: "yellow", text: "Entrada", position: { x: 0, y: 0 } }],
};
