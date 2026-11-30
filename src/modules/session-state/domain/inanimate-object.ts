import type {
  ConditionDuration,
  ConditionInstance,
  InanimateObjectDamageIntent,
  InanimateObjectDamageState,
  InanimateObjectMaterial,
  InanimateObjectProfile,
  InanimateObjectStructuralState,
  ParticipantSessionState,
  SessionEvent,
  SessionState,
  TemporaryModifier,
} from "./types";
import type { EquipmentRepairCheck } from "../../equipment-lifecycle";

export const INANIMATE_OBJECT_MATERIALS: readonly InanimateObjectMaterial[] = [
  "paper",
  "soil",
  "glass",
  "ice",
  "rope",
  "wood",
  "stone",
  "iron",
  "reinforced-concrete",
  "steel",
  "titanium",
  "super-alloy",
];

export const INANIMATE_OBJECT_MATERIAL_TOUGHNESS: Readonly<
  Record<Exclude<InanimateObjectMaterial, "super-alloy">, number>
> = {
  paper: 0,
  soil: 0,
  glass: 1,
  ice: 1,
  rope: 1,
  wood: 3,
  stone: 5,
  iron: 7,
  "reinforced-concrete": 8,
  steel: 9,
  titanium: 15,
};

const DAMAGE_RESISTANCE_SOURCE = "damage-resistance";
const DAMAGE_RESISTANCE_CONDITION_IDS = new Set([
  "tonto",
  "abatido",
  "incapacitado",
  "moribundo",
  "morto",
]);
const DAMAGE_RESISTANCE_PENALTY_LABEL = "Dano: penalidade de Resistência";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertObject(
  value: unknown,
  message: string,
): asserts value is object {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(message);
  }
}

function assertExactFields(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  const allowed = new Set(fields);
  const actual = Object.keys(value);
  if (
    actual.length !== allowed.size ||
    actual.some((field) => !allowed.has(field))
  ) {
    throw new Error(message);
  }
}

function assertInteger(
  value: unknown,
  message: string,
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    !Number.isFinite(value)
  ) {
    throw new Error(message);
  }
}

export function validateInanimateObjectProfile(
  profile: InanimateObjectProfile,
): void {
  assertObject(profile, "inanimate object profile must be an object");
  assertExactFields(
    profile,
    ["material", "baseToughness", "thicknessRankAdjustment"],
    "inanimate object profile contains invalid fields",
  );
  if (!INANIMATE_OBJECT_MATERIALS.includes(profile.material)) {
    throw new Error("inanimate object material is invalid");
  }
  assertInteger(
    profile.baseToughness,
    "inanimate object Toughness must be an integer",
  );
  assertInteger(
    profile.thicknessRankAdjustment,
    "inanimate object thickness adjustment must be an integer",
  );
  if (
    profile.material !== "super-alloy" &&
    INANIMATE_OBJECT_MATERIAL_TOUGHNESS[profile.material] !==
      profile.baseToughness
  ) {
    throw new Error(
      `inanimate object ${profile.material} Toughness must match the canonical material table`,
    );
  }
  if (profile.material === "super-alloy" && profile.baseToughness < 20) {
    throw new Error("super-alloy Toughness must be at least 20");
  }
}

export function cloneInanimateObjectProfile(
  profile: InanimateObjectProfile | undefined,
): InanimateObjectProfile | undefined {
  if (profile === undefined) return undefined;
  validateInanimateObjectProfile(profile);
  return {
    material: profile.material,
    baseToughness: profile.baseToughness,
    thicknessRankAdjustment: profile.thicknessRankAdjustment,
  };
}

export function getInanimateObjectToughness(
  profile: InanimateObjectProfile,
): number {
  validateInanimateObjectProfile(profile);
  return profile.baseToughness + profile.thicknessRankAdjustment;
}

export function validateInanimateObjectDamageState(
  damageState: InanimateObjectDamageState,
): void {
  assertObject(damageState, "inanimate object damage state must be an object");
  assertExactFields(
    damageState,
    ["structuralState"],
    "inanimate object damage state contains invalid fields",
  );
  if (
    damageState.structuralState !== "intact" &&
    damageState.structuralState !== "broken" &&
    damageState.structuralState !== "destroyed"
  ) {
    throw new Error("inanimate object structural state is invalid");
  }
}

export function cloneInanimateObjectDamageState(
  damageState: InanimateObjectDamageState | undefined,
): InanimateObjectDamageState | undefined {
  if (damageState === undefined) return undefined;
  validateInanimateObjectDamageState(damageState);
  return { structuralState: damageState.structuralState };
}

export function createInanimateObjectParticipantRegistration(
  participantId: string,
  objectProfile: InanimateObjectProfile,
): Extract<SessionEvent, { type: "register-participant" }> {
  assertNonEmpty(participantId, "participant id must not be empty");
  return {
    type: "register-participant",
    participantId,
    kind: "object",
    objectProfile: cloneInanimateObjectProfile(objectProfile),
  };
}

function cloneDuration(
  duration: ConditionDuration | undefined,
): ConditionDuration | undefined {
  return duration === undefined ? undefined : { ...duration };
}

function cloneCondition(condition: ConditionInstance): ConditionInstance {
  return {
    ...condition,
    components: [...condition.components],
    ...(condition.duration === undefined
      ? {}
      : { duration: cloneDuration(condition.duration) }),
  };
}

function cloneTemporaryModifier(
  modifier: TemporaryModifier,
): TemporaryModifier {
  return {
    ...modifier,
    ...(modifier.appliesTo === undefined
      ? {}
      : { appliesTo: [...modifier.appliesTo] }),
    ...(modifier.appliesToDescriptors === undefined
      ? {}
      : { appliesToDescriptors: [...modifier.appliesToDescriptors] }),
    ...(modifier.duration === undefined
      ? {}
      : { duration: cloneDuration(modifier.duration) }),
  };
}

function isDamageResistanceCondition(condition: ConditionInstance): boolean {
  return (
    condition.source === DAMAGE_RESISTANCE_SOURCE &&
    DAMAGE_RESISTANCE_CONDITION_IDS.has(condition.conditionId)
  );
}

function isDamageResistancePenalty(modifier: TemporaryModifier): boolean {
  return (
    modifier.source === DAMAGE_RESISTANCE_SOURCE &&
    modifier.value < 0 &&
    modifier.appliesTo?.includes("salvamento") === true
  );
}

function getNextId(
  state: SessionState,
  prefix: string,
  participantId: string,
): string {
  const ids = new Set<string>();
  for (const participant of Object.values(state.participants)) {
    for (const condition of participant.conditions) ids.add(condition.id);
    for (const modifier of participant.temporaryModifiers) ids.add(modifier.id);
  }
  let sequence = 1;
  let id = `${prefix}:${participantId}:${sequence}`;
  while (ids.has(id)) {
    sequence += 1;
    id = `${prefix}:${participantId}:${sequence}`;
  }
  return id;
}

function getCurrentDamageCondition(
  participant: ParticipantSessionState,
): ConditionInstance | undefined {
  return participant.conditions.find(isDamageResistanceCondition);
}

function getNextConditionId(
  degree: number,
  current: string | undefined,
): string | null {
  if (current === "morto") return null;
  if (current === "moribundo") return "morto";
  if (current === "incapacitado") return "moribundo";
  if (current === "abatido") return degree >= 3 ? "incapacitado" : null;
  if (degree >= 4) return "incapacitado";
  if (degree === 3) return "abatido";
  if (degree === 2) return current === "tonto" ? null : "tonto";
  return null;
}

function getConditionDefinition(conditionId: string): {
  conditionId: string;
  label: string;
  duration: ConditionDuration;
} {
  switch (conditionId) {
    case "tonto":
      return {
        conditionId,
        label: "Tonto",
        duration: { kind: "turns", remaining: 1 },
      };
    case "abatido":
      return {
        conditionId,
        label: "Abatido",
        duration: { kind: "until-recovery" },
      };
    case "incapacitado":
      return {
        conditionId,
        label: "Incapacitado",
        duration: { kind: "until-recovery" },
      };
    case "moribundo":
      return {
        conditionId,
        label: "Moribundo",
        duration: { kind: "until-recovery" },
      };
    case "morto":
      return {
        conditionId,
        label: "Morto",
        duration: { kind: "permanent" },
      };
    default:
      throw new Error("inanimate object damage condition is invalid");
  }
}

function withParticipant(
  state: SessionState,
  participantId: string,
  participant: ParticipantSessionState,
): SessionState {
  return {
    ...state,
    participants: {
      ...state.participants,
      [participantId]: participant,
    },
  };
}

function applyNormalDamageFailure(
  state: SessionState,
  participantId: string,
  failureDegrees: number,
): { state: SessionState; changed: boolean } {
  if (failureDegrees === 0) return { state, changed: false };
  const participant = state.participants[participantId];
  if (participant === undefined) throw new Error("participant must exist");

  const penalty: TemporaryModifier = {
    id: getNextId(state, "damage-resistance:penalty", participantId),
    participantId,
    label: DAMAGE_RESISTANCE_PENALTY_LABEL,
    value: -1,
    appliesTo: ["salvamento"],
    source: DAMAGE_RESISTANCE_SOURCE,
    duration: { kind: "until-recovery" },
  };
  const current = getCurrentDamageCondition(participant);
  const nextConditionId = getNextConditionId(
    failureDegrees,
    current?.conditionId,
  );
  const nextConditions = participant.conditions
    .filter((condition) => condition.id !== current?.id)
    .map(cloneCondition);
  let nextState = withParticipant(state, participantId, {
    ...participant,
    conditions: nextConditions,
    temporaryModifiers: [
      ...participant.temporaryModifiers.map(cloneTemporaryModifier),
      penalty,
    ],
  });

  if (nextConditionId !== null) {
    const definition = getConditionDefinition(nextConditionId);
    const condition: ConditionInstance = {
      id: getNextId(nextState, "damage-resistance:condition", participantId),
      participantId,
      conditionId: definition.conditionId,
      label: definition.label,
      components: ["condition"],
      source: DAMAGE_RESISTANCE_SOURCE,
      ...(current?.incurable === true ? { incurable: true } : {}),
      duration: definition.duration,
    };
    nextState = withParticipant(nextState, participantId, {
      ...nextState.participants[participantId],
      conditions: [
        ...nextState.participants[participantId].conditions,
        condition,
      ],
    });
  }

  return { state: nextState, changed: true };
}

function validateObjectDamageIntent(
  value: unknown,
): asserts value is InanimateObjectDamageIntent {
  if (value !== "damage" && value !== "bend-break-destroy") {
    throw new Error("inanimate object damage intent is invalid");
  }
}

function validateFailureDegrees(value: unknown): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 4
  ) {
    throw new Error(
      "inanimate object failure degrees must be an integer from 0 through 4",
    );
  }
}

function validateTechnologyRepairCheck(check: EquipmentRepairCheck): void {
  assertObject(check, "object repair check must be an object");
  assertExactFields(
    check,
    ["skillId", "outcome"],
    "object repair check contains invalid fields",
  );
  if (check.skillId !== "TECNOLOGIA") {
    throw new Error("object repair requires Technology");
  }
  if (check.outcome !== "success") {
    throw new Error("object repair requires a successful Technology check");
  }
}

export function getInanimateObjectDamageStatus(
  participant: Pick<
    ParticipantSessionState,
    "objectDamageState" | "conditions" | "temporaryModifiers"
  >,
): InanimateObjectStructuralState | "damaged" {
  const structuralState = participant.objectDamageState?.structuralState;
  if (structuralState === "destroyed" || structuralState === "broken") {
    return structuralState;
  }
  if (
    participant.conditions.some(isDamageResistanceCondition) ||
    participant.temporaryModifiers.some(isDamageResistancePenalty)
  ) {
    return "damaged";
  }
  return "intact";
}

export function adjudicateInanimateObjectDamage(
  state: SessionState,
  participantId: string,
  intent: InanimateObjectDamageIntent,
  failureDegrees: number,
): { state: SessionState; changed: boolean } {
  assertNonEmpty(participantId, "participant id must not be empty");
  validateObjectDamageIntent(intent);
  validateFailureDegrees(failureDegrees);
  const participant = state.participants[participantId];
  if (participant === undefined) throw new Error("participant must exist");
  if (participant.kind !== "object") {
    throw new Error("only an inanimate object can receive object damage");
  }
  if (participant.objectDamageState?.structuralState === "destroyed") {
    return { state, changed: false };
  }
  if (intent === "damage") {
    return applyNormalDamageFailure(state, participantId, failureDegrees);
  }
  if (failureDegrees <= 1) {
    return applyNormalDamageFailure(state, participantId, failureDegrees);
  }

  const structuralState: InanimateObjectStructuralState =
    failureDegrees === 2 ? "broken" : "destroyed";
  if (participant.objectDamageState?.structuralState === structuralState) {
    return { state, changed: false };
  }
  return {
    state: withParticipant(state, participantId, {
      ...participant,
      objectDamageState: { structuralState },
    }),
    changed: true,
  };
}

export function repairInanimateObject(
  state: SessionState,
  participantId: string,
  check: EquipmentRepairCheck,
): { state: SessionState; changed: boolean } {
  assertNonEmpty(participantId, "participant id must not be empty");
  validateTechnologyRepairCheck(check);
  return restoreDamagedObject(state, participantId);
}

/** Server-side reset after the owning Create effect is spent again; not a Technology check. */
export function restoreDamagedObject(
  state: SessionState,
  participantId: string,
): { state: SessionState; changed: boolean } {
  const participant = Object.hasOwn(state.participants, participantId) ? state.participants[participantId] : undefined;
  if (participant === undefined) throw new Error("participant must exist");
  if (participant.kind !== "object") {
    throw new Error("only a registered inanimate object can be repaired");
  }
  const hasStructuralDamage =
    participant.objectDamageState?.structuralState !== undefined &&
    participant.objectDamageState.structuralState !== "intact";
  const hasDamageConsequences =
    participant.conditions.some(isDamageResistanceCondition) ||
    participant.temporaryModifiers.some(isDamageResistancePenalty);
  if (!hasStructuralDamage && !hasDamageConsequences) {
    throw new Error("object does not need repair");
  }

  const nextParticipant: ParticipantSessionState = {
    ...participant,
    conditions: participant.conditions
      .filter((condition) => !isDamageResistanceCondition(condition))
      .map(cloneCondition),
    temporaryModifiers: participant.temporaryModifiers
      .filter((modifier) => !isDamageResistancePenalty(modifier))
      .map(cloneTemporaryModifier),
    objectDamageState: { structuralState: "intact" },
  };
  return {
    state: withParticipant(state, participantId, nextParticipant),
    changed: true,
  };
}
