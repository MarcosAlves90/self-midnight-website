import { parseCanonicalPowerSelection, type CanonicalPowerSelection } from "@/lib/canonical-power-selection";
import type { InventionRemovableMode } from "./invention-acquisition";
import type { InventionApplicationAction } from "./execute-invention";
import {
  isAssessmentId,
  isAssessmentParticipantId,
} from "./assessment-command";

type Open = Extract<
  InventionApplicationAction,
  { action: "design" | "approve-rush" }
>;
type Suggest = Extract<InventionApplicationAction, { action: "submit-recipe" }>;
type Continue = Exclude<InventionApplicationAction, Open | Suggest>;

export type InventionCommand = { actorId: string; expectedVersion: number } & (
  | (Omit<Extract<Open, { action: "design" }>, "id"> & {
      source: "sheet" | "gm-library";
    })
  | (Omit<Extract<Open, { action: "approve-rush" }>, "id"> & {
      source: "sheet" | "gm-library";
    })
  | Omit<Suggest, "id">
  | ({ projectId: string } & (Continue | { action: "discard" } |
      { action: "purchase-permanent"; expectedSheetVersion: number; expectedPoints: number; expectedMode: InventionRemovableMode }))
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
  if (action === "submit-recipe") {
    const { method, candidate, modeId } = raw;
    if (!only("method", "candidate", "modeId") ||
        (method !== "inventor" && method !== "artifice" && method !== "ritualista") ||
        !parseCanonicalPowerSelection(candidate) ||
        (modeId !== undefined && !isInventionPowerId(modeId))) return invalid();
    return { ...base, action, method, candidate: candidate as CanonicalPowerSelection,
      ...(typeof modeId === "string" ? { modeId } : {}) };
  }
  if (action === "design" || action === "approve-rush") {
    const {
      method,
      powerId,
      source,
      clock,
      modeId,
      timeRankReduction,
      approvedAttackBonuses,
    } = raw;
    if (
      !only(
        "method",
        "powerId",
        "source",
        "clock",
        "modeId",
        "approvedAttackBonuses",
        ...(action === "design" ? ["timeRankReduction"] : []),
      ) ||
      (method !== "inventor" &&
        method !== "artifice" &&
        method !== "ritualista") ||
      !isInventionPowerId(powerId) ||
      (modeId !== undefined && !isInventionPowerId(modeId)) ||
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
      ...(typeof modeId === "string" ? { modeId } : {}),
      ...(reviewed ? { approvedAttackBonuses: reviewed } : {}),
    } as const;
    return action === "design"
      ? { ...shared, action, timeRankReduction }
      : { ...shared, action };
  }
  if (!isAssessmentId(raw.projectId)) return invalid();
  const existing = { ...base, projectId: raw.projectId };
  if (action === "approve-recipe") {
    const { clock, rush, timeRankReduction, approvedAttackBonuses } = raw;
    if (!only("projectId", "clock", "rush", "timeRankReduction", "approvedAttackBonuses") ||
        clock === undefined || !optionalInteger(clock, Number.MAX_SAFE_INTEGER) ||
        (rush !== undefined && rush !== true) || (rush && timeRankReduction !== undefined) ||
        !optionalInteger(timeRankReduction, 40)) return invalid();
    let reviewed: Record<string, number> | undefined;
    if (approvedAttackBonuses !== undefined) {
      if (!record(approvedAttackBonuses) || Object.keys(approvedAttackBonuses).length > 16) return invalid();
      reviewed = Object.fromEntries(Object.entries(approvedAttackBonuses).map(([id, bonus]) => {
        if (!isInventionPowerId(id) || typeof bonus !== "number" || !Number.isSafeInteger(bonus) ||
            Math.abs(bonus) > 1000) return invalid();
        return [id, bonus];
      }));
    }
    return { ...existing, action, clock, timeRankReduction, approvedAttackBonuses: reviewed,
      ...(rush ? { rush: true as const } : {}) };
  }
  if (action === "approve-permanent") {
    const { mode } = raw;
    if (!only("projectId", "mode") || (mode !== "normal" && mode !== "easy")) return invalid();
    return { ...existing, action, mode };
  }
  if (action === "purchase-permanent") {
    const { expectedSheetVersion, expectedPoints, expectedMode } = raw;
    if (!only("projectId", "expectedSheetVersion", "expectedPoints", "expectedMode") ||
        (expectedMode !== "normal" && expectedMode !== "easy") ||
        typeof expectedSheetVersion !== "number" || !Number.isSafeInteger(expectedSheetVersion) ||
        expectedSheetVersion < 1 || typeof expectedPoints !== "number" ||
        !Number.isSafeInteger(expectedPoints) || expectedPoints < 1) return invalid();
    return { ...existing, action, expectedSheetVersion, expectedPoints, expectedMode };
  }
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
  if (action === "accept-rush" || action === "decline-rush") {
    const { expectedOfferRevision } = raw;
    if (!only("projectId", "expectedOfferRevision") || !optionalInteger(expectedOfferRevision, Number.MAX_SAFE_INTEGER) ||
        (expectedOfferRevision !== undefined && expectedOfferRevision < 1) ||
        (action === "decline-rush" && expectedOfferRevision === undefined)) return invalid();
    return { ...existing, action, ...(expectedOfferRevision === undefined ? {} : { expectedOfferRevision }) };
  }
  if (
    !only("projectId") ||
    (action !== "approve-renew" &&
      action !== "accept-renew" &&
      action !== "use" &&
      action !== "discard")
  )
    return invalid();
  return { ...existing, action };
}
