import type { EncounterState } from "@/modules/encounter-state";
import type { CloudAreaSchedule } from "@/modules/power-uses/domain/cloud-area-schedule";
import { isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";

export interface ElevatedCloudReviewRow {
  scheduleId: string;
  targetZ: number;
  solidBarrier: boolean;
}

export interface ElevatedCloudReview {
  expectedVersion: number;
  rows: readonly ElevatedCloudReviewRow[];
}

function hasKeys(
  value: unknown,
  keys: readonly string[],
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  );
}

export function parseElevatedCloudReview(value: unknown): ElevatedCloudReview {
  const invalid = () =>
    new Error(
      "Confirme a altura atual e a cobertura total para cada Nuvem pendente.",
    );
  if (
    !hasKeys(value, ["expectedVersion", "rows"]) ||
    typeof value.expectedVersion !== "number" ||
    !Number.isSafeInteger(value.expectedVersion) ||
    value.expectedVersion < 1 ||
    !Array.isArray(value.rows) ||
    value.rows.length > 100
  )
    throw invalid();
  const seen = new Set<string>();
  const rows = value.rows.map((row: unknown) => {
    if (
      !hasKeys(row, ["scheduleId", "targetZ", "solidBarrier"]) ||
      typeof row.scheduleId !== "string" ||
      !row.scheduleId.trim() ||
      seen.has(row.scheduleId) ||
      typeof row.targetZ !== "number" ||
      !Number.isSafeInteger(row.targetZ) ||
      typeof row.solidBarrier !== "boolean"
    )
      throw invalid();
    seen.add(row.scheduleId);
    return {
      scheduleId: row.scheduleId,
      targetZ: row.targetZ,
      solidBarrier: row.solidBarrier,
    };
  });
  return { expectedVersion: value.expectedVersion, rows };
}

export function listElevatedCloudReviews(
  state: EncounterState,
  schedules: readonly CloudAreaSchedule[],
): readonly CloudAreaSchedule[] {
  // A pending record without a valid target position expires normally;
  // it can't be revived through a new vertical coordinate.
  return schedules.filter(
    (item) =>
      item.elevation !== undefined &&
      Object.hasOwn(state.participants, item.actorId) &&
      isValidEncounterPosition(
        state.participants[item.target.targetId]?.position,
      ),
  );
}

export function validateElevatedCloudReview(
  required: readonly CloudAreaSchedule[],
  supplied: ElevatedCloudReview | undefined,
): Map<string, ElevatedCloudReviewRow> {
  const rows =
    supplied === undefined ? [] : parseElevatedCloudReview(supplied).rows;
  const expected = new Set(required.map((item) => item.id));
  if (
    rows.length !== expected.size ||
    rows.some((row) => !expected.has(row.scheduleId))
  )
    throw new Error(
      "O mestre deve confirmar as alturas atuais e as barreiras da Nuvem elevada antes de avançar.",
    );
  return new Map(rows.map((row) => [row.scheduleId, row]));
}
