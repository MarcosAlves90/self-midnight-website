import { deriveCanonicalAssetPrice } from "./canonical-asset-pricing";
import { SESSION_EQUIPMENT_PRESETS, type SessionEquipmentPreset } from "./session-equipment-presets";
import type { CharacterAsset, CharacterAssetOperationalProfile, EquipmentCatalogSource } from "./types";

export const EQUIPMENT_CATALOG_VERSION = 1;
export const HANDBOOK_EQUIPMENT_REFERENCE = {
  label: "Deluxe Hero’s Handbook · 3ª edição",
  url: "https://greenroninstore.com/products/mutants-masterminds-deluxe-heros-handbook",
} as const;

export const EQUIPMENT_CATALOG_CATEGORIES = {
  general: "Equipamento geral",
  electronics: "Eletrônicos e ferramentas",
  surveillance: "Observação e vigilância",
  survival: "Sobrevivência",
  weapons: "Armas e efeitos de jogo",
  protection: "Proteção e escudos",
  utility: "Equipamento utilitário",
  vehicles: "Veículos",
  headquarters: "Bases",
} as const;

type Category = keyof typeof EQUIPMENT_CATALOG_CATEGORIES;
export type EquipmentCatalogSupport = "automatic" | "partial" | "assisted" | "unsupported";
type CatalogAvailability = "standard" | "gm-required" | "builder" | "reference";
type ReferenceBasis = "legacy" | "original" | "handbook-fact" | "handbook-pointer";
interface EntryDefinition {
  id: string;
  category: Category;
  name: string;
  englishName: string;
  summary: string;
  pages: readonly number[];
  referenceBasis: ReferenceBasis;
  sourceRow?: { section: "rangedGear" | "protectionGear"; ordinal: number };
  /** Reference for the basis above, never interpreted as a real currency price. */
  referencePoints: number | null;
  support: EquipmentCatalogSupport;
  availability: CatalogAvailability;
  feature?: string;
  profile?: CharacterAssetOperationalProfile;
  restriction?: string;
  builder?: "vehicle" | "headquarters" | "alternate-equipment";
}
export interface EquipmentCatalogEntry extends EntryDefinition {
  version: number;
  auditedPoints: number | null;
  costDecision: "matched" | "declared-only" | "reference-only" | "discrepancy";
}

function existingPreset(id: SessionEquipmentPreset, category: Category, englishName: string, page: number, ordinal: number): EntryDefinition {
  const value = SESSION_EQUIPMENT_PRESETS[id];
  return {
    id: "legacy-" + id, category, name: value.label, englishName,
    summary: "Modelo já usado no Midnight. As fichas antigas preservam seu custo e efeito.",
    pages: [page], referenceBasis: "legacy", referencePoints: value.pointCost,
    sourceRow: { section: category === "weapons" ? "rangedGear" : "protectionGear", ordinal },
    support: "automatic", availability: "standard", profile: value.profile,
  };
}

// The first batch preserves application presets, uses independently checked
// game parameters where supported, and supplies original Midnight descriptions.
const DEFINITIONS: readonly EntryDefinition[] = [
  existingPreset("light-pistol", "weapons", "Light pistol (legacy)", 219, 2),
  existingPreset("leather", "protection", "Leather armor (legacy)", 221, 1),
  existingPreset("chain-mail", "protection", "Chain mail (legacy)", 221, 2),
  {
    id: "midnight-field-beacon", category: "general", name: "Sinalizador de equipe", englishName: "Team beacon",
    summary: "Ponto de referência narrativo para a equipe. Não revela peças ou áreas ocultas.",
    pages: [214, 215], referenceBasis: "original", referencePoints: 1, feature: "marcação",
    support: "assisted", availability: "standard",
  },
  {
    id: "midnight-field-multitool", category: "electronics", name: "Chave modular de campo", englishName: "Field modular tool",
    summary: "Uma multiferramenta pronta pode ajudar no reparo quando o mestre a considera adequada.",
    pages: [215, 216], referenceBasis: "original", referencePoints: 1,
    support: "automatic", availability: "standard", profile: { kind: "tool", feature: "multi-tool" },
  },
  {
    id: "midnight-watch-optic", category: "surveillance", name: "Visor de reconhecimento", englishName: "Survey optic",
    summary: "Permite representar uma observação assistida, sem conceder visão extra ou bônus automático.",
    pages: [214, 215], referenceBasis: "original", referencePoints: 1, feature: "observação assistida",
    support: "assisted", availability: "standard",
  },
  {
    id: "midnight-shelter-pack", category: "survival", name: "Mochila de abrigo", englishName: "Shelter pack",
    summary: "Material narrativo para montar um abrigo temporário; o mestre decide o que ele permite na cena.",
    pages: [215, 216], referenceBasis: "original", referencePoints: 1, feature: "abrigo narrativo",
    support: "assisted", availability: "standard",
  },
  {
    id: "midnight-practice-emitter", category: "weapons", name: "Emissor de treino", englishName: "Training emitter",
    summary: "Exemplo fictício de Dano à distância com graduação e margem de crítico verificadas pelo Midnight.",
    pages: [216, 219], referenceBasis: "original", referencePoints: 4,
    support: "automatic", availability: "standard",
    profile: { kind: "weapon", category: "ranged", effect: { effectId: "dano", rank: 2 }, criticalRange: 20 },
  },
  {
    id: "midnight-training-shield", category: "protection", name: "Escudo de academia", englishName: "Academy shield",
    summary: "Exemplo de bônus de defesa ativa sujeito ao Nível de Poder, disponibilidade e não acúmulo.",
    pages: [221], referenceBasis: "handbook-fact", referencePoints: 2, sourceRow: { section: "protectionGear", ordinal: 7 },
    support: "automatic", availability: "standard",
    profile: { kind: "armor", category: "shield", activeDefenseBonus: 1 },
  },
  {
    id: "midnight-plate-protection", category: "protection", name: "Armadura de placas", englishName: "Plate armor",
    summary: "Proteção sem condição extra quando equipada; o mestre decide se o item cabe no cenário.",
    pages: [221], referenceBasis: "handbook-fact", referencePoints: 5, sourceRow: { section: "protectionGear", ordinal: 3 },
    support: "automatic", availability: "standard",
    profile: { kind: "armor", category: "archaic", protectionRank: 5 },
  },
  {
    id: "midnight-full-plate-protection", category: "protection", name: "Armadura de placas completa", englishName: "Full plate armor",
    summary: "Uma Proteção de graduação 6, sujeita a disponibilidade e ao limite de NP da ficha.",
    pages: [221], referenceBasis: "handbook-fact", referencePoints: 6, sourceRow: { section: "protectionGear", ordinal: 4 },
    support: "automatic", availability: "standard",
    profile: { kind: "armor", category: "archaic", protectionRank: 6 },
  },
  {
    id: "midnight-medium-deflector", category: "protection", name: "Escudo médio", englishName: "Medium shield",
    summary: "Bônus de defesa ativa +2. Não aumenta a resistência de Esquiva nem soma com bônus sobrepostos.",
    pages: [221], referenceBasis: "handbook-fact", referencePoints: 4, sourceRow: { section: "protectionGear", ordinal: 8 },
    support: "automatic", availability: "standard",
    profile: { kind: "armor", category: "shield", activeDefenseBonus: 2 },
  },
  {
    id: "midnight-large-deflector", category: "protection", name: "Escudo grande", englishName: "Large shield",
    summary: "Bônus de defesa ativa +3 quando compatível com o NP; a disponibilidade é decidida na mesa.",
    pages: [221], referenceBasis: "handbook-fact", referencePoints: 6, sourceRow: { section: "protectionGear", ordinal: 9 },
    support: "automatic", availability: "standard",
    profile: { kind: "armor", category: "shield", activeDefenseBonus: 3 },
  },
  {
    id: "midnight-conditional-protection", category: "protection", name: "Colete de proteção condicional", englishName: "Limited protective vest",
    summary: "Exemplo com uma condição que o Midnight não automatiza. Custo de referência preservado sem somar bônus.",
    pages: [221], referenceBasis: "handbook-fact", referencePoints: 3, sourceRow: { section: "protectionGear", ordinal: 6 },
    support: "assisted", availability: "gm-required",
    restriction: "A condição de Proteção e a disponibilidade precisam de adjudicação na mesa.",
  },
  {
    id: "midnight-scene-area-reference", category: "weapons", name: "Efeito de área restrito", englishName: "Restricted area effect",
    summary: "Referência de jogo; não cria item, não abre um ataque e não confere permissão.",
    pages: [218, 220], referenceBasis: "handbook-pointer", referencePoints: null,
    support: "unsupported", availability: "gm-required", restriction: "O mestre decide se a campanha permite este tipo de efeito.",
  },
  {
    id: "midnight-utility-builder", category: "utility", name: "Conjunto utilitário", englishName: "Utility set",
    summary: "Organize itens já declarados no fluxo de Equipamento Alternativo; o exemplo não é comprado.",
    pages: [213, 216], referenceBasis: "handbook-pointer", referencePoints: 25,
    support: "partial", availability: "builder", builder: "alternate-equipment",
  },
  {
    id: "midnight-vehicle-builder", category: "vehicles", name: "Construir veículo de cena", englishName: "Create a scene vehicle",
    summary: "Abre o editor de veículo para escolher as características sem importar uma ficha pronta.",
    pages: [222, 223, 224, 225], referenceBasis: "handbook-pointer", referencePoints: null,
    support: "partial", availability: "builder", builder: "vehicle",
  },
  {
    id: "midnight-headquarters-builder", category: "headquarters", name: "Construir base de equipe", englishName: "Create a team headquarters",
    summary: "Abre o editor de bases; características e custos são decididos no próprio editor.",
    pages: [226, 230, 231], referenceBasis: "handbook-pointer", referencePoints: null,
    support: "partial", availability: "builder", builder: "headquarters",
  },
];

function audit(definition: EntryDefinition): EquipmentCatalogEntry {
  const { id, name, profile, referencePoints } = definition;
  const result = profile ? deriveCanonicalAssetPrice(
    { id, name, kind: "equipment", pointCost: referencePoints ?? 0, profile }, { assets: [], powers: [] },
  ) : undefined;
  const auditedPoints = result?.status === "derived" && result.unit === "EP" ? result.points : null;
  return {
    ...definition,
    version: EQUIPMENT_CATALOG_VERSION,
    auditedPoints,
    costDecision: auditedPoints === null
      ? definition.availability === "standard" ? "declared-only" : "reference-only"
      : auditedPoints === referencePoints ? "matched" : "discrepancy",
  };
}

const catalog = DEFINITIONS.map(audit);
const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();

export function findEquipmentCatalogEntries(filters: { query?: string; category?: Category; support?: EquipmentCatalogSupport } = {}): EquipmentCatalogEntry[] {
  const words = normalize(filters.query ?? "").split(/\s+/).filter(Boolean);
  return catalog.filter((row) => {
    if (filters.category && row.category !== filters.category) return false;
    if (filters.support && row.support !== filters.support) return false;
    const text = normalize([row.name, row.englishName, EQUIPMENT_CATALOG_CATEGORIES[row.category], row.feature, row.summary].filter(Boolean).join(" "));
    return words.every((word) => text.includes(word));
  }).map((row) => structuredClone(row));
}

export function readEquipmentCatalogEntry(id: string): EquipmentCatalogEntry | undefined {
  const match = catalog.find((row) => row.id === id);
  return match && structuredClone(match);
}

/** Acquisition through this catalog only. References and restricted examples
 * never expand the existing character or Gamemaster authority boundaries. */
export function createAssetFromCatalog(id: string, assetId: string): CharacterAsset | undefined {
  const row = readEquipmentCatalogEntry(id);
  if (!row || row.availability !== "standard" || row.costDecision === "discrepancy" || row.referencePoints === null ||
      (row.support === "automatic" && row.costDecision !== "matched")) return;
  return {
    id: assetId, name: row.name, kind: "equipment", pointCost: row.auditedPoints ?? row.referencePoints,
    ...(row.profile ? { profile: row.profile } : {}),
    catalogSource: { id: row.id, version: row.version },
  };
}

export function parseEquipmentCatalogSource(value: unknown): EquipmentCatalogSource | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== 2 || !Object.hasOwn(row, "id") || !Object.hasOwn(row, "version") ||
      typeof row.id !== "string" || !/^(legacy|midnight)-[a-z0-9-]{1,75}$/.test(row.id) ||
      typeof row.version !== "number" || !Number.isSafeInteger(row.version) || row.version < 1) return;
  return { id: row.id, version: row.version };
}

/** Existing provenance survives edits and retired catalogue versions. A new
 * source can only name a currently offered, non-restricted template. */
export function equipmentCatalogSourceAllowed(value: EquipmentCatalogSource, existing?: EquipmentCatalogSource): boolean {
  return existing?.id === value.id && existing.version === value.version ||
    (value.version === EQUIPMENT_CATALOG_VERSION && !!createAssetFromCatalog(value.id, "catalog-validation"));
}
