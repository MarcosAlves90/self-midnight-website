import { normalizeTabletopLayerOrder, reorderTabletopLayer, type TabletopLayerCommand,
  type TabletopLayerObject } from "@/modules/encounter-state/domain/tabletop-layer-order";

type LayerState = {
  version: number;
  order: readonly TabletopLayerObject[];
};

const fixtureInventory: readonly TabletopLayerObject[] = [
  { kind: "image", id: "parchment" },
  { kind: "text", id: "caption" },
  { kind: "stroke", id: "ink" },
  { kind: "marker", id: "note" },
  { kind: "participant", id: "group-b" },
  { kind: "participant", id: "group-a" },
  { kind: "participant", id: "lead" },
];
// Same-origin storage lets the fictional tabs reproduce one committed order and
// reloads. It is not an implementation of authentication or Firestore timing.
export function layerOrderFixture(key: string, listing = false, heavy = false) {
  const inventory: readonly TabletopLayerObject[] = listing ? [...fixtureInventory,
    { kind: "remote-vehicle", id: "lead" }, { kind: "text", id: "distant-label" },
    { kind: "participant", id: "created-object" },
    ...Array.from({ length: heavy ? 16 : 0 }, (_, index) => ({ kind: "marker" as const, id: "cover-" + index }))] : fixtureInventory;
  const storage = "mesa-regression-layers:" + key;
  const initial: LayerState = { version: 1, order: inventory };
  const load = (): LayerState => JSON.parse(localStorage.getItem(storage) ?? "null") ?? initial;
  const save = (state: LayerState) => localStorage.setItem(storage, JSON.stringify(state));
  const orderOf = (state: LayerState) => normalizeTabletopLayerOrder(inventory, state.order);
  const token = (state: LayerState) => JSON.stringify([state.version, orderOf(state)]);
  const snapshot = (canEdit: boolean, state = load()) => ({
    version: state.version, expected: canEdit ? token(state) : undefined, order: orderOf(state),
  });
  function change(input: { target: TabletopLayerObject; command: TabletopLayerCommand; expected: string }, canEdit: boolean) {
    if (!canEdit) return { response: new Response(null, { status: 404 }) };
    const state = load();
    const conflict = () => ({ response: Response.json({ message: "A ordem da mesa mudou. Tente novamente." }, { status: 409 }) });
    if (token(state) !== input.expected) return conflict();
    const updated = reorderTabletopLayer(orderOf(state), input.target, input.command);
    if (updated.status !== "changed") return conflict();
    const next = { ...state, order: updated.order, version: state.version + 1 };
    save(next);
    return { response: Response.json(snapshot(canEdit, next)), version: next.version };
  }
  return { version: () => load().version, snapshot, change };
}
