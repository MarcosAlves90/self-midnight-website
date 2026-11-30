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

export function hasExactAreaFields(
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
    !hasExactAreaFields(value, [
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
      !hasExactAreaFields(row, ["participantId", "z", "solidBarrier"]) ||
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
