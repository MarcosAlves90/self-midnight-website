import {
  hasConfirmedShapeableCoverage,
  normalizeConfirmedShapeableOccupancy,
  normalizeConfirmedShapeableVolume,
} from "@/modules/encounter-state/domain/elevated-oriented-area";
import type {
  EncounterPosition,
  EncounterShapeableCell,
} from "@/modules/encounter-state/domain/types";
import {
  hasExactAreaFields,
  parseNullifyCylinderElevation,
  type NullifyCylinderElevation,
} from "./nullify-elevation-evidence";

type ShapeableTarget = NullifyCylinderElevation["targets"][number] & {
  occupiedCells: readonly EncounterShapeableCell[];
  size: "average" | "adjudicated";
  minimumCubicFeet?: number;
};

export type ConfirmedShapeableElevation = Omit<
  NullifyCylinderElevation,
  "targets"
> & {
  targets: readonly ShapeableTarget[];
};

export function parseConfirmedShapeableElevation(
  input: unknown,
): ConfirmedShapeableElevation {
  if (
    !hasExactAreaFields(input, [
      "mode",
      "expectedVersion",
      "actorZ",
      "originZ",
      "targets",
    ]) ||
    !Array.isArray(input.targets) ||
    input.targets.length > 100
  ) {
    throw new Error("Confirme versão, alturas e ocupação de todos os alvos.");
  }
  const details = input.targets.map((row: unknown) => {
    const base = [
      "participantId",
      "z",
      "solidBarrier",
      "occupiedCells",
      "size",
    ];
    if (hasExactAreaFields(row, base) && row.size === "average")
      return {
        size: "average" as const,
        occupiedCells: normalizeConfirmedShapeableOccupancy(row.occupiedCells),
        xyz: {
          participantId: row.participantId,
          z: row.z,
          solidBarrier: row.solidBarrier,
        },
      };
    if (
      hasExactAreaFields(row, [...base, "minimumCubicFeet"]) &&
      row.size === "adjudicated" &&
      typeof row.minimumCubicFeet === "number" &&
      Number.isSafeInteger(row.minimumCubicFeet) &&
      row.minimumCubicFeet >= 1 &&
      row.minimumCubicFeet <= 512
    )
      return {
        size: "adjudicated" as const,
        minimumCubicFeet: row.minimumCubicFeet,
        occupiedCells: normalizeConfirmedShapeableOccupancy(row.occupiedCells),
        xyz: {
          participantId: row.participantId,
          z: row.z,
          solidBarrier: row.solidBarrier,
        },
      };
    throw new Error(
      "Informe tamanho e ocupação para cada alvo da Área Moldável.",
    );
  });
  if (details.reduce((total, row) => total + row.occupiedCells.length, 0) > 512)
    throw new Error(
      "A confirmação comporta até 512 células de ocupação no total.",
    );
  const common = parseNullifyCylinderElevation({
    ...input,
    targets: details.map(({ xyz }) => xyz),
  });
  return {
    ...common,
    targets: common.targets.map((row, index) => {
      const { xyz: _witness, ...witness } = details[index]!;
      return { ...row, ...witness };
    }),
  };
}

export function selectConfirmedShapeableTarget(
  origin: EncounterPosition,
  cells: readonly EncounterShapeableCell[],
  elevation: ConfirmedShapeableElevation,
  position: EncounterPosition,
  targetId: string,
): boolean {
  const witness = elevation.targets.find(
    (target) => target.participantId === targetId,
  );
  if (
    !witness ||
    !witness.occupiedCells.some(
      ({ x, y, z }) => x === position.x && y === position.y && z === witness.z,
    )
  ) {
    throw new Error(
      "A ocupação confirmada deve incluir a posição atual do alvo.",
    );
  }
  return hasConfirmedShapeableCoverage({
    origin: { ...origin, z: elevation.originZ },
    volumeCells: cells,
    occupiedCells: witness.occupiedCells,
    minimumCubicFeet:
      witness.size === "average" ? 4 : witness.minimumCubicFeet!,
  });
}

export { normalizeConfirmedShapeableVolume };
