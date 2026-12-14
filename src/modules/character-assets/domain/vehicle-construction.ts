import { getHandbookEffect } from "../../powers/domain/handbook-effect-catalog";
import { getVehicleSizeBaseline, VEHICLE_SIZES } from "./vehicle-size";
import type {
  CharacterAsset, EquipmentVehicleMovementProfile, EquipmentVehicleProfile,
  EquipmentVehicleSize, VehicleConstructionFeatureId,
} from "./types";

export const VEHICLE_CONSTRUCTION_VERSION = 1;

/** Bounded map subset. For structured vehicles rank stores the purchased
 * movement effect rank, while all distances use the effective speed rank. */
export const VEHICLE_MOVEMENT_EFFECTS = {
  ground: { effectId: "velocidade", label: "Velocidade terrestre", minimum: 1, speedOffset: 0 },
  water: { effectId: "natacao", label: "Natação", minimum: 2, speedOffset: -2 },
  air: { effectId: "voo", label: "Voo", minimum: 1, speedOffset: 0 },
} as const;

export const VEHICLE_CONSTRUCTION_FEATURES: Record<VehicleConstructionFeatureId, {
  label: string; resolution: "automatic" | "assisted"; maxRank: number;
}> = {
  "remote-control": { label: "Controle remoto", resolution: "automatic", maxRank: 1 },
  alarm: { label: "Alarme", resolution: "assisted", maxRank: 5 },
  "hidden-compartments": { label: "Compartimentos ocultos", resolution: "assisted", maxRank: 5 },
  navigation: { label: "Sistema de navegação", resolution: "assisted", maxRank: 1 },
};

type Mode = keyof typeof VEHICLE_MOVEMENT_EFFECTS;
type Issue = "version" | "size" | "trait" | "defense" | "movement" | "feature" | "mounted-power";
export type VehicleConstructionQuote =
  | { status: "legacy" }
  | { status: "unsupported"; reason: Issue }
  | {
      status: "priced"; points: number;
      size: number; strength: number; toughness: number; defense: number;
      movements: readonly { mode: Mode; effectId: string; rank: number; effectiveRank: number; fullPoints: number; chargedPoints: number }[];
      features: readonly { id: VehicleConstructionFeatureId; points: number; resolution: "automatic" | "assisted" }[];
      specialEffectPoints: number;
    };

export const VEHICLE_CONSTRUCTION_ISSUES: Record<Issue, string> = {
  version: "O modo de construção estruturada não é reconhecido.",
  size: "Selecione um tamanho de veículo válido.",
  trait: "Força e Resistência devem ser inteiros a partir da base do tamanho.",
  defense: "Defesa deve ficar entre a penalidade base do tamanho e zero.",
  movement: "Selecione modos distintos suportados, com a graduação válida para cada efeito.",
  feature: "Selecione opcionais distintos e válidos; descrições livres não concedem efeitos.",
  "mounted-power": "O efeito montado suportado só pode ser custeado no veículo terrestre sem opcionais.",
};

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const invalid = (reason: Issue): VehicleConstructionQuote => ({ status: "unsupported", reason });
const effectCost = (id: string) => {
  const price = getHandbookEffect(id)?.price;
  return price?.kind === "fixed-rate" ? price.pointsPerRank : undefined;
};

/** Handbook pp. 221–223: most expensive speed effect in full + 1 EP per
 * alternate, or independently funded movement effects at full prices.
 * Defense buys off size penalties (no positive purchased modifier).
 * Descriptive legacy extras coexist, but never contribute priced powers. */
export function quoteVehicleConstruction(profile: unknown): VehicleConstructionQuote {
  if (!object(profile) || profile.kind !== "vehicle" || !Object.hasOwn(profile, "construction")) return { status: "legacy" };
  const construction = profile.construction;
  if (!object(construction) || construction.version !== VEHICLE_CONSTRUCTION_VERSION ||
      (construction.movementBilling !== "alternate" && construction.movementBilling !== "independent") ||
      Object.keys(construction).some((key) => !["version", "movementBilling", "features"].includes(key))) return invalid("version");
  const size = VEHICLE_SIZES.indexOf(profile.size as EquipmentVehicleSize);
  if (size < 0) return invalid("size");
  const base = getVehicleSizeBaseline(VEHICLE_SIZES[size]);
  if (!between(profile.strength, base.strength, 40) || !between(profile.toughness, base.toughness, 40))
    return invalid("trait");
  if (!between(profile.defense, base.defense, 0)) return invalid("defense");

  if (!Array.isArray(profile.speed) || profile.speed.length < 1 || profile.speed.length > 3) return invalid("movement");
  const seenModes = new Set<string>();
  const movements = [];
  for (const row of profile.speed) {
    if (!object(row) || typeof row.mode !== "string" || !Object.hasOwn(VEHICLE_MOVEMENT_EFFECTS, row.mode) ||
        seenModes.has(row.mode) || Object.keys(row).some((key) => !["mode", "effectId", "rank"].includes(key)))
      return invalid("movement");
    const mode = row.mode as Mode;
    const spec = VEHICLE_MOVEMENT_EFFECTS[mode];
    const unit = effectCost(spec.effectId);
    if (row.effectId !== spec.effectId || !between(row.rank, spec.minimum, 20) || unit === undefined)
      return invalid("movement");
    seenModes.add(mode);
    movements.push({ mode, effectId: spec.effectId, rank: row.rank, effectiveRank: row.rank + spec.speedOffset,
      fullPoints: row.rank * unit, chargedPoints: row.rank * unit });
  }
  if (construction.movementBilling === "alternate") {
    const max = Math.max(...movements.map((row) => row.fullPoints));
    // On ties, a stable mode order makes quotes identical after reordering.
    const primary = movements.filter(({ fullPoints }) => fullPoints === max)
      .sort((a, b) => a.mode.localeCompare(b.mode))[0].mode;
    for (const row of movements) if (row.mode !== primary) row.chargedPoints = 1;
  }

  if (!Array.isArray(construction.features) || construction.features.length > 4) return invalid("feature");
  const seenFeatures = new Set<string>();
  const features = [];
  for (const row of construction.features) {
    if (!object(row) || typeof row.id !== "string" || !Object.hasOwn(VEHICLE_CONSTRUCTION_FEATURES, row.id) ||
        seenFeatures.has(row.id) || Object.keys(row).some((key) => key !== "id" && key !== "rank"))
      return invalid("feature");
    const id = row.id as VehicleConstructionFeatureId;
    const spec = VEHICLE_CONSTRUCTION_FEATURES[id];
    if (!between(row.rank, 1, spec.maxRank)) return invalid("feature");
    seenFeatures.add(id);
    features.push({ id, points: row.rank, resolution: spec.resolution });
  }

  let specialEffectPoints = 0;
  if (profile.mountedAfflictionRank !== undefined) {
    const unit = effectCost("aflicao");
    if (!between(profile.mountedAfflictionRank, 1, 20) || unit === undefined ||
        movements.length !== 1 || movements[0].mode !== "ground" || features.length ||
        (Array.isArray(profile.features) && profile.features.length)) return invalid("mounted-power");
    specialEffectPoints = profile.mountedAfflictionRank * unit;
  }
  const strength = profile.strength - base.strength;
  const defense = profile.defense - base.defense;
  const toughness = profile.toughness - base.toughness;
  return {
    status: "priced", size, strength, defense, toughness, movements, features, specialEffectPoints,
    points: size + strength + defense + toughness + specialEffectPoints +
      movements.reduce((sum, row) => sum + row.chargedPoints, 0) + features.reduce((sum, row) => sum + row.points, 0),
  };
}

/** Current map authority is frozen into the admitted vehicle profile. Legacy
 * unversioned movement ranks already store effective speed and stay intact. */
export function getEffectiveVehicleMovements(profile: EquipmentVehicleProfile | undefined): readonly EquipmentVehicleMovementProfile[] {
  if (!profile) return [];
  const quote = quoteVehicleConstruction(profile);
  if (quote.status === "legacy") return profile.speed;
  if (quote.status !== "priced") return [];
  return quote.movements.map(({ mode, effectId, effectiveRank }) => ({ mode, effectId, rank: effectiveRank }));
}

export function getStructuredVehicleFundingIssue(asset: CharacterAsset): string | undefined {
  if (asset.kind !== "equipment" || asset.profile?.kind !== "vehicle") return;
  const quote = quoteVehicleConstruction(asset.profile);
  if (quote.status === "legacy") return;
  if (quote.status !== "priced") return VEHICLE_CONSTRUCTION_ISSUES[quote.reason];
  if (asset.alternateVehicle
    ? asset.pointCost !== 1 || asset.alternateVehicle.fullPointCost !== quote.points
    : asset.pointCost !== quote.points)
    return "O custo registrado não coincide com o cálculo do veículo.";
}

/** Dry-run, never writes. Only reliably recognized legacy effect names map;
 * the old water value was effective speed and is converted to purchased rank. */
export function previewLegacyVehicleConstruction(asset: CharacterAsset): {
  quote: VehicleConstructionQuote; profile?: EquipmentVehicleProfile; beforePoints: number;
} {
  const profile = asset.profile;
  const beforePoints = asset.alternateVehicle?.fullPointCost ?? asset.pointCost;
  if (profile?.kind !== "vehicle" || profile.construction) return { quote: quoteVehicleConstruction(profile), beforePoints };
  const supported: Record<Mode, readonly string[]> = { ground: ["velocidade", "speed"], water: ["natacao", "swimming"], air: ["voo", "flight"] };
  const speed = [];
  for (const movement of profile.speed) {
    if (!Object.hasOwn(supported, movement.mode)) return { quote: invalid("movement"), beforePoints };
    const mode = movement.mode as Mode;
    if (!supported[mode].includes(movement.effectId.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu, "")))
      return { quote: invalid("movement"), beforePoints };
    const rule = VEHICLE_MOVEMENT_EFFECTS[mode];
    speed.push({ mode, effectId: rule.effectId, rank: movement.rank - rule.speedOffset });
  }
  const features: NonNullable<EquipmentVehicleProfile["construction"]>["features"][number][] = [];
  const descriptive: string[] = [];
  for (const feature of profile.features ?? []) {
    if (feature.trim().toLowerCase() === "remote control") features.push({ id: "remote-control", rank: 1 });
    else descriptive.push(feature);
  }
  const proposed: EquipmentVehicleProfile = {
    ...structuredClone(profile), speed, features: descriptive,
    construction: { version: 1, movementBilling: "alternate", features },
  };
  const quote = quoteVehicleConstruction(proposed);
  return { quote, ...(quote.status === "priced" ? { profile: proposed } : {}), beforePoints };
}
