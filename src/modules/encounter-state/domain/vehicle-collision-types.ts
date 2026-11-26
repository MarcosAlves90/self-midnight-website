import type { EquipmentVehicleMovementMode } from "@/modules/character-assets";

export interface EncounterVehicleCollisionCommand {
  type: "resolve-vehicle-collision";
  idempotencyKey: string;
  vehicleId: string;
  targetId: string;
  movementMode: EquipmentVehicleMovementMode;
  damageRank: number;
}

export interface EncounterVehicleCollisionReceipt {
  command: EncounterVehicleCollisionCommand;
  encounterVersion: number;
  recordedAt: string;
  recordedBy: string;
  movementRank: number;
  position: { x: number; y: number };
  vehicleLabel: string;
  targetLabel: string;
  results: readonly {
    participantId: string;
    toughness: number;
    total: number;
    dc: number;
    failed: boolean;
    consequence: string;
  }[];
}

export const COLLISION_MOVEMENT_MODES = [
  "ground",
  "water",
  "air",
  "space",
  "special",
] as const;

export function parseVehicleCollisionCommand(
  value: unknown,
): EncounterVehicleCollisionCommand {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Comando de colisão inválido.");
  }
  const fields = [
    "type",
    "idempotencyKey",
    "vehicleId",
    "targetId",
    "movementMode",
    "damageRank",
  ];
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).length !== fields.length ||
    fields.some((key) => !Object.hasOwn(input, key))
  ) {
    throw new Error("Campos da colisão inválidos.");
  }
  const {
    type,
    idempotencyKey,
    vehicleId,
    targetId,
    movementMode,
    damageRank,
  } = input;
  if (
    type !== "resolve-vehicle-collision" ||
    typeof idempotencyKey !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(idempotencyKey) ||
    typeof vehicleId !== "string" ||
    !vehicleId.trim() ||
    vehicleId.length > 256 ||
    typeof targetId !== "string" ||
    !targetId.trim() ||
    targetId.length > 256 ||
    typeof movementMode !== "string" ||
    !COLLISION_MOVEMENT_MODES.some((mode) => mode === movementMode) ||
    typeof damageRank !== "number" ||
    !Number.isSafeInteger(damageRank) ||
    damageRank < 0 ||
    damageRank > Number.MAX_SAFE_INTEGER - 15
  ) {
    throw new Error("Identificador, modo ou graduação da colisão inválidos.");
  }
  return {
    type,
    idempotencyKey,
    vehicleId,
    targetId,
    movementMode: movementMode as EquipmentVehicleMovementMode,
    damageRank,
  };
}
