import {
  isWithinConfirmedElevatedCone,
  isWithinConfirmedElevatedLine,
} from "@/modules/encounter-state/domain/elevated-oriented-area";
import {
  isValidEncounterDirection,
  isWithinCylinderArea,
} from "@/modules/encounter-state/domain/area-geometry";
import type {
  EncounterPosition,
  EncounterShapeableCell,
} from "@/modules/encounter-state/domain/types";

import {
  hasExactAreaFields,
  parseNullifyCylinderElevation,
  type NullifyCylinderElevation,
} from "./nullify-elevation-evidence";
import {
  normalizeConfirmedShapeableVolume,
  parseConfirmedShapeableElevation,
  type ConfirmedShapeableElevation,
} from "./confirmed-shapeable-nullify";
export {
  parseNullifyCylinderElevation,
  type NullifyCylinderElevation,
} from "./nullify-elevation-evidence";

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

export type ElevatedDirectedShape = "line" | "cone";

export function isElevatedDirectedShape(
  value: unknown,
): value is ElevatedDirectedShape {
  return value === "line" || value === "cone";
}

export function isElevatableAreaShape(
  value: unknown,
): value is ElevatedAreaShape {
  return value === "burst" || value === "cloud" || value === "cylinder";
}
export type NullifyAreaElevation = NullifyCylinderElevation & {
  groundSurface?: boolean;
};

export function parseNullifyAreaElevation(
  shape: ElevatedAreaShape | ElevatedDirectedShape,
  value: unknown,
): NullifyAreaElevation {
  if (shape === "cylinder" || shape === "line")
    return parseNullifyCylinderElevation(value);
  if (
    !hasExactAreaFields(value, [
      "mode",
      "expectedVersion",
      "actorZ",
      "originZ",
      "targets",
      "groundSurface",
    ]) ||
    typeof value.groundSurface !== "boolean"
  )
    throw new Error("Informe se a Área começa em uma superfície nivelada.");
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
    return isWithinElevatedCylinder(
      origin,
      originZ,
      position,
      targetZ,
      radiusFeet,
    );
  if (groundSurface && targetZ < originZ) return false;
  return isWithinElevatedNullifyRange(
    origin,
    originZ,
    position,
    targetZ,
    radiusFeet,
  );
}

export function isWithinElevatedDirectedArea(
  shape: ElevatedDirectedShape,
  origin: EncounterPosition,
  direction: EncounterPosition,
  elevation: Pick<NullifyAreaElevation, "originZ" | "groundSurface">,
  target: EncounterPosition,
  targetZ: number,
  lengthFeet: number,
  widthFeet: number,
): boolean {
  const volume = {
    origin: { ...origin, z: elevation.originZ },
    direction,
    target: { ...target, z: targetZ },
    lengthFeet,
    widthFeet,
  };
  return shape === "line"
    ? isWithinConfirmedElevatedLine(volume)
    : isWithinConfirmedElevatedCone({
        ...volume,
        groundSurface: elevation.groundSurface === true,
      });
}

interface ElevatedReceiptBase {
  actorId: string;
  round: number;
  origin: EncounterPosition;
  selectedTargetIds: readonly string[];
}

export type ElevatedAreaReceipt = ElevatedReceiptBase &
  (
    | {
        shape: ElevatedAreaShape;
        radiusFeet: number;
        elevation: NullifyAreaElevation;
      }
    | {
        shape: ElevatedDirectedShape;
        direction: EncounterPosition;
        lengthFeet: number;
        widthFeet: number;
        elevation: NullifyAreaElevation;
      }
    | {
        shape: "shapeable";
        cells: readonly EncounterShapeableCell[];
        elevation: ConfirmedShapeableElevation;
      }
  );

export function cloneElevatedAreaReceipt(
  receipt: ElevatedAreaReceipt,
): ElevatedAreaReceipt {
  if (
    !receipt.actorId ||
    !Number.isSafeInteger(receipt.round) ||
    receipt.round < 1 ||
    (!isElevatableAreaShape(receipt.shape) &&
      !isElevatedDirectedShape(receipt.shape) &&
      receipt.shape !== "shapeable") ||
    !Number.isSafeInteger(receipt.origin?.x) ||
    !Number.isSafeInteger(receipt.origin?.y) ||
    !Array.isArray(receipt.selectedTargetIds)
  )
    throw new Error("Registro de Área elevada inválido.");
  const elevation =
    receipt.shape === "shapeable"
      ? undefined
      : parseNullifyAreaElevation(receipt.shape, receipt.elevation);
  const shapeableElevation =
    receipt.shape === "shapeable"
      ? parseConfirmedShapeableElevation(receipt.elevation)
      : undefined;
  const targetIds = new Set(
    (elevation ?? shapeableElevation!).targets.map((row) => row.participantId),
  );
  if (
    new Set(receipt.selectedTargetIds).size !==
      receipt.selectedTargetIds.length ||
    receipt.selectedTargetIds.some((id) => !targetIds.has(id))
  )
    throw new Error("O registro de Área selecionou um alvo sem confirmação.");
  const shared = {
    actorId: receipt.actorId,
    round: receipt.round,
    origin: { x: receipt.origin.x, y: receipt.origin.y },
    selectedTargetIds: [...receipt.selectedTargetIds],
  };
  if (receipt.shape === "shapeable") {
    // Re-validate the anchored cells when reading old state or replaying a journal.
    return {
      ...shared,
      shape: "shapeable",
      elevation: shapeableElevation!,
      cells: normalizeConfirmedShapeableVolume(
        { ...shared.origin, z: shapeableElevation!.originZ },
        receipt.cells,
      ),
    };
  }
  if ("direction" in receipt) {
    if (
      !isElevatedDirectedShape(receipt.shape) ||
      !isValidEncounterDirection(receipt.direction) ||
      !Number.isSafeInteger(receipt.lengthFeet) ||
      receipt.lengthFeet < 1 ||
      !Number.isSafeInteger(receipt.widthFeet) ||
      receipt.widthFeet < 1
    ) {
      throw new Error(
        "Dimensões ou direção do registro de Área elevada inválidas.",
      );
    }
    return {
      ...shared,
      elevation: elevation!,
      shape: receipt.shape,
      direction: { ...receipt.direction },
      lengthFeet: receipt.lengthFeet,
      widthFeet: receipt.widthFeet,
    };
  }
  if (
    !isElevatableAreaShape(receipt.shape) ||
    !Number.isSafeInteger(receipt.radiusFeet) ||
    receipt.radiusFeet < 1
  ) {
    throw new Error("Raio do registro de Área elevada inválido.");
  }
  return {
    ...shared,
    elevation: elevation!,
    shape: receipt.shape,
    radiusFeet: receipt.radiusFeet,
  };
}
