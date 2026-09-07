import {
  findCharacterAsset,
  type CharacterAsset,
} from "../../character-assets";
import type {
  EquipmentLifecycleApplyResult,
  EquipmentLifecycleCondition,
  EquipmentLifecycleDegradedCondition,
  EquipmentLifecycleEntry,
  EquipmentLifecycleEvent,
  EquipmentLifecycleState,
} from "./types";

const DEGRADED_CONDITIONS: readonly EquipmentLifecycleDegradedCondition[] = [
  "damaged",
  "lost",
  "destroyed",
];

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateState(state: EquipmentLifecycleState): void {
  if (typeof state !== "object" || state === null) {
    throw new Error("equipment lifecycle state must be an object");
  }
  if (!Array.isArray(state.entries)) {
    throw new Error("equipment lifecycle entries must be a list");
  }

  const identities = new Set<string>();
  for (const entry of state.entries) {
    if (typeof entry !== "object" || entry === null) {
      throw new Error("equipment lifecycle entry must be an object");
    }
    assertNonEmpty(
      entry.participantId,
      "equipment lifecycle participant id must not be empty",
    );
    assertNonEmpty(
      entry.assetId,
      "equipment lifecycle asset id must not be empty",
    );
    if (!DEGRADED_CONDITIONS.includes(entry.condition)) {
      throw new Error("equipment lifecycle condition is invalid");
    }
    const identity = `${entry.participantId}\u0000${entry.assetId}`;
    if (identities.has(identity)) {
      throw new Error("equipment lifecycle entry is duplicated");
    }
    identities.add(identity);
  }
}

function cloneEntries(
  entries: readonly EquipmentLifecycleEntry[],
): EquipmentLifecycleEntry[] {
  validateState({ entries });
  return entries.map((entry) => ({ ...entry }));
}

export function validateEquipmentLifecycleEvent(
  event: EquipmentLifecycleEvent,
): void {
  if (typeof event !== "object" || event === null) {
    throw new Error("equipment lifecycle event must be an object");
  }
  if (
    event.type !== "set-equipment-condition" &&
    event.type !== "restore-equipment"
  ) {
    throw new Error("equipment lifecycle event type is invalid");
  }
  assertNonEmpty(
    event.participantId,
    "equipment lifecycle participant id must not be empty",
  );
  assertNonEmpty(
    event.assetId,
    "equipment lifecycle asset id must not be empty",
  );
  if (event.type === "set-equipment-condition") {
    if (!DEGRADED_CONDITIONS.includes(event.condition)) {
      throw new Error("equipment lifecycle condition is invalid");
    }
    if (
      event.source !== "gm-complication" &&
      event.source !== "gm-adjudication"
    ) {
      throw new Error("equipment lifecycle source is invalid");
    }
    return;
  }
  if (
    event.source !== "time-and-resources" &&
    event.source !== "hero-point-on-hand"
  ) {
    throw new Error("equipment lifecycle replacement source is invalid");
  }
}

function validateEquipmentAsset(
  assets: readonly CharacterAsset[],
  assetId: string,
): void {
  const asset = findCharacterAsset(assets, assetId);
  if (asset.kind !== "equipment") {
    throw new Error("only equipment can have a lifecycle condition");
  }
}

function validateStateAssets(
  state: EquipmentLifecycleState,
  assets: readonly CharacterAsset[],
): void {
  for (const entry of state.entries) {
    validateEquipmentAsset(assets, entry.assetId);
  }
}

function findEntryIndex(
  entries: readonly EquipmentLifecycleEntry[],
  participantId: string,
  assetId: string,
): number {
  return entries.findIndex(
    (entry) =>
      entry.participantId === participantId && entry.assetId === assetId,
  );
}

export function createEquipmentLifecycleState(): EquipmentLifecycleState {
  return { entries: [] };
}

export function getEquipmentCondition(
  state: EquipmentLifecycleState,
  participantId: string,
  assetId: string,
): EquipmentLifecycleCondition {
  validateState(state);
  assertNonEmpty(
    participantId,
    "equipment lifecycle participant id must not be empty",
  );
  assertNonEmpty(assetId, "equipment lifecycle asset id must not be empty");
  const entry = state.entries.find(
    (candidate) =>
      candidate.participantId === participantId &&
      candidate.assetId === assetId,
  );
  return entry?.condition ?? "intact";
}

export function applyEquipmentLifecycleEvent(
  state: EquipmentLifecycleState,
  assets: readonly CharacterAsset[],
  event: EquipmentLifecycleEvent,
): EquipmentLifecycleApplyResult {
  validateState(state);
  validateEquipmentLifecycleEvent(event);
  validateStateAssets(state, assets);
  validateEquipmentAsset(assets, event.assetId);

  const entries = cloneEntries(state.entries);
  const index = findEntryIndex(entries, event.participantId, event.assetId);

  if (event.type === "set-equipment-condition") {
    if (entries[index]?.condition === event.condition) {
      return { state, changed: false };
    }
    const nextEntry: EquipmentLifecycleEntry = {
      participantId: event.participantId,
      assetId: event.assetId,
      condition: event.condition,
    };
    if (index === -1) entries.push(nextEntry);
    else entries[index] = nextEntry;
    return { state: { entries }, changed: true };
  }

  if (index === -1) {
    throw new Error("equipment does not need replacement");
  }
  entries.splice(index, 1);
  return { state: { entries }, changed: true };
}

export type {
  EquipmentLifecycleApplyResult,
  EquipmentLifecycleCondition,
  EquipmentLifecycleDegradedCondition,
  EquipmentLifecycleEntry,
  EquipmentLifecycleEvent,
  EquipmentLifecycleState,
} from "./types";
