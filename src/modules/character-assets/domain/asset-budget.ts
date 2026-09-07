import type { AdvantageInstance } from "../../advantages/domain/types";
import type {
  CharacterAsset,
  CharacterAssetValidationViolation,
  EquipmentPointBreakdown,
} from "./types";

const EQUIPMENT_ADVANTAGE_ID = "equipamento";
const EQUIPMENT_POINTS_PER_RANK = 5;
const ASSET_KINDS = ["equipment", "device"] as const;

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
