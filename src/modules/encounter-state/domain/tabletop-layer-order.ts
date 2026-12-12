/** Persistent visual identities only. Tokens, remote proxies, markers and art have separate namespaces. */
export type TabletopLayerObject = Readonly<{
  kind: "participant" | "remote-vehicle" | "marker" | "image" | "stroke" | "text";
  id: string;
}>;

export type TabletopLayerCommand = "forward" | "backward" | "to-front" | "to-back";

declare const normalizedOrder: unique symbol;
/** Back to front. The last visible entry paints and hit-tests on top. */
export type TabletopLayerOrder = readonly TabletopLayerObject[] & { readonly [normalizedOrder]: true };

function key({ kind, id }: TabletopLayerObject): string {
  return kind + ":" + id;
}

function asOrder(entries: TabletopLayerObject[]): TabletopLayerOrder {
  return entries as unknown as TabletopLayerOrder;
}

/**
 * Both painting and commands consume a dense, viewer-scoped stack.
 * The caller supplies eligible persistent identities in a deterministic legacy/creation order,
 * independent of viewport filtering, coordinates, restrictions and initiative.
 * Retain valid stored references first, then append untracked identities in first-appearance order.
 * Unknown, deleted, ineligible and duplicate entries are dropped: no holes, counts or ids to disclose.
 * A viewer projection is not authoritative storage and must never replace the full server stack.
 */
export function normalizeTabletopLayerOrder(
  eligibleInFallbackOrder: readonly TabletopLayerObject[],
  storedOrder: readonly TabletopLayerObject[] = [],
): TabletopLayerOrder {
  const pending = new Map<string, TabletopLayerObject>();
  for (const { kind, id } of eligibleInFallbackOrder) {
    if (!id) continue;
    const identity = { kind, id };
    const slot = key(identity);
    if (!pending.has(slot)) pending.set(slot, identity);
  }
  const result: TabletopLayerObject[] = [];
  for (const identity of storedOrder) {
    const slot = key(identity);
    const known = pending.get(slot);
    if (known) {
      result.push(known);
      pending.delete(slot);
    }
  }
  for (const identity of pending.values()) result.push(identity);
  return asOrder(result);
}

function locate(order: TabletopLayerOrder, target: TabletopLayerObject): number {
  return order.findIndex(({ kind, id }) => kind === target.kind && id === target.id);
}

/** Prefer the one-step action when step and extremum would have the same effect. */
function destinations(index: number, length: number): Partial<Record<TabletopLayerCommand, number>> {
  const choices: Partial<Record<TabletopLayerCommand, number>> = {};
  if (index < 0) return choices;
  if (index < length - 1) choices.forward = index + 1;
  if (index < length - 2) choices["to-front"] = length - 1;
  if (index > 0) choices.backward = index - 1;
  if (index > 1) choices["to-back"] = 0;
  return choices;
}

export function getTabletopLayerCommands(order: TabletopLayerOrder, target: TabletopLayerObject): TabletopLayerCommand[] {
  return Object.keys(destinations(locate(order, target), order.length)) as TabletopLayerCommand[];
}

export type TabletopLayerResult =
  | { status: "changed"; order: TabletopLayerOrder }
  | { status: "unknown-target" | "not-available" };

/** Pure scoped edit; GM access, lifecycle and expected revision still belong to the transaction. */
export function reorderTabletopLayer(
  order: TabletopLayerOrder,
  target: TabletopLayerObject,
  command: TabletopLayerCommand,
): TabletopLayerResult {
  const from = locate(order, target);
  if (from < 0) return { status: "unknown-target" };
  const choices = destinations(from, order.length);
  if (!Object.hasOwn(choices, command)) return { status: "not-available" };
  const to = choices[command]!;
  const next = [...order];
  const [entry] = next.splice(from, 1);
  next.splice(to, 0, entry);
  return { status: "changed", order: asOrder(next) };
}
