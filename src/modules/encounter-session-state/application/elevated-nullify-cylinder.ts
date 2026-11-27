import { isWithinCylinderArea } from "@/modules/encounter-state/domain/area-geometry";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";

export interface NullifyCylinderElevation {
  mode: "elevated-v1";
  expectedVersion: number;
  actorZ: number;
  originZ: number;
  targets: readonly {
    participantId: string;
    z: number;
    solidBarrier: boolean;
  }[];
}

function exact(
  value: unknown,
  keys: readonly string[],
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  );
}

export function parseNullifyCylinderElevation(
  value: unknown,
): NullifyCylinderElevation {
  const invalid = () =>
    new Error(
      "Elevação inválida: confirme versão, alturas em pés e barreiras para cada alvo.",
    );
  if (
    !exact(value, [
      "mode",
      "expectedVersion",
      "actorZ",
      "originZ",
      "targets",
    ]) ||
    value.mode !== "elevated-v1" ||
    typeof value.expectedVersion !== "number" ||
    !Number.isSafeInteger(value.expectedVersion) ||
    value.expectedVersion < 1 ||
    typeof value.actorZ !== "number" ||
    !Number.isSafeInteger(value.actorZ) ||
    typeof value.originZ !== "number" ||
    !Number.isSafeInteger(value.originZ) ||
    !Array.isArray(value.targets) ||
    value.targets.length > 100
  )
    throw invalid();
  const ids = new Set<string>();
  const targets = value.targets.map((row: unknown) => {
    if (
      !exact(row, ["participantId", "z", "solidBarrier"]) ||
      typeof row.participantId !== "string" ||
      row.participantId.trim() === "" ||
      row.participantId !== row.participantId.trim() ||
      ids.has(row.participantId) ||
      typeof row.z !== "number" ||
      !Number.isSafeInteger(row.z) ||
      typeof row.solidBarrier !== "boolean"
    )
      throw invalid();
    ids.add(row.participantId);
    return {
      participantId: row.participantId,
      z: row.z,
      solidBarrier: row.solidBarrier,
    };
  });
  return {
    mode: "elevated-v1",
    expectedVersion: value.expectedVersion,
    actorZ: value.actorZ,
    originZ: value.originZ,
    targets,
  };
}

export function isWithinElevatedCylinder(
  origin: EncounterPosition,
  originZ: number,
  position: EncounterPosition,
  z: number,
  radiusFeet: number,
) {
  const relativeZ = BigInt(z) - BigInt(originZ);
  return (
    relativeZ >= BigInt(0) &&
    relativeZ <= BigInt(radiusFeet) &&
    isWithinCylinderArea(origin, position, radiusFeet)
  );
}

export function isWithinElevatedNullifyRange(
  actor: EncounterPosition,
  actorZ: number,
  origin: EncounterPosition,
  originZ: number,
  rangeFeet: number,
) {
  const x = BigInt(actor.x) - BigInt(origin.x);
  const y = BigInt(actor.y) - BigInt(origin.y);
  const z = BigInt(actorZ) - BigInt(originZ);
  return x * x + y * y + z * z <= BigInt(rangeFeet) * BigInt(rangeFeet);
}

export type ElevatedAreaShape = "burst" | "cloud" | "cylinder";

export function isElevatableAreaShape(value: unknown): value is ElevatedAreaShape {
  return value === "burst" || value === "cloud" || value === "cylinder";
}
export type NullifyAreaElevation = NullifyCylinderElevation & { groundSurface?: boolean };

export function parseNullifyAreaElevation(
  shape: ElevatedAreaShape,
  value: unknown,
): NullifyAreaElevation {
  if (shape === "cylinder") return parseNullifyCylinderElevation(value);
  if (!exact(value, ["mode", "expectedVersion", "actorZ", "originZ", "targets", "groundSurface"]) ||
      typeof value.groundSurface !== "boolean")
    throw new Error("Informe se a Área esférica começa em uma superfície nivelada.");
  const { groundSurface, ...base } = value;
  return { ...parseNullifyCylinderElevation(base), groundSurface };
}

/** Handbook pp. 190–192: sphere on a level surface becomes its upper hemisphere. */
export function isWithinElevatedArea(
  shape: ElevatedAreaShape,
  origin: EncounterPosition,
  originZ: number,
  position: EncounterPosition,
  targetZ: number,
  radiusFeet: number,
  groundSurface = false,
): boolean {
  if (shape === "cylinder")
    return isWithinElevatedCylinder(origin, originZ, position, targetZ, radiusFeet);
  if (groundSurface && targetZ < originZ) return false;
  return isWithinElevatedNullifyRange(origin, originZ, position, targetZ, radiusFeet);
}

export interface ElevatedAreaReceipt {
  actorId: string;
  round: number;
  shape: ElevatedAreaShape;
  origin: EncounterPosition;
  radiusFeet: number;
  elevation: NullifyAreaElevation;
  selectedTargetIds: readonly string[];
}

export function cloneElevatedAreaReceipt(receipt: ElevatedAreaReceipt): ElevatedAreaReceipt {
  if (!receipt.actorId || !Number.isSafeInteger(receipt.round) || receipt.round < 1 ||
      !isElevatableAreaShape(receipt.shape) || !Number.isSafeInteger(receipt.radiusFeet) || receipt.radiusFeet < 1 ||
      !Number.isSafeInteger(receipt.origin?.x) || !Number.isSafeInteger(receipt.origin?.y) ||
      !Array.isArray(receipt.selectedTargetIds)) throw new Error("Registro de Área elevada inválido.");
  const elevation = parseNullifyAreaElevation(receipt.shape, receipt.elevation);
  const targetIds = new Set(elevation.targets.map((row) => row.participantId));
  if (new Set(receipt.selectedTargetIds).size !== receipt.selectedTargetIds.length ||
      receipt.selectedTargetIds.some((id) => !targetIds.has(id)))
    throw new Error("O registro de Área selecionou um alvo sem confirmação.");
  return {
    actorId: receipt.actorId, round: receipt.round, shape: receipt.shape,
    origin: { x: receipt.origin.x, y: receipt.origin.y },
    radiusFeet: receipt.radiusFeet, elevation,
    selectedTargetIds: [...receipt.selectedTargetIds],
  };
}
