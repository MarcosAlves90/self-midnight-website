import {
  findCharacterAsset,
  type CharacterAsset,
} from "../../character-assets";
import type {
  EquipmentDamageMode,
  EquipmentDamageSource,
  EquipmentDamageState,
  EquipmentJuryRigState,
  EquipmentRepairCheck,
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

const DAMAGE_MODES: readonly EquipmentDamageMode[] = [
  "feature-loss",
  "circumstance-penalty",
];

const DAMAGE_SOURCES: readonly EquipmentDamageSource[] = [
  "damage-resolution",
  "gm-adjudication",
];

export const EQUIPMENT_REPAIR_SKILL_ID = "TECNOLOGIA" as const;

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertNonNegativeInteger(value: unknown, message: string): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(message);
  }
}

function validateDamageState(damage: EquipmentDamageState): void {
  if (typeof damage !== "object" || damage === null) {
    throw new Error("equipment damage state must be an object");
  }
  assertNonNegativeInteger(
    damage.lostFeatureCount,
    "equipment lost Feature count must be a non-negative integer",
  );
  assertNonNegativeInteger(
    damage.circumstancePenalty,
    "equipment circumstance penalty must be a non-negative integer",
  );
}

function validateTechnologyCheck(
  check: unknown,
  messages: {
    invalid: string;
    skill: string;
    outcome: string;
  },
): asserts check is EquipmentRepairCheck {
  if (typeof check !== "object" || check === null) {
    throw new Error(messages.invalid);
  }
  const candidate = check as Record<string, unknown>;
  if (candidate.skillId !== EQUIPMENT_REPAIR_SKILL_ID) {
    throw new Error(messages.skill);
  }
  if (candidate.outcome !== "success") {
    throw new Error(messages.outcome);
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
    if (entry.damage !== undefined) {
      if (entry.condition !== "damaged") {
        throw new Error(
          "equipment damage details require a damaged lifecycle condition",
        );
      }
      validateDamageState(entry.damage);
    }
    if (entry.juryRigged !== undefined) {
      if (entry.condition !== "damaged") {
        throw new Error(
          "jury-rigged state requires a damaged lifecycle condition",
        );
      }
      if (!DAMAGE_MODES.includes(entry.juryRigged.mode)) {
        throw new Error("equipment jury-rig mode is invalid");
      }
      if (
        entry.juryRigged.status !== "active" &&
        entry.juryRigged.status !== "expired"
      ) {
        throw new Error("equipment jury-rig status is invalid");
      }
      if (entry.juryRigged.expires !== "scene") {
        throw new Error("equipment jury-rig expiration is invalid");
      }
      const damage = entry.damage ?? {
        lostFeatureCount: 0,
        circumstancePenalty: 0,
      };
      const available =
        entry.juryRigged.mode === "feature-loss"
          ? damage.lostFeatureCount
          : damage.circumstancePenalty;
      if (available < 1) {
        throw new Error("equipment jury-rig mode has no damage");
      }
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
  return entries.map((entry) => {
    const clone = { ...entry };
    if (entry.damage !== undefined) clone.damage = { ...entry.damage };
    if (entry.juryRigged !== undefined) {
      clone.juryRigged = { ...entry.juryRigged };
    }
    return clone;
  });
}

export function cloneEquipmentLifecycleState(
  state: EquipmentLifecycleState,
): EquipmentLifecycleState {
  return { entries: cloneEntries(state.entries) };
}

export function validateEquipmentLifecycleEvent(
  event: EquipmentLifecycleEvent,
): void {
  if (typeof event !== "object" || event === null) {
    throw new Error("equipment lifecycle event must be an object");
  }
  if (
    event.type !== "damage-equipment" &&
    event.type !== "repair-equipment" &&
    event.type !== "jury-rig-equipment" &&
    event.type !== "expire-jury-rigged-equipment" &&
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
  if (event.type === "damage-equipment") {
    if (!DAMAGE_MODES.includes(event.mode)) {
      throw new Error("equipment damage mode is invalid");
    }
    if (!DAMAGE_SOURCES.includes(event.source)) {
      throw new Error("equipment damage source is invalid");
    }
    return;
  }
  if (event.type === "repair-equipment") {
    if (event.source !== "technology-check") {
      throw new Error("equipment repair source is invalid");
    }
    validateTechnologyCheck(event.check, {
      invalid: "equipment repair check must be an object",
      skill: "equipment repair requires Technology check",
      outcome: "equipment repair requires a successful Technology check",
    });
    return;
  }
  if (event.type === "jury-rig-equipment") {
    if (!DAMAGE_MODES.includes(event.mode)) {
      throw new Error("equipment jury-rig mode is invalid");
    }
    if (event.source !== "technology-check") {
      throw new Error("equipment jury-rig source is invalid");
    }
    validateTechnologyCheck(event.check, {
      invalid: "equipment jury-rig check must be an object",
      skill: "equipment jury-rig requires Technology check",
      outcome: "equipment jury-rig requires a successful Technology check",
    });
    return;
  }
  if (event.type === "expire-jury-rigged-equipment") {
    if (event.source !== "scene-end") {
      throw new Error("equipment jury-rig expiration source is invalid");
    }
    return;
  }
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
  assetKind: CharacterAsset["kind"],
): void {
  const asset = findCharacterAsset(assets, assetId);
  if (asset.kind !== assetKind) {
    throw new Error(`only ${assetKind} can have a lifecycle condition`);
  }
}

function validateStateAssets(
  state: EquipmentLifecycleState,
  assets: readonly CharacterAsset[],
  assetKind: CharacterAsset["kind"],
): void {
  for (const entry of state.entries) {
    validateEquipmentAsset(assets, entry.assetId, assetKind);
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

export function getEquipmentDamage(
  state: EquipmentLifecycleState,
  participantId: string,
  assetId: string,
): EquipmentDamageState {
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
  return entry?.damage === undefined
    ? { lostFeatureCount: 0, circumstancePenalty: 0 }
    : { ...entry.damage };
}

export function getEquipmentEffectiveDamage(
  state: EquipmentLifecycleState,
  participantId: string,
  assetId: string,
): EquipmentDamageState {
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
  const damage = entry?.damage ?? {
    lostFeatureCount: 0,
    circumstancePenalty: 0,
  };
  if (entry?.juryRigged?.status !== "active") return { ...damage };
  return {
    lostFeatureCount:
      damage.lostFeatureCount -
      (entry.juryRigged.mode === "feature-loss" ? 1 : 0),
    circumstancePenalty:
      damage.circumstancePenalty -
      (entry.juryRigged.mode === "circumstance-penalty" ? 1 : 0),
  };
}

export function getEquipmentEffectiveCondition(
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
  if (entry === undefined) return "intact";
  if (entry.condition === "damaged" && entry.juryRigged?.status === "active") {
    const effectiveDamage = getEquipmentEffectiveDamage(
      state,
      participantId,
      assetId,
    );
    if (
      effectiveDamage.lostFeatureCount === 0 &&
      effectiveDamage.circumstancePenalty === 0
    ) {
      return "intact";
    }
  }
  return entry.condition;
}

export function applyEquipmentLifecycleEvent(
  state: EquipmentLifecycleState,
  assets: readonly CharacterAsset[],
  event: EquipmentLifecycleEvent,
  assetKind: CharacterAsset["kind"] = "equipment",
): EquipmentLifecycleApplyResult {
  validateState(state);
  validateEquipmentLifecycleEvent(event);
  validateStateAssets(state, assets, assetKind);
  validateEquipmentAsset(assets, event.assetId, assetKind);

  const entries = cloneEntries(state.entries);
  const index = findEntryIndex(entries, event.participantId, event.assetId);

  if (event.type === "repair-equipment") {
    const current = entries[index];
    if (current === undefined) {
      throw new Error("equipment does not need repair");
    }
    if (current.condition !== "damaged") {
      throw new Error("lost or destroyed equipment needs replacement");
    }
    entries.splice(index, 1);
    return { state: { entries }, changed: true };
  }

  if (event.type === "jury-rig-equipment") {
    const current = entries[index];
    if (current === undefined) {
      throw new Error("equipment does not need repair");
    }
    if (current.condition !== "damaged") {
      throw new Error("lost or destroyed equipment needs replacement");
    }
    if (current.juryRigged !== undefined) {
      throw new Error("equipment cannot be jury-rigged before full repair");
    }
    const damage = current.damage ?? {
      lostFeatureCount: 0,
      circumstancePenalty: 0,
    };
    const available =
      event.mode === "feature-loss"
        ? damage.lostFeatureCount
        : damage.circumstancePenalty;
    if (available < 1) {
      throw new Error("equipment jury-rig mode is not present");
    }
    entries[index] = {
      ...current,
      juryRigged: {
        mode: event.mode,
        status: "active",
        expires: "scene",
      },
    };
    return { state: { entries }, changed: true };
  }

  if (event.type === "expire-jury-rigged-equipment") {
    const current = entries[index];
    if (current?.juryRigged === undefined) {
      throw new Error("equipment does not have a jury-rigged repair");
    }
    if (current.juryRigged.status === "expired") {
      return { state, changed: false };
    }
    entries[index] = {
      ...current,
      juryRigged: { ...current.juryRigged, status: "expired" },
    };
    return { state: { entries }, changed: true };
  }

  if (event.type === "damage-equipment") {
    const current = entries[index];
    if (current?.condition === "lost" || current?.condition === "destroyed") {
      throw new Error("equipment must be intact or damaged to record damage");
    }
    const currentDamage = current?.damage ?? {
      lostFeatureCount: 0,
      circumstancePenalty: 0,
    };
    const damage: EquipmentDamageState = {
      lostFeatureCount:
        currentDamage.lostFeatureCount +
        (event.mode === "feature-loss" ? 1 : 0),
      circumstancePenalty:
        currentDamage.circumstancePenalty +
        (event.mode === "circumstance-penalty" ? 1 : 0),
    };
    const nextEntry: EquipmentLifecycleEntry = {
      participantId: event.participantId,
      assetId: event.assetId,
      condition: "damaged",
      damage,
    };
    if (current?.juryRigged !== undefined) {
      nextEntry.juryRigged = current.juryRigged;
    }
    if (index === -1) entries.push(nextEntry);
    else entries[index] = nextEntry;
    return { state: { entries }, changed: true };
  }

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
  EquipmentDamageMode,
  EquipmentDamageSource,
  EquipmentDamageState,
  EquipmentJuryRigState,
  EquipmentRepairCheck,
  EquipmentLifecycleApplyResult,
  EquipmentLifecycleCondition,
  EquipmentLifecycleDegradedCondition,
  EquipmentLifecycleEntry,
  EquipmentLifecycleEvent,
  EquipmentLifecycleState,
} from "./types";
