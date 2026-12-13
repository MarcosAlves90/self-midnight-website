import type { TabletopLayerObject } from "@/modules/encounter-state/domain/tabletop-layer-order";

export type LayerLocation = { column: number; row: number };
export type LayerDescription = TabletopLayerObject & {
  /** Only the already projected/map-facing label, never source-sheet labels. */
  label?: string;
  typeLabel?: string;
  location: LayerLocation;
};
export type LayerRow = TabletopLayerObject & { label: string; typeLabel: string; location: LayerLocation };

const kinds = {
  participant: "Token",
  "remote-vehicle": "Veículo remoto",
  marker: "Peça de cena",
  image: "Imagem",
  stroke: "Desenho",
  text: "Texto",
} satisfies Record<TabletopLayerObject["kind"], string>;

export const layerRowKey = ({ kind, id }: TabletopLayerObject) => kind + ":" + id;
const normalize = (name: string) => name.toLocaleLowerCase("pt-BR");

function visibleName(label: string | undefined, limit: number) {
  const text = label?.replace(/\s+/gu, " ").trim() ?? "";
  const units = Array.from(text);
  return units.length <= limit ? text : units.slice(0, limit - 1).join("") + "…";
}

/** Name from the fallback inventory's stable order, independent of paint rank. */
export function describeLayerRows(inventory: readonly LayerDescription[]): LayerRow[] {
  const seen = new Set<string>();
  const unnamed = new Map<string, number>();
  const names = new Map<string, number>();
  const nameKey = (entry: Pick<LayerRow, "kind" | "typeLabel" | "label">) =>
    entry.kind + ":" + entry.typeLabel + ":" + normalize(entry.label);
  const candidates: LayerRow[] = [];
  for (const entry of inventory) {
    const key = layerRowKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    const typeLabel = entry.typeLabel ?? kinds[entry.kind];
    let label = visibleName(entry.label, entry.kind === "text" || entry.kind === "marker" ? 48 : 80);
    if (!label) {
      const index = (unnamed.get(typeLabel) ?? 0) + 1;
      unnamed.set(typeLabel, index);
      label = typeLabel + " " + index;
    }
    const row = { ...entry, typeLabel, label };
    const name = nameKey(row);
    names.set(name, (names.get(name) ?? 0) + 1);
    candidates.push(row);
  }
  const numbered = new Map<string, number>();
  const used = new Set(names.keys());
  return candidates.map((row) => {
    const original = nameKey(row);
    if ((names.get(original) ?? 0) <= 1) return row;
    let suffix = numbered.get(original) ?? 0;
    let label: string;
    do { label = row.label + " (" + ++suffix + ")"; }
    while (used.has(nameKey({ ...row, label })));
    numbered.set(original, suffix);
    used.add(nameKey({ ...row, label }));
    return { ...row, label };
  });
}

/** The canonical-plus-pending projection is already back-to-front. */
export function orderLayerRows(order: readonly TabletopLayerObject[], descriptions: readonly LayerRow[]): LayerRow[] {
  const byKey = new Map(descriptions.map((entry) => [layerRowKey(entry), entry]));
  const result: LayerRow[] = [];
  for (let i = order.length - 1; i >= 0; i--) {
    const key = layerRowKey(order[i]);
    const row = byKey.get(key);
    if (!row) continue;
    result.push(row);
    byKey.delete(key);
  }
  return result;
}
