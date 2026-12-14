import { getHeadquartersSizeEquipmentCost, HEADQUARTERS_SIZES } from "./headquarters-size";
import type {
  EquipmentHeadquartersProfile, EquipmentHeadquartersSize,
  HeadquartersFacility, HeadquartersStandardFacility,
} from "./types";

export const HQ_COMMUNICATIONS_KEY = "communications";
export const HQ_STANDARD_FACILITIES = {
  communications: { label: "Comunicações", source: "Communications" },
  computer: { label: "Computador", source: "Computer" },
  garage: { label: "Garagem", source: "Garage" },
  gym: { label: "Ginásio", source: "Gym" },
  infirmary: { label: "Enfermaria", source: "Infirmary" },
  laboratory: { label: "Laboratório", source: "Laboratory" },
  library: { label: "Biblioteca", source: "Library" },
  "living-space": { label: "Área residencial", source: "Living Space" },
  "power-system": { label: "Sistema de energia", source: "Power System" },
} as const satisfies Record<HeadquartersStandardFacility, { label: string; source: string }>;

type HeadquartersIssue = "version" | "traits" | "facility" | "unsupported-legacy";
type PricedHeadquarters = {
  status: "priced";
  points: number;
  sizePoints: number;
  toughnessPoints: number;
  facilities: readonly {
    id: HeadquartersFacility["id"];
    label: string;
    points: number;
    operation: "communications" | "gm";
    reference?: string;
  }[];
};
export type HeadquartersConstructionQuote =
  | { status: "legacy" }
  | { status: "unsupported"; reason: HeadquartersIssue }
  | PricedHeadquarters;

export const HQ_CONSTRUCTION_ISSUES: Record<HeadquartersIssue, string> = {
  version: "Modo de construção da sede não reconhecido.",
  traits: "Use tamanho válido e Resistência par entre 6 e 40.",
  facility: "Escolha instalações distintas; confira a graduação e o tamanho exterior aplicáveis.",
  "unsupported-legacy": "Há instalações legadas que exigem revisão do GM antes de migrar.",
};

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const invalid = (reason: HeadquartersIssue): HeadquartersConstructionQuote =>
  ({ status: "unsupported", reason });

/** Printed pp. 226–230, bounded to the game facilities that have explicit data.
 * Only Communications connects to an existing workflow. All other entries
 * describe fictional facilities and do not grant an automatic action. */
export function quoteHeadquartersConstruction(input: unknown): HeadquartersConstructionQuote {
  if (!record(input) || input.kind !== "headquarters" || !Object.hasOwn(input, "construction"))
    return { status: "legacy" };
  const construction = input.construction;
  if (!record(construction) || construction.version !== 1 ||
      Object.keys(construction).length !== 2 || !Array.isArray(construction.facilities))
    return invalid("version");
  if (construction.facilities.length > 12) return invalid("facility");
  const size = input.size as EquipmentHeadquartersSize;
  const index = HEADQUARTERS_SIZES.indexOf(size);
  const toughness = input.toughness;
  if (index < 0 || typeof toughness !== "number" || !Number.isSafeInteger(toughness) ||
      toughness < 6 || toughness > 40 || toughness % 2 !== 0)
    return invalid("traits");
  const facilities: PricedHeadquarters["facilities"][number][] = [];
  const seen = new Set<string>();
  for (const facility of construction.facilities) {
    if (!record(facility) || typeof facility.id !== "string" || seen.has(facility.id))
      return invalid("facility");
    const { id } = facility;
    seen.add(id);
    if (Object.hasOwn(HQ_STANDARD_FACILITIES, id) && Object.keys(facility).length === 1) {
      const key = id as HeadquartersStandardFacility;
      facilities.push({ id: key, label: HQ_STANDARD_FACILITIES[key].label,
        points: 1, operation: key === HQ_COMMUNICATIONS_KEY ? "communications" : "gm" });
    } else if (id === "security-system" && Object.keys(facility).length === 2 &&
        typeof facility.ranks === "number" && Number.isSafeInteger(facility.ranks) &&
        facility.ranks >= 1 && facility.ranks <= 5) {
      facilities.push({ id, label: "Sistema de segurança", points: facility.ranks,
        operation: "gm", reference: `CD ${20 + 5 * (facility.ranks - 1)} (apenas regra de jogo)` });
    } else if (id === "dual-size" && Object.keys(facility).length === 2) {
      const exterior = HEADQUARTERS_SIZES.indexOf(facility.exterior as EquipmentHeadquartersSize);
      if (exterior < 0 || exterior >= index) return invalid("facility");
      facilities.push({ id, label: "Tamanho duplo", points: 1, operation: "gm", reference: String(facility.exterior) });
    } else if (id === "workshop" && Object.keys(facility).length === 2 &&
        (facility.discipline === "general" || facility.discipline === "technology" || facility.discipline === "artifice")) {
      facilities.push({ id, label: "Oficina", points: 1, operation: "gm", reference: facility.discipline });
    } else {
      return invalid("facility");
    }
  }
  const sizePoints = getHeadquartersSizeEquipmentCost(size);
  const toughnessPoints = (toughness - 6) / 2;
  return { status: "priced", points: Math.max(0, sizePoints + toughnessPoints +
    facilities.reduce((total, entry) => total + entry.points, 0)), sizePoints, toughnessPoints, facilities };
}

export function previewLegacyHeadquarters(profile: EquipmentHeadquartersProfile): {
  quote: HeadquartersConstructionQuote;
  profile?: EquipmentHeadquartersProfile;
} {
  if (Object.hasOwn(profile, "construction")) return { quote: quoteHeadquartersConstruction(profile) };
  const facilities: HeadquartersFacility[] = [];
  for (const feature of profile.features ?? []) {
    const name = feature.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const standard = Object.entries(HQ_STANDARD_FACILITIES).find(([, entry]) =>
      [entry.source, entry.label].some((alias) =>
        alias.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase() === name));
    if (!standard) return { quote: invalid("unsupported-legacy") };
    facilities.push({ id: standard[0] as HeadquartersStandardFacility });
  }
  const proposed = { ...profile, features: [], construction: { version: 1 as const, facilities } };
  const quote = quoteHeadquartersConstruction(proposed);
  return { quote, ...(quote.status === "priced" ? { profile: proposed } : {}) };
}
