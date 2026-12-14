import { HEADQUARTERS_SIZES } from "./headquarters-size";
import { quoteHeadquartersConstruction, HQ_CONSTRUCTION_ISSUES } from "./headquarters-construction";
export { getHeadquartersSizeEquipmentCost } from "./headquarters-size";
import { getVehicleSizeBaseline, VEHICLE_SIZES } from "./vehicle-size";
import { getStructuredVehicleFundingIssue, quoteVehicleConstruction, VEHICLE_CONSTRUCTION_ISSUES } from "./vehicle-construction";
export { getVehicleSizeBaseline } from "./vehicle-size";
import { getAlternateEquipmentCharges } from "./alternate-equipment";
import type { AdvantageInstance } from "../../advantages/domain/types";
import type {
  CharacterAsset,
  CharacterAssetValidationViolation,
  EquipmentVehicleSize,
  EquipmentPointBreakdown,
} from "./types";

const EQUIPMENT_ADVANTAGE_ID = "equipamento";
const EQUIPMENT_POINTS_PER_RANK = 5;
const ASSET_KINDS = ["equipment", "device"] as const;
const WEAPON_CATEGORIES = ["melee", "ranged"] as const;
const ARMOR_CATEGORIES = ["archaic", "modern", "shield"] as const;
const VEHICLE_MOVEMENT_MODES = [
  "ground",
  "water",
  "air",
  "space",
  "special",
] as const;
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function addViolation(
  violations: CharacterAssetValidationViolation[],
  code: string,
  path: string,
  severity: CharacterAssetValidationViolation["severity"],
  message: string,
): void {
  violations.push({ code, path, severity, message });
}

/** Minimum complete cost for the supported baseline ground-only loadout (Handbook pp. 221–222). */
export function getMountedAfflictionVehicleCost(
  profile: unknown,
): number | undefined {
  if (!isRecord(profile) || profile.kind !== "vehicle") return undefined;
  const {
    size,
    strength,
    toughness,
    defense,
    speed,
    features,
    mountedAfflictionRank,
  } = profile;
  const sizeIndex = VEHICLE_SIZES.indexOf(size as EquipmentVehicleSize);
  if (Object.hasOwn(profile, "construction") && quoteVehicleConstruction(profile).status !== "priced") return undefined;
  if (
    sizeIndex < 0 ||
    !Number.isSafeInteger(mountedAfflictionRank) ||
    (mountedAfflictionRank as number) < 1 ||
    !Array.isArray(speed) ||
    speed.length !== 1 ||
    (features !== undefined &&
      (!Array.isArray(features) || features.length !== 0))
  )
    return undefined;
  const movement = speed[0];
  if (
    !isRecord(movement) ||
    movement.mode !== "ground" ||
    (movement.effectId !== "speed" && movement.effectId !== "velocidade") ||
    !Number.isSafeInteger(movement.rank) ||
    (movement.rank as number) < 1
  )
    return undefined;
  const baseline = getVehicleSizeBaseline(size as EquipmentVehicleSize);
  if (
    !Number.isSafeInteger(strength) ||
    !Number.isSafeInteger(toughness) ||
    !Number.isSafeInteger(defense) ||
    (strength as number) < baseline.strength ||
    (toughness as number) < baseline.toughness ||
    (defense as number) < baseline.defense ||
    (defense as number) > 0
  )
    return undefined;
  const cost =
    sizeIndex +
    (strength as number) -
    baseline.strength +
    (toughness as number) -
    baseline.toughness +
    (defense as number) -
    baseline.defense +
    (movement.rank as number) +
    (mountedAfflictionRank as number);
  return Number.isSafeInteger(cost) ? cost : undefined;
}

function validateProfileDescriptors(
  descriptors: unknown,
  path: string,
  violations: CharacterAssetValidationViolation[],
): void {
  if (
    !Array.isArray(descriptors) ||
    descriptors.some((descriptor) => !isNonEmptyText(descriptor)) ||
    new Set(
      descriptors.map((descriptor) =>
        typeof descriptor === "string"
          ? descriptor.trim().toLocaleLowerCase()
          : descriptor,
      ),
    ).size !== descriptors.length
  ) {
    addViolation(
      violations,
      "asset.profile-descriptors-invalid",
      path,
      "error",
      "Descritores do perfil devem ser textos não vazios e únicos.",
    );
  }
}

function validateOperationalProfile(
  profile: unknown,
  assetKind: unknown,
  path: string,
  violations: CharacterAssetValidationViolation[],
): void {
  if (assetKind === "device") {
    addViolation(
      violations,
      "asset.device-operational-profile",
      path,
      "error",
      "Dispositivo deve declarar seus efeitos por linkedPowerIds, não por perfil operacional.",
    );
    return;
  }

  if (!isRecord(profile)) {
    addViolation(
      violations,
      "asset.operational-profile-invalid",
      path,
      "error",
      "Perfil operacional deve ser um objeto válido.",
    );
    return;
  }

  if (profile.kind === "tool") {
    if (profile.feature !== "multi-tool" || Object.keys(profile).some((key) => key !== "kind" && key !== "feature")) {
      addViolation(violations, "asset.tool-feature-invalid", path, "error", "Selecione uma ferramenta reconhecida.");
    }
    return;
  }

  if (profile.kind === "weapon") {
    if (
      !WEAPON_CATEGORIES.includes(
        profile.category as (typeof WEAPON_CATEGORIES)[number],
      )
    ) {
      addViolation(
        violations,
        "asset.weapon-category-invalid",
        `${path}.category`,
        "error",
        "Categoria de arma deve ser melee ou ranged.",
      );
    }

    const effect = profile.effect;
    if (!isRecord(effect)) {
      addViolation(
        violations,
        "asset.weapon-effect-invalid",
        `${path}.effect`,
        "error",
        "Efeito de arma deve informar effectId e rank.",
      );
    } else {
      if (!isNonEmptyText(effect.effectId)) {
        addViolation(
          violations,
          "asset.weapon-effect-invalid",
          `${path}.effect.effectId`,
          "error",
          "ID do efeito da arma deve ser um texto não vazio.",
        );
      }
      if (!Number.isInteger(effect.rank) || (effect.rank as number) < 0) {
        addViolation(
          violations,
          "asset.weapon-effect-invalid",
          `${path}.effect.rank`,
          "error",
          "Grau do efeito da arma deve ser um inteiro não negativo.",
        );
      }
      if (effect.descriptors !== undefined) {
        validateProfileDescriptors(
          effect.descriptors,
          `${path}.effect.descriptors`,
          violations,
        );
      }
      if (effect.strengthLimitRank !== undefined &&
          (!Number.isSafeInteger(effect.strengthLimitRank) || (effect.strengthLimitRank as number) < 1)) {
        addViolation(violations, "asset.weapon-effect-invalid", `${path}.effect.strengthLimitRank`, "error",
          "O limite de Força deve ser uma graduação inteira positiva.");
      }
      if (
        effect.strengthBased !== undefined &&
        typeof effect.strengthBased !== "boolean"
      ) {
        addViolation(
          violations,
          "asset.weapon-effect-invalid",
          `${path}.effect.strengthBased`,
          "error",
          "strengthBased do efeito da arma deve ser booleano.",
        );
      }
    }

    if (
      !Number.isInteger(profile.criticalRange) ||
      (profile.criticalRange as number) < 1 ||
      (profile.criticalRange as number) > 20
    ) {
      addViolation(
        violations,
        "asset.weapon-critical-invalid",
        `${path}.criticalRange`,
        "error",
        "Crítico da arma deve ser um inteiro entre 1 e 20.",
      );
    }
    return;
  }

  if (profile.kind === "armor") {
    const category = profile.category;
    if (
      !ARMOR_CATEGORIES.includes(category as (typeof ARMOR_CATEGORIES)[number])
    ) {
      addViolation(
        violations,
        "asset.armor-category-invalid",
        `${path}.category`,
        "error",
        "Categoria de armadura deve ser archaic, modern ou shield.",
      );
    }

    const hasProtection = profile.protectionRank !== undefined;
    const hasActiveDefense = profile.activeDefenseBonus !== undefined;
    if (
      hasProtection &&
      (!Number.isInteger(profile.protectionRank) ||
        (profile.protectionRank as number) < 0)
    ) {
      addViolation(
        violations,
        "asset.armor-protection-invalid",
        `${path}.protectionRank`,
        "error",
        "Protection da armadura deve ser um inteiro não negativo.",
      );
    }
    if (
      hasActiveDefense &&
      (!Number.isInteger(profile.activeDefenseBonus) ||
        (profile.activeDefenseBonus as number) < 0)
    ) {
      addViolation(
        violations,
        "asset.armor-defense-invalid",
        `${path}.activeDefenseBonus`,
        "error",
        "Bônus de defesa da armadura deve ser um inteiro não negativo.",
      );
    }
    if (
      (category === "shield" && !hasActiveDefense) ||
      (category !== "shield" && !hasProtection)
    ) {
      addViolation(
        violations,
        "asset.armor-capability-missing",
        path,
        "error",
        category === "shield"
          ? "Escudo deve informar activeDefenseBonus."
          : "Armadura deve informar protectionRank.",
      );
    }
    if (
      profile.impervious !== undefined &&
      typeof profile.impervious !== "boolean"
    ) {
      addViolation(
        violations,
        "asset.armor-impervious-invalid",
        `${path}.impervious`,
        "error",
        "Impervious da armadura deve ser booleano.",
      );
    } else if (profile.impervious === true && !hasProtection) {
      addViolation(
        violations,
        "asset.armor-impervious-without-protection",
        `${path}.impervious`,
        "error",
        "Impervious exige protectionRank.",
      );
    }
    if (profile.limitedTo !== undefined && !isNonEmptyText(profile.limitedTo)) {
      addViolation(
        violations,
        "asset.armor-limited-to-invalid",
        `${path}.limitedTo`,
        "error",
        "limitedTo da armadura deve ser um texto não vazio.",
      );
    }
    return;
  }

  if (profile.kind === "vehicle") {
    const size = profile.size;
    const isKnownSize = VEHICLE_SIZES.includes(
      size as (typeof VEHICLE_SIZES)[number],
    );
    const baseline = isKnownSize
      ? getVehicleSizeBaseline(size as EquipmentVehicleSize)
      : undefined;
    if (baseline === undefined) {
      addViolation(
        violations,
        "asset.vehicle-size-invalid",
        `${path}.size`,
        "error",
        "Tamanho do veículo deve ser medium, large, huge, gargantuan, colossal ou awesome.",
      );
    }

    if (!Number.isInteger(profile.strength)) {
      addViolation(
        violations,
        "asset.vehicle-strength-invalid",
        `${path}.strength`,
        "error",
        "Strength do veículo deve ser um inteiro.",
      );
    } else if (
      baseline !== undefined &&
      (profile.strength as number) < baseline.strength
    ) {
      addViolation(
        violations,
        "asset.vehicle-strength-below-base",
        `${path}.strength`,
        "error",
        "Strength do veículo não pode ficar abaixo da base do tamanho.",
      );
    }

    if (!Number.isInteger(profile.defense)) {
      addViolation(
        violations,
        "asset.vehicle-defense-invalid",
        `${path}.defense`,
        "error",
        "Defense do veículo deve ser um inteiro.",
      );
    } else if (
      baseline !== undefined &&
      (profile.defense as number) < baseline.defense
    ) {
      addViolation(
        violations,
        "asset.vehicle-defense-below-base",
        `${path}.defense`,
        "error",
        "Defense do veículo não pode ficar abaixo da base do tamanho.",
      );
    }

    if (!Number.isInteger(profile.toughness)) {
      addViolation(
        violations,
        "asset.vehicle-toughness-invalid",
        `${path}.toughness`,
        "error",
        "Toughness do veículo deve ser um inteiro.",
      );
    } else if (
      baseline !== undefined &&
      (profile.toughness as number) < baseline.toughness
    ) {
      addViolation(
        violations,
        "asset.vehicle-toughness-below-base",
        `${path}.toughness`,
        "error",
        "Toughness do veículo não pode ficar abaixo da base do tamanho.",
      );
    }

    if (!Array.isArray(profile.speed) || profile.speed.length === 0) {
      addViolation(
        violations,
        "asset.vehicle-speed-invalid",
        `${path}.speed`,
        "error",
        "Veículo deve declarar ao menos um modo de movimento.",
      );
    } else {
      const modes = new Set<string>();
      profile.speed.forEach((movement, movementIndex) => {
        const movementPath = `${path}.speed[${movementIndex}]`;
        if (!isRecord(movement)) {
          addViolation(
            violations,
            "asset.vehicle-speed-invalid",
            movementPath,
            "error",
            "Modo de movimento deve ser um objeto válido.",
          );
          return;
        }
        if (
          !VEHICLE_MOVEMENT_MODES.includes(
            movement.mode as (typeof VEHICLE_MOVEMENT_MODES)[number],
          ) ||
          modes.has(movement.mode as string)
        ) {
          addViolation(
            violations,
            "asset.vehicle-speed-invalid",
            `${path}.speed`,
            "error",
            "Modos de movimento devem ser conhecidos e não podem se repetir.",
          );
        } else {
          modes.add(movement.mode as string);
        }
        if (!isNonEmptyText(movement.effectId)) {
          addViolation(
            violations,
            "asset.vehicle-speed-invalid",
            `${movementPath}.effectId`,
            "error",
            "Efeito de movimento deve ter um ID não vazio.",
          );
        }
        if (!Number.isInteger(movement.rank) || (movement.rank as number) < 0) {
          addViolation(
            violations,
            "asset.vehicle-speed-invalid",
            `${movementPath}.rank`,
            "error",
            "Grau de movimento deve ser um inteiro não negativo.",
          );
        }
      });
    }

    if (profile.features !== undefined) {
      if (
        !Array.isArray(profile.features) ||
        profile.features.some((feature) => !isNonEmptyText(feature)) ||
        new Set(
          profile.features.map((feature) =>
            typeof feature === "string"
              ? feature.trim().toLocaleLowerCase()
              : feature,
          ),
        ).size !== profile.features.length
      ) {
        addViolation(
          violations,
          "asset.vehicle-features-invalid",
          `${path}.features`,
          "error",
          "Features do veículo devem ser textos não vazios e únicos.",
        );
      }
    }
    if (
      profile.passengerCapacity !== undefined &&
      (typeof profile.passengerCapacity !== "number" ||
        !Number.isSafeInteger(profile.passengerCapacity) ||
        profile.passengerCapacity < 0)
    ) {
      addViolation(
        violations,
        "asset.vehicle-passenger-capacity-invalid",
        `${path}.passengerCapacity`,
        "error",
        "Capacidade de passageiros deve ser um inteiro seguro não negativo.",
      );
    }
    const construction = quoteVehicleConstruction(profile);
    if (construction.status === "unsupported") {
      addViolation(violations, "asset.vehicle-construction-unsupported", `${path}.construction`, "error",
        VEHICLE_CONSTRUCTION_ISSUES[construction.reason]);
    }
    return;
  }

  if (profile.kind === "headquarters") {
    const size = profile.size;
    if (
      !HEADQUARTERS_SIZES.includes(size as (typeof HEADQUARTERS_SIZES)[number])
    ) {
      addViolation(
        violations,
        "asset.headquarters-size-invalid",
        `${path}.size`,
        "error",
        "Tamanho do quartel-general deve ser uma categoria válida de estrutura.",
      );
    }

    if (
      !Number.isInteger(profile.toughness) ||
      (profile.toughness as number) < 6 ||
      ((profile.toughness as number) - 6) % 2 !== 0
    ) {
      addViolation(
        violations,
        "asset.headquarters-toughness-invalid",
        `${path}.toughness`,
        "error",
        "Toughness do quartel-general deve ser 6 ou um inteiro maior em incrementos de 2.",
      );
    }

    if (profile.features !== undefined) {
      if (
        !Array.isArray(profile.features) ||
        profile.features.some((feature) => !isNonEmptyText(feature)) ||
        new Set(
          profile.features.map((feature) =>
            typeof feature === "string"
              ? feature.trim().toLocaleLowerCase()
              : feature,
          ),
        ).size !== profile.features.length
      ) {
        addViolation(
          violations,
          "asset.headquarters-features-invalid",
          `${path}.features`,
          "error",
          "Features do quartel-general devem ser textos não vazios e únicos.",
        );
      }
    }
    const construction = quoteHeadquartersConstruction(profile);
    if (construction.status === "unsupported")
      addViolation(violations, "asset.headquarters-construction-invalid",
        `${path}.construction`, "error", HQ_CONSTRUCTION_ISSUES[construction.reason]);
    return;
  }

  addViolation(
    violations,
    "asset.operational-profile-kind-invalid",
    `${path}.kind`,
    "error",
    "Tipo de perfil operacional deve ser weapon, armor, vehicle ou headquarters.",
  );
}

export function getCharacterAssetOperationalProfileViolations(
  asset: unknown,
  path: string,
): CharacterAssetValidationViolation[] {
  if (!isRecord(asset) || asset.profile === undefined) return [];
  const violations: CharacterAssetValidationViolation[] = [];
  validateOperationalProfile(
    asset.profile,
    asset.kind,
    `${path}.profile`,
    violations,
  );
  if ("pointCost" in asset && isRecord(asset.profile) && asset.profile.kind === "headquarters") {
    const quote = quoteHeadquartersConstruction(asset.profile);
    if (quote.status === "priced" && asset.pointCost !== quote.points)
      addViolation(violations, "asset.headquarters-construction-cost", `${path}.pointCost`, "error",
        "O custo registrado não coincide com o cálculo da base.");
  }
  if ("pointCost" in asset && isRecord(asset.profile) && asset.profile.kind === "vehicle" &&
      quoteVehicleConstruction(asset.profile).status === "priced") {
    const issue = getStructuredVehicleFundingIssue(asset as unknown as CharacterAsset);
    if (issue) addViolation(violations, "asset.vehicle-construction-cost", `${path}.pointCost`, "error", issue);
  }
  if (
    isRecord(asset.profile) &&
    asset.profile.kind === "vehicle" &&
    asset.profile.mountedAfflictionRank !== undefined
  ) {
    const minimum = getMountedAfflictionVehicleCost(asset.profile);
    if (
      minimum === undefined ||
      asset.alternateVehicle !== undefined ||
      ("pointCost" in asset &&
        (!Number.isSafeInteger(asset.pointCost) ||
          (asset.pointCost as number) < minimum))
    ) {
      addViolation(
        violations,
        "asset.mounted-affliction-unsupported",
        `${path}.profile.mountedAfflictionRank`,
        "error",
        "Aflição montada requer veículo terrestre sem extras, não alternativo, e custo suficiente.",
      );
    }
  }
  return violations;
}

function validateAsset(
  asset: unknown,
  index: number,
  availablePowerIds: ReadonlySet<string>,
  seenIds: Set<string>,
  violations: CharacterAssetValidationViolation[],
): void {
  const path = `assets[${index}]`;
  if (!isRecord(asset)) {
    addViolation(
      violations,
      "asset.invalid",
      path,
      "error",
      "Ativo deve ser um objeto válido.",
    );
    return;
  }

  const id = asset.id;
  if (!isNonEmptyText(id)) {
    addViolation(
      violations,
      "asset.id-invalid",
      `${path}.id`,
      "error",
      "ID do ativo deve ser um texto não vazio.",
    );
  } else if (seenIds.has(id)) {
    addViolation(
      violations,
      "asset.duplicate-id",
      `${path}.id`,
      "error",
      "IDs de ativos devem ser únicos.",
    );
  } else {
    seenIds.add(id);
  }

  if (!isNonEmptyText(asset.name)) {
    addViolation(
      violations,
      "asset.name-invalid",
      `${path}.name`,
      "error",
      "Nome do ativo deve ser um texto não vazio.",
    );
  }

  const kind = asset.kind;
  if (!ASSET_KINDS.includes(kind as (typeof ASSET_KINDS)[number])) {
    addViolation(
      violations,
      "asset.kind-invalid",
      `${path}.kind`,
      "error",
      "Tipo do ativo deve ser equipment ou device.",
    );
  }

  if (!Number.isInteger(asset.pointCost) || (asset.pointCost as number) < 0) {
    addViolation(
      violations,
      "asset.point-cost-invalid",
      `${path}.pointCost`,
      "error",
      "Custo do ativo deve ser um inteiro não negativo.",
    );
  }

  if (asset.descriptors !== undefined) {
    if (
      !Array.isArray(asset.descriptors) ||
      asset.descriptors.some((descriptor) => !isNonEmptyText(descriptor)) ||
      new Set(
        asset.descriptors.map((descriptor) => descriptor.toLocaleLowerCase()),
      ).size !== asset.descriptors.length
    ) {
      addViolation(
        violations,
        "asset.descriptors-invalid",
        `${path}.descriptors`,
        "error",
        "Descritores do ativo devem ser textos não vazios e únicos.",
      );
    }
  }

  if (asset.notes !== undefined && typeof asset.notes !== "string") {
    addViolation(
      violations,
      "asset.notes-invalid",
      `${path}.notes`,
      "error",
      "Notas do ativo devem ser texto.",
    );
  }

  if (
    (asset.deviceRemovability !== undefined &&
      (kind !== "device" ||
        (asset.deviceRemovability !== "removable" &&
          asset.deviceRemovability !== "easily-removable"))) ||
    (asset.deviceIndestructible !== undefined &&
      (kind !== "device" || typeof asset.deviceIndestructible !== "boolean"))
  ) {
    addViolation(
      violations,
      "asset.device-lifecycle-metadata",
      path,
      "error",
      "Metadados de removibilidade e indestrutibilidade são exclusivos de Devices e devem ser válidos.",
    );
  }

  const linkedPowerIds = asset.linkedPowerIds;
  if (linkedPowerIds !== undefined) {
    if (
      !Array.isArray(linkedPowerIds) ||
      linkedPowerIds.some((powerId) => !isNonEmptyText(powerId)) ||
      new Set(linkedPowerIds).size !== linkedPowerIds.length
    ) {
      addViolation(
        violations,
        "asset.linked-powers-invalid",
        `${path}.linkedPowerIds`,
        "error",
        "Vínculos de poder devem ser uma lista de IDs únicos e não vazios.",
      );
    }
  }

  if (kind === "equipment" && linkedPowerIds !== undefined) {
    addViolation(
      violations,
      "asset.equipment-power-links",
      `${path}.linkedPowerIds`,
      "error",
      "Equipamento comum não pode declarar vínculos de poder.",
    );
  }

  if (kind === "device") {
    if (!Array.isArray(linkedPowerIds) || linkedPowerIds.length === 0) {
      addViolation(
        violations,
        "asset.device-power-required",
        `${path}.linkedPowerIds`,
        "error",
        "Dispositivo deve vincular ao menos um poder.",
      );
    } else {
      linkedPowerIds.forEach((powerId, powerIndex) => {
        if (!availablePowerIds.has(powerId)) {
          addViolation(
            violations,
            "asset.device-power-missing",
            `${path}.linkedPowerIds[${powerIndex}]`,
            "not-evaluable",
            "Dispositivo referencia um poder que não existe nesta ficha.",
          );
        }
      });
    }
  }

  if (asset.profile !== undefined) {
    violations.push(
      ...getCharacterAssetOperationalProfileViolations(asset, path),
    );
  }
}

export function getCharacterAssetValidationViolations(
  assets: readonly CharacterAsset[] | undefined,
  availablePowerIds: ReadonlySet<string>,
): CharacterAssetValidationViolation[] {
  if (assets === undefined) return [];

  const violations: CharacterAssetValidationViolation[] = [];
  const seenIds = new Set<string>();
  const alternateCharges = getAlternateEquipmentCharges(assets.filter((asset) => isRecord(asset) && typeof asset.id === "string"));
  assets.forEach((asset, index) => {
    validateAsset(asset, index, availablePowerIds, seenIds, violations);
    if (isRecord(asset) && Object.hasOwn(asset, "alternateEquipment") && !alternateCharges.has(asset.id))
      addViolation(violations, "asset.alternate-equipment-unconfirmed", `assets[${index}].alternateEquipment`,
        "not-evaluable", "Grupo de equipamentos incompleto, incompatível ou com custo não confirmado.");
  });
  return violations;
}

/** Only a canonical base row can establish a shared charge. */
export function readCampaignEquipmentCostShare(asset: CharacterAsset) {
  const share = asset.campaignVehicleCostShare;
  return share && share.vehicleAssetId === asset.id && share.groupAssetIds.includes(asset.id) &&
    Number.isInteger(share.canonicalEquipmentCost) && share.canonicalEquipmentCost >= 0 &&
    Number.isInteger(share.contributionPoints) && share.contributionPoints >= 0 ? share : undefined;
}

export function calculateEquipmentPointBreakdown(
  advantages: readonly AdvantageInstance[],
  assets: readonly CharacterAsset[] = [],
): EquipmentPointBreakdown {
  const equipmentAdvantageRanks = advantages.reduce((total, advantage) => {
    if (
      advantage.advantageId !== EQUIPMENT_ADVANTAGE_ID ||
      !Number.isInteger(advantage.ranks) ||
      advantage.ranks < 1
    ) {
      return total;
    }
    return total + advantage.ranks;
  }, 0);
  const allowance = equipmentAdvantageRanks * EQUIPMENT_POINTS_PER_RANK;
  const ordinaryAlternateCharges = getAlternateEquipmentCharges(assets);
  const sharedGroupAssets = new Set<string>();
  const sharedBaseCosts = new Map<string, number>();
  for (const asset of assets) {
    const share = readCampaignEquipmentCostShare(asset);
    if (!share) continue;
    share.groupAssetIds.forEach((assetId) => sharedGroupAssets.add(assetId));
    sharedBaseCosts.set(asset.id, share.contributionPoints);
  }
  const spent = assets.reduce((total, asset) => {
    const alternatePoints = ordinaryAlternateCharges.get(asset.id);
    if (alternatePoints !== undefined) return total + alternatePoints;
    if (asset.campaignVehicleContribution) {
      const contribution = asset.campaignVehicleContribution.contributionPoints;
      if (
        asset.kind !== "equipment" ||
        !Number.isInteger(contribution) ||
        contribution < 0
      ) {
        return total;
      }
      return total + contribution;
    }
    if (sharedGroupAssets.has(asset.id)) {
      return total + (sharedBaseCosts.get(asset.id) ?? 0);
    }
    if (
      asset.kind !== "equipment" ||
      !Number.isInteger(asset.pointCost) ||
      asset.pointCost < 0
    ) {
      return total;
    }
    return total + asset.pointCost;
  }, 0);

  return {
    equipmentAdvantageRanks,
    allowance,
    spent,
    remaining: allowance - spent,
  };
}

export type {
  CharacterAsset,
  CharacterAssetValidationViolation,
  EquipmentPointBreakdown,
} from "./types";
