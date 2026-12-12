import type { EncounterState } from "./types";
import { listEncounterMapParticipantIds } from "./created-object-participants";
import type { TabletopLayerObject } from "./tabletop-layer-order";

type ArtIdentity = Readonly<{ id: string }>;

/** Build from the actor's authorized scene only, not from the library, viewport or source character sheets. */
export function tabletopLayerInventory(
  state: Pick<EncounterState, "participants" | "initiativeOrder" | "sustainedObjectEffects" | "tabletopAssets">,
  images: readonly ArtIdentity[],
  strokes: readonly ArtIdentity[],
  texts: readonly ArtIdentity[] = [],
): TabletopLayerObject[] {
  // Use the same membership as the renderer, but never use combat initiative as a layer order.
  const participants = [...new Set(listEncounterMapParticipantIds(state))]
    .sort().flatMap((id) => Object.hasOwn(state.participants, id) ? [state.participants[id]] : []);
  return [
    ...images.map(({ id }) => ({ kind: "image", id } as const)),
    ...strokes.map(({ id }) => ({ kind: "stroke", id } as const)),
    ...(state.tabletopAssets?.markers ?? []).map(({ id }) => ({ kind: "marker", id } as const)),
    ...participants.flatMap(({ id, position }) => position ? [{ kind: "participant", id } as const] : []),
    ...participants.flatMap(({ id, vehicleControlMode, vehiclePosition }) =>
      vehicleControlMode === "remote" && vehiclePosition ? [{ kind: "remote-vehicle", id } as const] : []),
    ...texts.map(({ id }) => ({ kind: "text", id } as const)),
  ];
}
