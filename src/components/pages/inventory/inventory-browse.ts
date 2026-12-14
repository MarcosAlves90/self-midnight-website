import type { CharacterAsset } from "@/modules/character-assets";

export const ITEM_FILTERS = [
  ["all", "Todos os itens"],
  ["equipment", "Equipamentos gerais"],
  ["device", "Dispositivos"],
  ["vehicle", "Veículos"],
  ["headquarters", "Sedes"],
] as const;
export type InventoryItemFilter = typeof ITEM_FILTERS[number][0];
export type InventorySection = "overview" | "items" | "entities" | "workshop" | "scene";

export function readItemFilter(value: string): InventoryItemFilter {
  return ITEM_FILTERS.find(([key]) => key === value)?.[0] ?? "all";
}

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();

export function browseInventoryItems(
  assets: readonly CharacterAsset[],
  powerNames: ReadonlyMap<string, string>,
  query: string,
  category: InventoryItemFilter,
) {
  const words = normalize(query).split(/\s+/u).filter(Boolean);
  return assets.filter((asset) => {
    const vehicle = asset.kind === "equipment" && asset.profile?.kind === "vehicle";
    const headquarters = asset.kind === "equipment" && asset.profile?.kind === "headquarters";
    const kind = asset.kind === "device" ? "device" : vehicle ? "vehicle" : headquarters ? "headquarters" : "equipment";
    if (category !== "all" && category !== kind) return false;
    if (!words.length) return true;
    const haystack = normalize([
      asset.name, asset.notes, ...(asset.descriptors ?? []),
      ...(asset.linkedPowerIds ?? []).map((id) => powerNames.get(id)),
      asset.kind === "device" ? "Dispositivos ligados a poderes" : "Equipamentos",
      vehicle ? "Veículo Veículos" : headquarters ? "Sede Sedes Quartel-general" : undefined,
    ].filter(Boolean).join(" "));
    return words.every((word) => haystack.includes(word));
  });
}
