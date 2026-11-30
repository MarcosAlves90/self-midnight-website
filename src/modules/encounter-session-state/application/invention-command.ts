import type { InventionApplicationAction } from "./execute-invention";
import {
  isAssessmentId,
  isAssessmentParticipantId,
} from "./assessment-command";

type Open = Extract<
  InventionApplicationAction,
  { action: "design" | "approve-rush" }
>;
type Continue = Exclude<InventionApplicationAction, Open>;

export type InventionCommand = { actorId: string; expectedVersion: number } & (
  | (Omit<Extract<Open, { action: "design" }>, "id"> & {
      source: "sheet" | "gm-library";
    })
  | (Omit<Extract<Open, { action: "approve-rush" }>, "id"> & {
      source: "sheet" | "gm-library";
    })
  | ({ projectId: string } & (Continue | { action: "discard" }))
);

export function isInventionPowerId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[A-Za-z0-9_-]{1,128}$/.test(value) &&
    value !== "__proto__" &&
    value !== "constructor"
  );
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function optionalInteger(
  value: unknown,
  max: number,
): value is number | undefined {
  return (
    value === undefined ||
    (typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= max)
  );
}
function invalid(): never {
  throw new Error("Comando de projeto inválido.");
}

export function parseInventionCommand(raw: unknown): InventionCommand {
  if (
    !record(raw) ||
    !isAssessmentParticipantId(raw.actorId) ||
    typeof raw.expectedVersion !== "number" ||
    !Number.isSafeInteger(raw.expectedVersion) ||
    raw.expectedVersion < 1
  )
    return invalid();
  const { actorId, expectedVersion, action } = raw;
  const base = { actorId, expectedVersion };
  const only = (...keys: string[]) =>
    Object.keys(raw).every(
      (key) =>
        key === "actorId" ||
        key === "expectedVersion" ||
        key === "action" ||
        keys.includes(key),
    );
  if (action === "design" || action === "approve-rush") {
    const {
      method,
      powerId,
      source,
      clock,
      timeRankReduction,
      approvedAttackBonuses,
    } = raw;
    if (
      !only(
        "method",
        "powerId",
        "source",
        "clock",
        "approvedAttackBonuses",
        ...(action === "design" ? ["timeRankReduction"] : []),
      ) ||
      (method !== "inventor" &&
        method !== "artifice" &&
        method !== "ritualista") ||
      !isInventionPowerId(powerId) ||
      (source !== "gm-library" && source !== "sheet") ||
      clock === undefined ||
      !optionalInteger(clock, Number.MAX_SAFE_INTEGER) ||
      !optionalInteger(timeRankReduction, 40)
    )
      return invalid();
    let reviewed: Record<string, number> | undefined;
    if (approvedAttackBonuses !== undefined) {
      if (
        !record(approvedAttackBonuses) ||
        Object.keys(approvedAttackBonuses).length > 32
      )
        return invalid();
      reviewed = Object.fromEntries(
        Object.entries(approvedAttackBonuses).map(([id, bonus]) => {
          if (
            !isInventionPowerId(id) ||
            typeof bonus !== "number" ||
            !Number.isSafeInteger(bonus) ||
            bonus < -1000 ||
            bonus > 1000
          )
            return invalid();
          return [id, bonus];
        }),
      );
    }
    const shared = {
      ...base,
      method,
      powerId,
      source,
      clock,
      ...(reviewed ? { approvedAttackBonuses: reviewed } : {}),
    } as const;
    return action === "design"
      ? { ...shared, action, timeRankReduction }
      : { ...shared, action };
  }
  if (!isAssessmentId(raw.projectId)) return invalid();
  const existing = { ...base, projectId: raw.projectId };
  if (action === "complete") {
    const { clock, rollMode } = raw;
    if (
      !only("projectId", "clock", "rollMode") ||
      clock === undefined ||
      !optionalInteger(clock, Number.MAX_SAFE_INTEGER) ||
      (rollMode !== "routine" && rollMode !== "rolled")
    )
      return invalid();
    return { ...existing, action, clock, rollMode };
  }
  if (action === "prepare-execution") {
    const { clock, timeRankReduction } = raw;
    if (
      !only("projectId", "clock", "timeRankReduction") ||
      clock === undefined ||
      !optionalInteger(clock, Number.MAX_SAFE_INTEGER) ||
      !optionalInteger(timeRankReduction, 40)
    )
      return invalid();
    return { ...existing, action, clock, timeRankReduction };
  }
  if (
    !only("projectId") ||
    (action !== "accept-rush" &&
      action !== "approve-renew" &&
      action !== "accept-renew" &&
      action !== "use" &&
      action !== "discard")
  )
    return invalid();
  return { ...existing, action };
}
