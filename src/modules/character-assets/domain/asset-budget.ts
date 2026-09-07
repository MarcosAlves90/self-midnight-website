import type { AdvantageInstance } from "../../advantages/domain/types";
import type {
  CharacterAsset,
  CharacterAssetValidationViolation,
  EquipmentPointBreakdown,
} from "./types";

const EQUIPMENT_ADVANTAGE_ID = "equipamento";
const EQUIPMENT_POINTS_PER_RANK = 5;
const ASSET_KINDS = ["equipment", "device"] as const;
const WEAPON_CATEGORIES = ["melee", "ranged"] as const;
const ARMOR_CATEGORIES = ["archaic", "modern", "shield"] as const;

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

  addViolation(
    violations,
    "asset.operational-profile-kind-invalid",
    `${path}.kind`,
    "error",
    "Tipo de perfil operacional deve ser weapon ou armor.",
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
  assets.forEach((asset, index) =>
    validateAsset(asset, index, availablePowerIds, seenIds, violations),
  );
  return violations;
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
  const spent = assets.reduce((total, asset) => {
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
