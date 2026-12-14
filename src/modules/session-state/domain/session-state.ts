import { cloneLuckBestowReceipt } from "../../power-uses/domain/luck-control-profile";
import { cloneActiveDeflect } from "../../power-uses/domain/deflect-profile";
import { cloneActivePersonalForm } from "../../power-uses/domain/personal-form-session";
import { cloneEnhancedTraitSources } from "../../power-uses/domain/enhanced-trait-session";
import { clonePersonalSizeSnapshot } from "../../power-uses/domain/maintained-personal-size";
import { isMeditativeTrance } from "./meditative-trance";
import { reconcileSessionMovement } from "@/modules/power-uses/domain/movement-effect-session";
import { clearFortuneScene, getInspirationModifier } from "./fortune-scene";
import {
  doesControlSourceRemain,
  releaseDeferredResistanceFatigue,
  startDeferredResistanceFatigue,
  type DeferredResistanceFatigue,
} from "@/modules/extra-effort-uses/domain/deferred-resistance-fatigue";
import { findContextualSkillUse } from "../../skill-resolution/domain/contextual-skill-uses";
import { interruptUnavailableProtection } from "@/modules/power-uses/domain/maintained-protection";
import type {
  ComplicationOccurrence,
  ConditionDuration,
  ConditionInstance,
  ExtraEffortBenefit,
  ExtraEffortState,
  GmSkillAdjudication,
  HeroPointAdjudication,
  HeroPointGrantOccurrence,
  HeroPointGrantSource,
  HeroPointPurpose,
  ParticipantSessionState,
  RegenerationProfile,
  RegenerationState,
  SessionCheckModifierConsumption,
  SessionEvent,
  SessionParticipantKind,
  SessionRestRecoveryRequest,
  SessionState,
  TemporaryModifier,
  WeakenedTrait,
} from "./types";
import type { CharacterAsset } from "../../character-assets";
import { executeEquipmentOnHand } from "../../asset-uses/domain/execute-equipment-on-hand";
import { adjudicateSessionEquipment, getSessionEquipmentAvailability, SessionEquipmentRejected } from "../../character-assets/domain/session-equipment";
import { getCharacterAssetValidationViolations } from "../../character-assets";
import {
  applyEquipmentLifecycleEvent,
  cloneEquipmentLifecycleState,
  createEquipmentLifecycleState,
} from "../../equipment-lifecycle";
import type {
  EquipmentLifecycleEvent,
  EquipmentLifecycleState,
} from "../../equipment-lifecycle";
import { isWeakenedTraitRecoveryPolicy } from "./types";
import type {
  CheckKind,
  CheckModifier,
  CheckTrait,
} from "../../check-resolution/domain/types";
import { isCheckTrait } from "../../check-resolution/domain/types";
import {
  isEntrancedCondition,
  isExhaustedCondition,
  isFatiguedCondition,
  isIncapacitatingCondition,
} from "./condition-implications";
import { collectSessionConditionModifiers } from "./session-condition-modifiers";
import {
  areBaseAbilityRankSnapshotsEqual,
  cloneBaseAbilityRankSnapshot,
  getAbilityIdFromTraitId,
} from "./ability-rank-snapshot";
import {
  areAbsentAbilityIdsEqual,
  cloneAbsentAbilityIds,
} from "./session-absent-ability";
import { recoverNaturalDamage } from "./damage-recovery";
import { repairConstruct } from "./construct-damage-repair";
import { appendConstructDamageMilestone } from "./construct-damage-history";
import {
  adjudicateInanimateObjectDamage,
  cloneInanimateObjectDamageState,
  cloneInanimateObjectProfile,
  repairInanimateObject,
} from "./inanimate-object";

export { getNaturalDamageRecoveryStep } from "./damage-recovery";
export {
  getInanimateObjectDamageStatus,
  getInanimateObjectToughness,
  validateInanimateObjectProfile,
} from "./inanimate-object";

const HERO_POINT_PURPOSES: readonly HeroPointPurpose[] = [
  "luck-control",
  "reroll",
  "inspiration",
  "leadership",
  "beginners-luck",
  "ultimate-effort",
  "edit-scene",
  "heroic-feat",
  "instant-counter",
  "negate-effect",
  "recovery",
  "equipment-on-hand",
  "invention",
  "connected-favor",
  "seize-initiative",
];

const EXTRA_EFFORT_BENEFITS: readonly ExtraEffortBenefit[] = [
  "action",
  "bonus",
  "power",
  "power-stunt",
  "save",
  "reroll",
  "cure-retry",
  "nullify-retry",
  "nullify-reactivation",
  "mind-reading-retry",
  "speed",
  "strength",
];

const CHECK_KINDS: readonly CheckKind[] = [
  "pericia",
  "ataque",
  "salvamento",
  "defesa",
];

const SESSION_PARTICIPANT_KINDS: readonly SessionParticipantKind[] = [
  "character",
  "object",
];

const HERO_POINT_GRANT_SOURCES: readonly HeroPointGrantSource[] = [
  "complication",
  "act-of-heroism",
  "roleplaying",
];

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function normalizeDescriptor(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function validateDescriptorList(
  descriptors: readonly string[],
  message: string,
): void {
  if (!Array.isArray(descriptors) || descriptors.length === 0) {
    throw new Error(message);
  }
  for (const descriptor of descriptors) {
    assertNonEmpty(descriptor, message);
  }
  if (
    new Set(descriptors.map(normalizeDescriptor)).size !== descriptors.length
  ) {
    throw new Error(message);
  }
}

function validateDescriptorMetadata(descriptors: readonly string[]): void {
  if (!Array.isArray(descriptors)) {
    throw new Error("weakened trait descriptors must be a list of text");
  }
  for (const descriptor of descriptors) {
    assertNonEmpty(
      descriptor,
      "weakened trait descriptors must contain non-empty text",
    );
  }
  if (
    new Set(descriptors.map(normalizeDescriptor)).size !== descriptors.length
  ) {
    throw new Error("weakened trait descriptors must not contain duplicates");
  }
}

function validateDescriptorQuery(descriptors: readonly string[]): void {
  if (!Array.isArray(descriptors)) {
    throw new Error("temporary modifier descriptors must be a list of text");
  }
  for (const descriptor of descriptors) {
    assertNonEmpty(
      descriptor,
      "temporary modifier descriptors must contain non-empty text",
    );
  }
}

function validateConditionDuration(duration: ConditionDuration): void {
  if (typeof duration !== "object" || duration === null) {
    throw new Error("condition duration must be an object");
  }
  if (!Object.prototype.hasOwnProperty.call(duration, "kind")) {
    throw new Error("condition duration fields must be own properties");
  }

  if (duration.kind === "rounds" || duration.kind === "turns") {
    if (!Object.prototype.hasOwnProperty.call(duration, "remaining")) {
      throw new Error("condition duration fields must be own properties");
    }
    if (!Number.isInteger(duration.remaining) || duration.remaining < 0) {
      throw new Error(
        "condition duration remaining must be a non-negative integer",
      );
    }
    if (duration.kind === "turns" && duration.anchorParticipantId !== undefined)
      assertNonEmpty(duration.anchorParticipantId, "turn duration anchor id must not be empty");
    return;
  }

  if (
    duration.kind !== "scene" &&
    duration.kind !== "until-recovery" &&
    duration.kind !== "permanent"
  ) {
    throw new Error("condition duration kind is invalid");
  }
}

function cloneDuration(duration: ConditionDuration): ConditionDuration {
  validateConditionDuration(duration);
  return { ...duration };
}

function advanceDuration(duration: ConditionDuration | undefined) {
  if (duration === undefined) return { keep: true as const, duration };
  validateConditionDuration(duration);
  if (duration.kind !== "rounds") {
    return { keep: true as const, duration: cloneDuration(duration) };
  }
  if (duration.remaining <= 1) {
    return { keep: false as const };
  }
  return {
    keep: true as const,
    duration: { kind: "rounds" as const, remaining: duration.remaining - 1 },
  };
}

function expiresForCycle(
  duration: ConditionDuration | undefined,
  kind: "scene" | "until-recovery",
): boolean {
  if (duration === undefined) return false;
  validateConditionDuration(duration);
  return duration.kind === kind;
}

function validateCondition(condition: ConditionInstance): void {
  if (
    typeof condition !== "object" ||
    condition === null ||
    typeof condition.components === "undefined"
  ) {
    throw new Error("condition must be an object");
  }

  if (
    typeof condition.id !== "string" ||
    typeof condition.participantId !== "string" ||
    typeof condition.conditionId !== "string" ||
    condition.id.trim() === "" ||
    condition.participantId.trim() === "" ||
    condition.conditionId.trim() === ""
  ) {
    throw new Error("condition identifiers must not be empty");
  }

  assertNonEmpty(condition.label, "condition label must be a non-empty string");
  if (condition.source !== undefined) {
    assertNonEmpty(
      condition.source,
      "condition source must be a non-empty string",
    );
  }
  if (condition.effectSource !== undefined) {
    assertNonEmpty(
      condition.effectSource,
      "condition effect source must be a non-empty string",
    );
  }
  if (
    (!Object.prototype.hasOwnProperty.call(condition, "effectSource") &&
      "effectSource" in condition) ||
    (!Object.prototype.hasOwnProperty.call(condition, "incurable") &&
      "incurable" in condition)
  ) {
    throw new Error("condition fields must be own properties");
  }
  if (
    condition.incurable !== undefined &&
    typeof condition.incurable !== "boolean"
  ) {
    throw new Error("condition incurable must be a boolean");
  }

  if (
    !Array.isArray(condition.components) ||
    condition.components.length === 0 ||
    condition.components.some(
      (component) => typeof component !== "string" || component.trim() === "",
    )
  ) {
    throw new Error("condition components must contain non-empty values");
  }

  if (
    condition.stage !== undefined &&
    (!Number.isInteger(condition.stage) || condition.stage <= 0)
  ) {
    throw new Error("condition stage must be a positive integer");
  }

  if (
    condition.failureDegrees !== undefined &&
    (!Number.isInteger(condition.failureDegrees) ||
      condition.failureDegrees < 0)
  ) {
    throw new Error("condition failure degrees must be a non-negative integer");
  }

  if (condition.tranceAwarenessDc !== undefined && (!Object.hasOwn(condition, "tranceAwarenessDc") || !isMeditativeTrance(condition)))
    throw new Error("invalid Meditative Trance condition");
  const resistance = condition.controlAfflictionResistance;
  if (resistance !== undefined) {
    if (
      !resistance || typeof resistance !== "object" || condition.stage !== 3 ||
      typeof condition.source !== "string" || !condition.source.startsWith("power:") ||
      !Number.isSafeInteger(resistance.difficulty) || resistance.difficulty < 1 ||
      !["fortitude", "vontade"].includes(resistance.save) ||
      !Array.isArray(resistance.descriptors) ||
      resistance.descriptors.some((descriptor) => typeof descriptor !== "string")
    ) throw new Error("third-degree control resistance snapshot is invalid");
    for (const key of ["groupId", "actorId", "effectId"] as const)
      assertNonEmpty(resistance[key], "third-degree control resistance identity is invalid");
  }
  if (condition.duration !== undefined) {
    validateConditionDuration(condition.duration);
  }
}

function validateConsequenceEvent(event: {
  participantId: string;
  amount: number;
}): void {
  assertNonEmpty(event.participantId, "participant id must not be empty");
  if (!Number.isInteger(event.amount) || event.amount <= 0) {
    throw new Error("consequence amount must be a positive integer");
  }
}

function validateHeroPointPurpose(purpose: unknown): void {
  if (!HERO_POINT_PURPOSES.includes(purpose as HeroPointPurpose)) {
    throw new Error("hero point purpose is invalid");
  }
}

function validateExtraEffortBenefit(benefit: unknown): void {
  if (!EXTRA_EFFORT_BENEFITS.includes(benefit as ExtraEffortBenefit)) {
    throw new Error("extra effort benefit is invalid");
  }
}

function validateExtraEffortState(extraEffort: ExtraEffortState): void {
  if (typeof extraEffort !== "object" || extraEffort === null) {
    throw new Error("extra effort state must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(extraEffort, "usedTurnKey") ||
    !Object.prototype.hasOwnProperty.call(extraEffort, "pendingFatigue")
  ) {
    throw new Error("extra effort fields must be own properties");
  }
  if (
    extraEffort.usedTurnKey !== null &&
    (typeof extraEffort.usedTurnKey !== "string" ||
      extraEffort.usedTurnKey.trim() === "")
  ) {
    throw new Error("used turn key must be null or a non-empty string");
  }
  if (
    !Number.isInteger(extraEffort.pendingFatigue) ||
    extraEffort.pendingFatigue < 0
  ) {
    throw new Error("pending fatigue must be a non-negative integer");
  }
  if (extraEffort.useHeroPointForFatigue !== undefined && extraEffort.useHeroPointForFatigue !== true)
    throw new Error("invalid extra effort fatigue recovery choice");
  const ledger = extraEffort.deferredResistance;
  if (ledger !== undefined && (
    !Array.isArray(ledger) || ledger.some((entry) =>
      !entry || typeof entry.source !== "string" || entry.source.trim() === "" ||
      typeof entry.due !== "boolean",
    )
  )) throw new Error("deferred resistance fatigue is invalid");
}

function validateCheckKind(
  kind: unknown,
  message = "check kind is invalid",
): void {
  if (!CHECK_KINDS.includes(kind as CheckKind)) {
    throw new Error(message);
  }
}

function validateSessionParticipantKind(
  kind: unknown,
): asserts kind is SessionParticipantKind {
  if (!SESSION_PARTICIPANT_KINDS.includes(kind as SessionParticipantKind)) {
    throw new Error("participant kind is invalid");
  }
}

function getObjectProfile(
  participant: ParticipantSessionState,
): ParticipantSessionState["objectProfile"] {
  if (
    !Object.prototype.hasOwnProperty.call(participant, "objectProfile") &&
    "objectProfile" in participant
  ) {
    throw new Error("object profile fields must be own properties");
  }
  return Object.prototype.hasOwnProperty.call(participant, "objectProfile")
    ? participant.objectProfile
    : undefined;
}

function getObjectDamageState(
  participant: ParticipantSessionState,
): ParticipantSessionState["objectDamageState"] {
  if (
    !Object.prototype.hasOwnProperty.call(participant, "objectDamageState") &&
    "objectDamageState" in participant
  ) {
    throw new Error("object damage state fields must be own properties");
  }
  return Object.prototype.hasOwnProperty.call(participant, "objectDamageState")
    ? participant.objectDamageState
    : undefined;
}

function areObjectProfilesEqual(
  left: ParticipantSessionState["objectProfile"],
  right: ParticipantSessionState["objectProfile"],
): boolean {
  if (left === undefined || right === undefined) return left === right;
  return (
    left.material === right.material &&
    left.baseToughness === right.baseToughness &&
    left.thicknessRankAdjustment === right.thicknessRankAdjustment
  );
}

function validateRegenerationProfile(profile: RegenerationProfile): void {
  if (typeof profile !== "object" || profile === null) {
    throw new Error("regeneration profile must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(profile, "powerId") ||
    !Object.prototype.hasOwnProperty.call(profile, "effectId") ||
    !Object.prototype.hasOwnProperty.call(profile, "rank")
  ) {
    throw new Error("regeneration profile fields must be own properties");
  }
  assertNonEmpty(profile.powerId, "regeneration power id must not be empty");
  assertNonEmpty(profile.effectId, "regeneration effect id must not be empty");
  if (!Number.isInteger(profile.rank) || profile.rank <= 0) {
    throw new Error("regeneration rank must be a positive integer");
  }
  if (
    Object.prototype.hasOwnProperty.call(profile, "persistent") &&
    typeof profile.persistent !== "boolean"
  ) {
    throw new Error("regeneration persistent flag must be boolean");
  }
  if (
    !Object.prototype.hasOwnProperty.call(profile, "source") &&
    "source" in profile
  ) {
    throw new Error("regeneration profile fields must be own properties");
  }
  if (profile.source !== undefined) {
    assertNonEmpty(
      profile.source,
      "regeneration source must be a non-empty string",
    );
  }
}

function validateRegenerationState(regeneration: RegenerationState): void {
  validateRegenerationProfile(regeneration);
  if (
    !Object.prototype.hasOwnProperty.call(regeneration, "penaltyProgress") ||
    !Object.prototype.hasOwnProperty.call(regeneration, "conditionProgress")
  ) {
    throw new Error("regeneration progress fields must be own properties");
  }
  for (const progress of [
    regeneration.penaltyProgress,
    regeneration.conditionProgress,
  ]) {
    if (!Number.isInteger(progress) || progress < 0 || progress >= 10) {
      throw new Error("regeneration progress must be an integer from 0 to 9");
    }
  }
  if (
    !Object.prototype.hasOwnProperty.call(regeneration, "sourceAvailable") &&
    "sourceAvailable" in regeneration
  ) {
    throw new Error("regeneration state fields must be own properties");
  }
  if (regeneration.sourceAvailable !== undefined) {
    if (typeof regeneration.sourceAvailable !== "boolean") {
      throw new Error("regeneration source availability must be boolean");
    }
    if (regeneration.source === undefined) {
      throw new Error("regeneration source availability requires a source");
    }
  }
}

function cloneRegenerationProfile(
  regeneration: RegenerationProfile | undefined,
): RegenerationProfile | undefined {
  if (regeneration === undefined) return undefined;
  validateRegenerationProfile(regeneration);
  return { ...regeneration };
}

function cloneRegenerationState(
  regeneration: RegenerationState | undefined,
): RegenerationState | undefined {
  if (regeneration === undefined) return undefined;
  validateRegenerationState(regeneration);
  return { ...regeneration };
}

function getEquipmentAssets(
  participant: ParticipantSessionState,
): readonly CharacterAsset[] | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(participant, "equipmentAssets") &&
    "equipmentAssets" in participant
  ) {
    throw new Error("equipment asset fields must be own properties");
  }
  return Object.prototype.hasOwnProperty.call(participant, "equipmentAssets")
    ? participant.equipmentAssets
    : undefined;
}

function stableSerializeEquipmentSnapshot(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(stableSerializeEquipmentSnapshot).join(",")}]`;
  }
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort()
    .map(
      (key) =>
        `${JSON.stringify(key)}:${stableSerializeEquipmentSnapshot(object[key])}`,
    )
    .join(",")}}`;
}

function cloneEquipmentAssets(
  assets: readonly CharacterAsset[] | undefined,
): CharacterAsset[] | undefined {
  if (assets === undefined) return undefined;
  if (!Array.isArray(assets)) {
    throw new Error("equipment asset snapshot must be a list");
  }
  const violations = getCharacterAssetValidationViolations(assets, new Set());
  const errors = violations.filter(
    (violation) => violation.severity === "error",
  );
  if (errors.length > 0) {
    throw new Error(
      `equipment asset snapshot is invalid: ${errors[0].message}`,
    );
  }
  return assets
    .filter((asset) => asset.kind === "equipment")
    .map((asset) => structuredClone(asset));
}

function areEquipmentAssetSnapshotsEqual(
  first: readonly CharacterAsset[] | undefined,
  second: readonly CharacterAsset[] | undefined,
): boolean {
  return (
    stableSerializeEquipmentSnapshot(first) ===
    stableSerializeEquipmentSnapshot(second)
  );
}

function cloneEquipmentLifecycleMap(
  lifecycle: Readonly<Record<string, EquipmentLifecycleState>> | undefined,
): Record<string, EquipmentLifecycleState> | undefined {
  if (lifecycle === undefined) return undefined;
  if (
    typeof lifecycle !== "object" ||
    lifecycle === null ||
    Array.isArray(lifecycle)
  ) {
    throw new Error("equipment lifecycle map must be an object");
  }
  const next: Record<string, EquipmentLifecycleState> = {};
  for (const [participantId, lifecycleState] of Object.entries(lifecycle)) {
    assertNonEmpty(
      participantId,
      "equipment lifecycle participant id must not be empty",
    );
    const cloned = cloneEquipmentLifecycleState(lifecycleState);
    if (cloned.entries.some((entry) => entry.participantId !== participantId)) {
      throw new Error("equipment lifecycle entry participant does not match");
    }
    next[participantId] = cloned;
  }
  return next;
}

function withEquipmentLifecycle(
  state: SessionState,
  participantId: string,
  lifecycleState: EquipmentLifecycleState,
): SessionState {
  const lifecycle = cloneEquipmentLifecycleMap(state.equipmentLifecycle) ?? {};
  if (lifecycleState.entries.length === 0) {
    delete lifecycle[participantId];
  } else {
    lifecycle[participantId] = cloneEquipmentLifecycleState(lifecycleState);
  }
  const stateWithoutLifecycle = { ...state };
  delete stateWithoutLifecycle.equipmentLifecycle;
  return {
    ...stateWithoutLifecycle,
    ...(Object.keys(lifecycle).length === 0
      ? {}
      : { equipmentLifecycle: lifecycle }),
  };
}

function withParticipantsAndEquipmentLifecycle(
  state: SessionState,
  participants: Readonly<Record<string, ParticipantSessionState>>,
  lifecycle: Readonly<Record<string, EquipmentLifecycleState>> | undefined,
  complicationOccurrences: readonly ComplicationOccurrence[] | undefined,
  gmSkillAdjudications: readonly GmSkillAdjudication[] | undefined,
  heroPointAdjudications: readonly HeroPointAdjudication[] | undefined,
  constructDamageHistory: SessionState["constructDamageHistory"],
  demoralizeHistory: SessionState["demoralizeHistory"],
): SessionState {
  const clonedLifecycle = cloneEquipmentLifecycleMap(lifecycle);
  const clonedComplicationOccurrences = cloneComplicationOccurrences(
    state.complicationOccurrences,
  );
  const clonedAdjudications = cloneGmSkillAdjudications(
    state.gmSkillAdjudications,
  );
  const rest = { ...state };
  delete rest.equipmentLifecycle;
  // Participant updates must preserve encounter-wide session history.
  return {
    ...rest,
    participants,
    ...(clonedLifecycle === undefined
      ? {}
      : { equipmentLifecycle: clonedLifecycle }),
    ...(clonedComplicationOccurrences === undefined
      ? {}
      : { complicationOccurrences: clonedComplicationOccurrences }),
    ...(clonedAdjudications === undefined
      ? {}
      : { gmSkillAdjudications: clonedAdjudications }),
    ...(demoralizeHistory === undefined
      ? {}
      : {
          demoralizeHistory: demoralizeHistory.map((entry) => ({ ...entry })),
        }),
    ...(heroPointAdjudications === undefined ? {} : { heroPointAdjudications }),
    ...(constructDamageHistory === undefined
      ? {}
      : {
          constructDamageHistory: constructDamageHistory.map((entry) => ({
            ...entry,
            conditions: [...entry.conditions],
          })),
        }),
  };
}

function createRegenerationState(
  regeneration: RegenerationProfile,
): RegenerationState {
  const profile = cloneRegenerationProfile(regeneration);
  if (profile === undefined) {
    throw new Error("regeneration profile is required");
  }
  return {
    ...profile,
    penaltyProgress: 0,
    conditionProgress: 0,
    ...(profile.source === undefined ? {} : { sourceAvailable: false }),
  };
}

function validateTemporaryModifier(modifier: TemporaryModifier): void {
  if (typeof modifier !== "object" || modifier === null) {
    throw new Error("temporary modifier must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(modifier, "id") ||
    !Object.prototype.hasOwnProperty.call(modifier, "participantId") ||
    !Object.prototype.hasOwnProperty.call(modifier, "label") ||
    !Object.prototype.hasOwnProperty.call(modifier, "value")
  ) {
    throw new Error("temporary modifier fields must be own properties");
  }
  if (
    (!Object.prototype.hasOwnProperty.call(modifier, "appliesTo") &&
      "appliesTo" in modifier) ||
    (!Object.prototype.hasOwnProperty.call(modifier, "appliesToDescriptors") &&
      "appliesToDescriptors" in modifier) ||
    (!Object.prototype.hasOwnProperty.call(modifier, "consumption") &&
      "consumption" in modifier) ||
    (!Object.prototype.hasOwnProperty.call(modifier, "source") &&
      "source" in modifier) ||
    (!Object.prototype.hasOwnProperty.call(modifier, "effectSource") &&
      "effectSource" in modifier) ||
    (!Object.prototype.hasOwnProperty.call(modifier, "incurable") &&
      "incurable" in modifier)
  ) {
    throw new Error("temporary modifier fields must be own properties");
  }
  assertNonEmpty(modifier.id, "temporary modifier id must not be empty");
  assertNonEmpty(modifier.participantId, "participant id must not be empty");
  assertNonEmpty(modifier.label, "temporary modifier label must not be empty");
  if (!Number.isInteger(modifier.value)) {
    throw new Error("temporary modifier value must be a finite integer");
  }
  if (modifier.appliesTo !== undefined) {
    if (!Array.isArray(modifier.appliesTo) || modifier.appliesTo.length === 0) {
      throw new Error("temporary modifier appliesTo must be a non-empty list");
    }
    for (const kind of modifier.appliesTo) {
      validateCheckKind(
        kind,
        "temporary modifier appliesTo contains an invalid check kind",
      );
    }
    if (new Set(modifier.appliesTo).size !== modifier.appliesTo.length) {
      throw new Error(
        "temporary modifier appliesTo must not contain duplicates",
      );
    }
  }
  if (modifier.appliesToDescriptors !== undefined) {
    validateDescriptorList(
      modifier.appliesToDescriptors,
      "temporary modifier appliesToDescriptors must be a non-empty list of unique text",
    );
  }
  if (
    modifier.consumption !== undefined &&
    modifier.consumption !== "next-applicable-check"
  ) {
    throw new Error("temporary modifier consumption is invalid");
  }
  if (modifier.source !== undefined) {
    assertNonEmpty(
      modifier.source,
      "temporary modifier source must not be empty",
    );
  }
  if (modifier.effectSource !== undefined) {
    assertNonEmpty(
      modifier.effectSource,
      "temporary modifier effect source must not be empty",
    );
  }
  if (
    modifier.incurable !== undefined &&
    typeof modifier.incurable !== "boolean"
  ) {
    throw new Error("temporary modifier incurable must be a boolean");
  }
  if (modifier.duration !== undefined) {
    validateConditionDuration(modifier.duration);
  }
}

function cloneTemporaryModifier(
  modifier: TemporaryModifier,
): TemporaryModifier {
  validateTemporaryModifier(modifier);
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

function cloneTemporaryModifiers(
  temporaryModifiers: readonly TemporaryModifier[] | undefined,
): TemporaryModifier[] {
  if (temporaryModifiers === undefined) {
    return [];
  }
  if (!Array.isArray(temporaryModifiers)) {
    throw new Error("temporary modifiers must be a list");
  }
  return temporaryModifiers.map(cloneTemporaryModifier);
}

function validateWeakenedTrait(weakenedTrait: WeakenedTrait): void {
  if (typeof weakenedTrait !== "object" || weakenedTrait === null) {
    throw new Error("weakened trait must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "id") ||
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "participantId") ||
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "traitId") ||
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "points") ||
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "maximum")
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "source") &&
    "source" in weakenedTrait
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "descriptors") &&
    "descriptors" in weakenedTrait
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "incurable") &&
    "incurable" in weakenedTrait
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "progressive") &&
    "progressive" in weakenedTrait
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "concentration") &&
    "concentration" in weakenedTrait
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(weakenedTrait, "recoveryPolicy") &&
    "recoveryPolicy" in weakenedTrait
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  assertNonEmpty(weakenedTrait.id, "weakened trait id must not be empty");
  assertNonEmpty(
    weakenedTrait.participantId,
    "participant id must not be empty",
  );
  assertNonEmpty(weakenedTrait.traitId, "weakened trait id must not be empty");
  if (!Number.isInteger(weakenedTrait.maximum) || weakenedTrait.maximum <= 0) {
    throw new Error("weakened trait maximum must be a positive integer");
  }
  if (
    !Number.isInteger(weakenedTrait.points) ||
    weakenedTrait.points <= 0 ||
    weakenedTrait.points > weakenedTrait.maximum
  ) {
    throw new Error("weakened trait points must be within its maximum");
  }
  if (weakenedTrait.source !== undefined) {
    assertNonEmpty(
      weakenedTrait.source,
      "weakened trait source must not be empty",
    );
  }
  if (weakenedTrait.descriptors !== undefined) {
    validateDescriptorMetadata(weakenedTrait.descriptors);
  }
  if (
    weakenedTrait.incurable !== undefined &&
    typeof weakenedTrait.incurable !== "boolean"
  ) {
    throw new Error("weakened trait incurable must be a boolean");
  }
  if (
    weakenedTrait.progressive !== undefined &&
    typeof weakenedTrait.progressive !== "boolean"
  ) {
    throw new Error("weakened trait progressive must be a boolean");
  }
  if (
    weakenedTrait.concentration !== undefined &&
    typeof weakenedTrait.concentration !== "boolean"
  ) {
    throw new Error("weakened trait concentration must be a boolean");
  }
  if (
    weakenedTrait.recoveryPolicy !== undefined &&
    !isWeakenedTraitRecoveryPolicy(weakenedTrait.recoveryPolicy)
  ) {
    throw new Error("weakened trait recovery policy is invalid");
  }
}

function cloneWeakenedTrait(weakenedTrait: WeakenedTrait): WeakenedTrait {
  validateWeakenedTrait(weakenedTrait);
  return { ...weakenedTrait };
}

function cloneWeakenedTraits(
  weakenedTraits: readonly WeakenedTrait[] | undefined,
): WeakenedTrait[] | undefined {
  if (weakenedTraits === undefined) return undefined;
  if (!Array.isArray(weakenedTraits)) {
    throw new Error("weakened traits must be a list");
  }
  return weakenedTraits.map(cloneWeakenedTrait);
}

function getTemporaryModifiers(
  participant: ParticipantSessionState,
): readonly TemporaryModifier[] | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(participant, "temporaryModifiers") &&
    "temporaryModifiers" in participant
  ) {
    throw new Error("temporary modifier fields must be own properties");
  }
  return Object.prototype.hasOwnProperty.call(participant, "temporaryModifiers")
    ? participant.temporaryModifiers
    : undefined;
}

function getOnHandAssetIds(
  participant: ParticipantSessionState,
): readonly string[] | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(participant, "onHandAssetIds") &&
    "onHandAssetIds" in participant
  ) {
    throw new Error("on-hand asset fields must be own properties");
  }
  return Object.prototype.hasOwnProperty.call(participant, "onHandAssetIds")
    ? participant.onHandAssetIds
    : undefined;
}

function cloneOnHandAssetIds(
  assetIds: readonly string[] | undefined,
): string[] | undefined {
  if (assetIds === undefined) return undefined;
  if (!Array.isArray(assetIds)) {
    throw new Error("on-hand asset ids must be a list");
  }
  for (const assetId of assetIds) {
    assertNonEmpty(assetId, "on-hand asset id must not be empty");
  }
  if (new Set(assetIds).size !== assetIds.length) {
    throw new Error("on-hand asset ids must not contain duplicates");
  }
  return [...assetIds];
}

function getWeakenedTraits(
  participant: ParticipantSessionState,
): readonly WeakenedTrait[] | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(participant, "weakenedTraits") &&
    "weakenedTraits" in participant
  ) {
    throw new Error("weakened trait fields must be own properties");
  }
  return Object.prototype.hasOwnProperty.call(participant, "weakenedTraits")
    ? participant.weakenedTraits
    : undefined;
}

function getRegeneration(
  participant: ParticipantSessionState,
): RegenerationState | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(participant, "regeneration") &&
    "regeneration" in participant
  ) {
    throw new Error("regeneration fields must be own properties");
  }
  return Object.prototype.hasOwnProperty.call(participant, "regeneration")
    ? participant.regeneration
    : undefined;
}

function cloneExtraEffort(extraEffort: ExtraEffortState): ExtraEffortState {
  validateExtraEffortState(extraEffort);
  return {
    usedTurnKey: extraEffort.usedTurnKey,
    pendingFatigue: extraEffort.pendingFatigue,
    ...(extraEffort.useHeroPointForFatigue ? { useHeroPointForFatigue: true } : {}),
    ...(extraEffort.deferredResistance?.length ? {
      deferredResistance: extraEffort.deferredResistance.map(({ source, due }) => ({ source, due })),
    } : {}),
  };
}

function emptyParticipant(): ParticipantSessionState {
  return {
    conditions: [],
    damage: 0,
    fatigue: 0,
    heroPoints: 1,
    extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    temporaryModifiers: [],
  };
}

function cloneCondition(condition: ConditionInstance): ConditionInstance {
  const copy: ConditionInstance = {
    ...condition,
    components: [...condition.components],
    ...(condition.controlAfflictionResistance ? {
      controlAfflictionResistance: {
        ...condition.controlAfflictionResistance,
        descriptors: [...condition.controlAfflictionResistance.descriptors],
      },
    } : {}),
  };

  if (condition.duration !== undefined) {
    copy.duration = cloneDuration(condition.duration);
  }

  return copy;
}

function validateComplicationOccurrence(
  value: unknown,
): asserts value is ComplicationOccurrence {
  if (typeof value !== "object" || value === null) {
    throw new Error("complication occurrence must be an object");
  }
  const occurrence = value as Partial<ComplicationOccurrence>;
  const requiredFields: readonly (keyof ComplicationOccurrence)[] = [
    "id",
    "sceneId",
    "participantId",
    "complicationId",
    "complicationName",
    "complicationDescription",
    "description",
    "heroPointAwarded",
  ];
  if (
    requiredFields.some(
      (field) => !Object.prototype.hasOwnProperty.call(occurrence, field),
    )
  ) {
    throw new Error("complication occurrence fields must be own properties");
  }
  assertNonEmpty(occurrence.id, "complication occurrence id must not be empty");
  assertNonEmpty(
    occurrence.sceneId,
    "complication occurrence scene must not be empty",
  );
  assertNonEmpty(
    occurrence.participantId,
    "complication occurrence participant id must not be empty",
  );
  assertNonEmpty(
    occurrence.complicationId,
    "complication occurrence complication id must not be empty",
  );
  assertNonEmpty(
    occurrence.complicationName,
    "complication occurrence name must not be empty",
  );
  assertNonEmpty(
    occurrence.complicationDescription,
    "complication occurrence definition must not be empty",
  );
  assertNonEmpty(
    occurrence.description,
    "complication occurrence description must not be empty",
  );
  if (typeof occurrence.heroPointAwarded !== "boolean") {
    throw new Error(
      "complication occurrence hero point award status is invalid",
    );
  }
  if (occurrence.heroPointAwardReason !== undefined) {
    assertNonEmpty(
      occurrence.heroPointAwardReason,
      "complication hero point award reason must not be empty",
    );
    if (!occurrence.heroPointAwarded) {
      throw new Error("unawarded complication cannot have an award reason");
    }
  }
}

function cloneComplicationOccurrence(
  occurrence: ComplicationOccurrence,
): ComplicationOccurrence {
  validateComplicationOccurrence(occurrence);
  return { ...occurrence };
}

function cloneGmSkillAdjudications(
  adjudications: readonly GmSkillAdjudication[] | undefined,
): GmSkillAdjudication[] | undefined {
  if (adjudications === undefined) return undefined;
  if (!Array.isArray(adjudications)) {
    throw new Error("gm skill adjudications must be a list");
  }
  return adjudications.map((adj) => ({ ...adj }));
}

function cloneComplicationOccurrences(
  occurrences: readonly ComplicationOccurrence[] | undefined,
): ComplicationOccurrence[] | undefined {
  if (occurrences === undefined) return undefined;
  if (!Array.isArray(occurrences)) {
    throw new Error("complication occurrences must be a list");
  }
  const ids = new Set<string>();
  return occurrences.map((occurrence) => {
    const cloned = cloneComplicationOccurrence(occurrence);
    if (ids.has(cloned.id)) {
      throw new Error("complication occurrence id must be unique");
    }
    ids.add(cloned.id);
    return cloned;
  });
}

function validateHeroPointGrantOccurrence(
  value: unknown,
): asserts value is HeroPointGrantOccurrence {
  if (typeof value !== "object" || value === null) {
    throw new Error("hero point grant occurrence must be an object");
  }
  const occurrence = value as Partial<HeroPointGrantOccurrence>;
  assertNonEmpty(
    occurrence.id,
    "hero point grant occurrence id must not be empty",
  );
  assertNonEmpty(
    occurrence.participantId,
    "hero point grant occurrence participant id must not be empty",
  );
  if (
    !HERO_POINT_GRANT_SOURCES.includes(
      occurrence.source as HeroPointGrantSource,
    )
  ) {
    throw new Error("hero point source is invalid");
  }
  assertNonEmpty(
    occurrence.reason,
    "hero point award reason must not be empty",
  );
}

function cloneHeroPointGrantOccurrences(
  occurrences: readonly HeroPointGrantOccurrence[] | undefined,
): HeroPointGrantOccurrence[] | undefined {
  if (occurrences === undefined) return undefined;
  if (!Array.isArray(occurrences)) {
    throw new Error("hero point grant occurrences must be a list");
  }
  const ids = new Set<string>();
  return occurrences.map((occurrence) => {
    validateHeroPointGrantOccurrence(occurrence);
    if (ids.has(occurrence.id)) {
      throw new Error("hero point grant occurrence id must be unique");
    }
    ids.add(occurrence.id);
    return { ...occurrence };
  });
}

function areComplicationOccurrencesEqual(
  left: ComplicationOccurrence,
  right: ComplicationOccurrence,
): boolean {
  return (
    left.id === right.id &&
    left.sceneId === right.sceneId &&
    left.participantId === right.participantId &&
    left.complicationId === right.complicationId &&
    left.complicationName === right.complicationName &&
    left.complicationDescription === right.complicationDescription &&
    left.description === right.description
  );
}

type ExtraEffortFatigueConditionId = "fatigado" | "exausto" | "incapacitado";

function nextExtraEffortFatigueConditionId(
  participantId: string,
  conditionId: ExtraEffortFatigueConditionId,
  conditions: readonly ConditionInstance[],
): string {
  const prefix = `extra-effort-fatigue:${participantId}:${conditionId}:`;
  let sequence = 1;
  while (
    conditions.some((condition) => condition.id === `${prefix}${sequence}`)
  ) {
    sequence += 1;
  }
  return `${prefix}${sequence}`;
}

function createExtraEffortFatigueCondition(
  participantId: string,
  conditionId: ExtraEffortFatigueConditionId,
  conditions: readonly ConditionInstance[],
): ConditionInstance {
  const labels: Record<ExtraEffortFatigueConditionId, string> = {
    fatigado: "Fatigado",
    exausto: "Exausto",
    incapacitado: "Incapacitado",
  };
  return {
    id: nextExtraEffortFatigueConditionId(
      participantId,
      conditionId,
      conditions,
    ),
    participantId,
    conditionId,
    label: labels[conditionId],
    components: ["condition"],
    source: "extra-effort",
  };
}

function applyExtraEffortFatigueConditions(
  conditions: readonly ConditionInstance[],
  participantId: string,
  pendingFatigue: number,
): ConditionInstance[] {
  let nextConditions = conditions.map(cloneCondition);

  for (let index = 0; index < pendingFatigue; index += 1) {
    if (
      nextConditions.some((condition) =>
        isIncapacitatingCondition(condition.conditionId),
      )
    ) {
      break;
    }

    const nextConditionId: ExtraEffortFatigueConditionId = nextConditions.some(
      (condition) => isExhaustedCondition(condition.conditionId),
    )
      ? "incapacitado"
      : nextConditions.some((condition) =>
            isFatiguedCondition(condition.conditionId),
          )
        ? "exausto"
        : "fatigado";
    const firstFatigueIndex = nextConditions.findIndex(
      (condition) =>
        isFatiguedCondition(condition.conditionId) ||
        isExhaustedCondition(condition.conditionId),
    );
    const withoutFatigue = nextConditions.filter(
      (condition) =>
        !isFatiguedCondition(condition.conditionId) &&
        !isExhaustedCondition(condition.conditionId),
    );
    const replacement = createExtraEffortFatigueCondition(
      participantId,
      nextConditionId,
      withoutFatigue,
    );
    withoutFatigue.splice(
      firstFatigueIndex === -1 ? withoutFatigue.length : firstFatigueIndex,
      0,
      replacement,
    );
    nextConditions = withoutFatigue;
  }

  return nextConditions;
}

function advanceConditionList(
  conditions: readonly ConditionInstance[],
  source?: string,
): ConditionInstance[] {
  return conditions.flatMap((condition) => {
    if (source !== undefined && condition.source !== source) {
      return [cloneCondition(condition)];
    }
    const duration = advanceDuration(condition.duration);
    if (!duration.keep) return [];
    return [
      {
        ...cloneCondition(condition),
        ...(duration.duration === undefined
          ? {}
          : { duration: duration.duration }),
      },
    ];
  });
}

function advanceTurnDuration(
  duration: ConditionDuration | undefined,
  participantId: string,
  endedParticipantId: string,
) {
  if (duration === undefined) return { keep: true as const, duration };
  validateConditionDuration(duration);
  if (duration.kind !== "turns" ||
      (duration.anchorParticipantId ?? participantId) !== endedParticipantId) {
    return { keep: true as const, duration: cloneDuration(duration) };
  }
  if (duration.remaining <= 1) {
    return { keep: false as const };
  }
  return {
    keep: true as const,
    duration: { ...duration, remaining: duration.remaining - 1 },
  };
}

function advanceTurnConditionList(
  conditions: readonly ConditionInstance[],
  endedParticipantId: string,
): ConditionInstance[] {
  return conditions.flatMap((condition) => {
    const duration = advanceTurnDuration(
      condition.duration,
      condition.participantId,
      endedParticipantId,
    );
    if (!duration.keep) return [];
    return [
      {
        ...cloneCondition(condition),
        ...(duration.duration === undefined
          ? {}
          : { duration: duration.duration }),
      },
    ];
  });
}

function advanceTemporaryModifierList(
  modifiers: readonly TemporaryModifier[],
): TemporaryModifier[] {
  return modifiers.flatMap((modifier) => {
    const duration = advanceDuration(modifier.duration);
    if (!duration.keep) return [];
    return [
      {
        ...cloneTemporaryModifier(modifier),
        ...(duration.duration === undefined
          ? {}
          : { duration: duration.duration }),
      },
    ];
  });
}

function recoverWeakenedTraitList(
  weakenedTraits: readonly WeakenedTrait[],
  endedParticipantId: string,
  isInanimateObject: boolean,
): WeakenedTrait[] {
  const recoveredTraitIds = new Set<string>();

  return weakenedTraits.flatMap((weakenedTrait) => {
    const cloned = cloneWeakenedTrait(weakenedTrait);
    if (cloned.participantId !== endedParticipantId) return [cloned];
    if (cloned.recoveryPolicy === "manual") return [cloned];
    if (cloned.progressive) return [cloned];
    const normalizedTraitId =
      getAbilityIdFromTraitId(cloned.traitId) ??
      normalizeDescriptor(cloned.traitId);
    // Objects require repair even when an older record omitted the policy.
    if (isInanimateObject && normalizedTraitId === "toughness") return [cloned];
    if (recoveredTraitIds.has(normalizedTraitId)) return [cloned];

    recoveredTraitIds.add(normalizedTraitId);
    if (cloned.points <= 1) return [];
    return [{ ...cloned, points: cloned.points - 1 }];
  });
}

function expireConditionList(
  conditions: readonly ConditionInstance[],
  kind: "scene" | "until-recovery",
): ConditionInstance[] {
  return conditions.flatMap((condition) =>
    expiresForCycle(condition.duration, kind)
      ? []
      : [cloneCondition(condition)],
  );
}

function expireTemporaryModifierList(
  modifiers: readonly TemporaryModifier[],
  kind: "scene" | "until-recovery",
): TemporaryModifier[] {
  return modifiers.flatMap((modifier) =>
    expiresForCycle(modifier.duration, kind)
      ? []
      : [cloneTemporaryModifier(modifier)],
  );
}

function validateConstructBasePair(input: Pick<ParticipantSessionState, "constructBasePair" | "kind" | "noStamina" | "absentAbilities">): void {
  if (input.constructBasePair === undefined) return;
  const allowed = input.constructBasePair === "intellect-presence" ? ["VIG", "INT", "PRE"]
    : input.constructBasePair === "strength-agility" ? ["FOR", "VIG", "AGI"] : [];
  if (input.kind !== "character" || input.noStamina !== true ||
      !input.absentAbilities?.includes("VIG") || !input.absentAbilities.every((id) => allowed.includes(id))) {
    throw new Error("invalid construct base pair for registered absent abilities");
  }
}

function cloneParticipant(
  participant: ParticipantSessionState,
): ParticipantSessionState {
  if (participant.kind !== undefined) {
    validateSessionParticipantKind(participant.kind);
  }
  if ((participant.activePersonalSize !== undefined || participant.activeEnhancedTraits !== undefined || participant.activePersonalForm !== undefined || participant.activeDeflect !== undefined || participant.luckBestowReceipt !== undefined || participant.lastInsubstantialSwitchRound !== undefined) && participant.kind !== "character")
    throw new Error("active size is valid only for a character participant");
  if (participant.lastInsubstantialSwitchRound !== undefined &&
      (!Number.isSafeInteger(participant.lastInsubstantialSwitchRound) || participant.lastInsubstantialSwitchRound < 1))
    throw new Error("invalid insubstantial switch round");
  const heroPoints =
    participant.heroPoints === undefined ? 1 : participant.heroPoints;
  if (!Number.isInteger(heroPoints) || heroPoints < 0) {
    throw new Error("hero points must be a non-negative integer");
  }

  const extraEffort =
    participant.extraEffort === undefined
      ? { usedTurnKey: null, pendingFatigue: 0 }
      : cloneExtraEffort(participant.extraEffort);
  const temporaryModifiers = cloneTemporaryModifiers(
    getTemporaryModifiers(participant),
  );
  const onHandAssetIds = cloneOnHandAssetIds(getOnHandAssetIds(participant));
  const weakenedTraits = cloneWeakenedTraits(getWeakenedTraits(participant));
  const regeneration = cloneRegenerationState(getRegeneration(participant));
  const baseAbilityRanks = cloneBaseAbilityRankSnapshot(
    participant.baseAbilityRanks,
  );
  const absentAbilities = cloneAbsentAbilityIds(participant.absentAbilities);
  validateConstructBasePair({ ...participant, absentAbilities });
  const equipmentAssets = cloneEquipmentAssets(getEquipmentAssets(participant));
  const heroPointGrants = cloneHeroPointGrantOccurrences(
    participant.heroPointGrants,
  );
  const objectProfile = cloneInanimateObjectProfile(
    getObjectProfile(participant),
  );
  const objectDamageState = cloneInanimateObjectDamageState(
    getObjectDamageState(participant),
  );
  if (
    !Object.prototype.hasOwnProperty.call(participant, "noStamina") &&
    "noStamina" in participant
  ) {
    throw new Error("noStamina fields must be own properties");
  }
  if (
    participant.noStamina !== undefined &&
    typeof participant.noStamina !== "boolean"
  ) {
    throw new Error("noStamina must be a boolean");
  }
  if (objectProfile !== undefined && participant.kind !== "object") {
    throw new Error("object profile is valid only for object participants");
  }
  if (objectDamageState !== undefined && participant.kind !== "object") {
    throw new Error(
      "object damage state is valid only for object participants",
    );
  }

  return {
    ...participant,
    ...(participant.luckBestowReceipt === undefined ? {} : { luckBestowReceipt: cloneLuckBestowReceipt(participant.luckBestowReceipt) }),
    ...(participant.variableConfiguredAt === undefined ? {} : { variableConfiguredAt: { ...participant.variableConfiguredAt } }),
    ...(participant.activeSensoryDefense === undefined ? {} : { activeSensoryDefense: { ...participant.activeSensoryDefense } }),
    ...(participant.activeDeflect === undefined ? {} : { activeDeflect: cloneActiveDeflect(participant.activeDeflect) }),
    ...(participant.activePersonalForm === undefined ? {} : { activePersonalForm: cloneActivePersonalForm(participant.activePersonalForm) }),
    ...(participant.activePersonalSize === undefined ? {} : { activePersonalSize: clonePersonalSizeSnapshot(participant.activePersonalSize) }),
    ...(participant.activeEnhancedTraits === undefined ? {} : { activeEnhancedTraits: cloneEnhancedTraitSources(participant.activeEnhancedTraits) }),
    ...(participant.favoredEnvironmentStance ? { favoredEnvironmentStance: { ...participant.favoredEnvironmentStance } } : {}),
    conditions: participant.conditions.map(cloneCondition),
    heroPoints,
    extraEffort,
    temporaryModifiers,
    ...(onHandAssetIds === undefined ? {} : { onHandAssetIds }),
    ...(baseAbilityRanks === undefined ? {} : { baseAbilityRanks }),
    ...(absentAbilities === undefined ? {} : { absentAbilities }),
    ...(equipmentAssets === undefined ? {} : { equipmentAssets }),
    ...(equipmentAssets !== undefined && Object.hasOwn(participant, "equipmentBudgetVerified") &&
      participant.equipmentBudgetVerified === true ? { equipmentBudgetVerified: true as const } : {}),
    ...(Array.isArray(participant.verifiedAlternateEquipmentGroupIds)
      ? { verifiedAlternateEquipmentGroupIds: [...participant.verifiedAlternateEquipmentGroupIds] } : {}),
    ...(heroPointGrants === undefined ? {} : { heroPointGrants }),
    ...(weakenedTraits === undefined ? {} : { weakenedTraits }),
    ...(regeneration === undefined ? {} : { regeneration }),
    ...(objectProfile === undefined ? {} : { objectProfile }),
    ...(objectDamageState === undefined ? {} : { objectDamageState }),
  };
}

function withParticipant(
  state: SessionState,
  participantId: string,
  participant: ParticipantSessionState,
): SessionState {
  return withParticipantsAndEquipmentLifecycle(
    state,
    { ...state.participants, [participantId]: participant },
    state.equipmentLifecycle,
    state.complicationOccurrences,
    state.gmSkillAdjudications,
    state.heroPointAdjudications,
    state.constructDamageHistory,
    state.demoralizeHistory,
  );
}

function withDeferredFatigueApplied(
  participant: ParticipantSessionState,
  participantId: string,
  remaining: readonly DeferredResistanceFatigue[],
  applied: number,
): ParticipantSessionState {
  const extraEffort = { ...participant.extraEffort };
  if (remaining.length > 0) extraEffort.deferredResistance = remaining;
  else delete extraEffort.deferredResistance;
  return {
    ...participant,
    extraEffort,
    fatigue: participant.fatigue + applied,
    conditions: applied > 0
      ? applyExtraEffortFatigueConditions(participant.conditions, participantId, applied)
      : participant.conditions,
  };
}

/** Called only after a control-ending transition has committed its final state. */
export function settleDeferredResistanceFatigue(
  state: SessionState,
  participantId?: string,
): SessionState {
  let participants = state.participants;
  for (const [id, participant] of Object.entries(state.participants)) {
    if (participantId !== undefined && id !== participantId) continue;
    const ledger = participant.extraEffort.deferredResistance;
    if (!ledger?.length) continue;
    const effect = releaseDeferredResistanceFatigue(ledger, participant.conditions);
    if (effect.applied > 0) {
      participants = {
        ...participants,
        [id]: withDeferredFatigueApplied(participant, id, effect.remaining, effect.applied),
      };
    }
  }
  return participants === state.participants ? state : { ...state, participants };
}

export function startExtraEffortResistanceFatigue(
  state: SessionState,
  participantId: string,
  chooseRecovery: boolean,
): { state: SessionState; applied: number; recovered: number } {
  const participant = state.participants[participantId];
  const ledger = participant?.extraEffort.deferredResistance;
  if (!ledger?.length) return { state, applied: 0, recovered: 0 };
  const result = startDeferredResistanceFatigue(ledger, participant.conditions, chooseRecovery);
  return {
    state: withParticipant(state, participantId, withDeferredFatigueApplied(
      participant, participantId, result.remaining, result.applied,
    )),
    applied: result.applied,
    recovered: result.recovered,
  };
}

function hasOwnParticipant(
  state: SessionState,
  participantId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(
    state.participants,
    participantId,
  );
}

function hasTemporaryModifierId(
  state: SessionState,
  modifierId: string,
): boolean {
  return Object.values(state.participants).some((participant) =>
    cloneTemporaryModifiers(getTemporaryModifiers(participant)).some(
      (modifier) => modifier.id === modifierId,
    ),
  );
}

function hasConditionInstanceId(state: SessionState, conditionId: string) {
  return Object.values(state.participants).some((participant) =>
    participant.conditions.some((condition) => condition.id === conditionId),
  );
}

export function createSessionState(): SessionState {
  return { participants: {} };
}

export function getEquipmentLifecycleState(
  state: SessionState,
  participantId: string,
): EquipmentLifecycleState {
  assertNonEmpty(participantId, "participant id must not be empty");
  const lifecycle = cloneEquipmentLifecycleMap(state.equipmentLifecycle);
  return lifecycle?.[participantId] ?? createEquipmentLifecycleState();
}

function expireEquipmentLifecycleJuryRigs(
  state: SessionState,
): Record<string, EquipmentLifecycleState> | undefined {
  const lifecycle = cloneEquipmentLifecycleMap(state.equipmentLifecycle);
  if (lifecycle === undefined) return undefined;

  const nextLifecycle: Record<string, EquipmentLifecycleState> = {};
  for (const [participantId, current] of Object.entries(lifecycle)) {
    const participant = state.participants[participantId];
    if (participant === undefined) {
      throw new Error("equipment lifecycle participant must exist");
    }
    const assets = cloneEquipmentAssets(getEquipmentAssets(participant)) ?? [];
    let nextState = current;
    for (const entry of current.entries) {
      if (entry.juryRigged?.status !== "active") continue;
      nextState = applyEquipmentLifecycleEvent(nextState, assets, {
        type: "expire-jury-rigged-equipment",
        participantId,
        assetId: entry.assetId,
        source: "scene-end",
      }).state;
    }
    nextLifecycle[participantId] = nextState;
  }
  return nextLifecycle;
}

export function getWeakenedTraitPoints(
  state: SessionState,
  participantId: string,
  traitId: string,
): number {
  assertNonEmpty(participantId, "participant id must not be empty");
  assertNonEmpty(traitId, "trait id must not be empty");
  const participant = hasOwnParticipant(state, participantId)
    ? state.participants[participantId]
    : undefined;
  if (participant === undefined) return 0;

  const normalizedTraitId =
    getAbilityIdFromTraitId(traitId) ?? normalizeDescriptor(traitId);
  return (cloneWeakenedTraits(getWeakenedTraits(participant)) ?? [])
    .filter((weakenedTrait) => {
      const weakenedTraitId =
        getAbilityIdFromTraitId(weakenedTrait.traitId) ??
        normalizeDescriptor(weakenedTrait.traitId);
      return weakenedTraitId === normalizedTraitId;
    })
    .reduce((total, weakenedTrait) => total + weakenedTrait.points, 0);
}

export function getSessionParticipantKind(
  state: SessionState,
  participantId: string,
): SessionParticipantKind {
  assertNonEmpty(participantId, "participant id must not be empty");
  return state.participants[participantId]?.kind ?? "character";
}

export function advanceConditionDurations(
  state: SessionState,
  source?: string,
): SessionState {
  const participants: Record<string, ParticipantSessionState> = {};

  for (const [participantId, participant] of Object.entries(
    state.participants,
  )) {
    const nextParticipant = cloneParticipant(participant);
    nextParticipant.conditions = advanceConditionList(
      nextParticipant.conditions,
      source,
    );
    participants[participantId] = nextParticipant;
  }

  return settleDeferredResistanceFatigue(withParticipantsAndEquipmentLifecycle(
    state,
    participants,
    state.equipmentLifecycle,
    state.complicationOccurrences,
    state.gmSkillAdjudications,
    state.heroPointAdjudications,
    state.constructDamageHistory,
    state.demoralizeHistory,
  ));
}

export function advanceSessionDurations(state: SessionState): SessionState {
  const participants: Record<string, ParticipantSessionState> = {};

  for (const [participantId, participant] of Object.entries(
    state.participants,
  )) {
    const nextParticipant = cloneParticipant(participant);
    nextParticipant.conditions = advanceConditionList(
      nextParticipant.conditions,
    );
    nextParticipant.temporaryModifiers = advanceTemporaryModifierList(
      nextParticipant.temporaryModifiers,
    );
    participants[participantId] = nextParticipant;
  }

  return settleDeferredResistanceFatigue(withParticipantsAndEquipmentLifecycle(
    state,
    participants,
    state.equipmentLifecycle,
    state.complicationOccurrences,
    state.gmSkillAdjudications,
    state.heroPointAdjudications,
    state.constructDamageHistory,
    state.demoralizeHistory,
  ));
}

function updateHeroicFeatDuration(
  entries: readonly HeroPointAdjudication[] | undefined,
  endedParticipantId: string | null,
): readonly HeroPointAdjudication[] | undefined {
  return entries?.map((entry) => {
    const decision = entry.decision;
    const feat = decision?.feat;
    if (
      !decision ||
      !feat ||
      feat.turnsRemaining < 1 ||
      (endedParticipantId !== null &&
        entry.participantId !== endedParticipantId)
    )
      return entry;

    return {
      ...entry,
      decision: {
        ...decision,
        feat: {
          ...feat,
          turnsRemaining:
            endedParticipantId === null ? 0 : feat.turnsRemaining - 1,
        },
      },
    };
  });
}

export function advanceSessionTurnDurations(
  state: SessionState,
  endedParticipantId: string,
): SessionState {
  assertNonEmpty(endedParticipantId, "ended participant id must not be empty");
  const participants: Record<string, ParticipantSessionState> = {};

  for (const [participantId, participant] of Object.entries(
    state.participants,
  )) {
    const nextParticipant = cloneParticipant(participant);
    nextParticipant.conditions = advanceTurnConditionList(
      nextParticipant.conditions,
      endedParticipantId,
    );
    nextParticipant.temporaryModifiers = nextParticipant.temporaryModifiers.flatMap((modifier) => {
      const advanced = advanceTurnDuration(modifier.duration, modifier.participantId, endedParticipantId);
      if (!advanced.keep) return [];
      return [{ ...modifier, ...(advanced.duration === undefined ? {} : { duration: advanced.duration }) }];
    });
    const weakenedTraits = getWeakenedTraits(nextParticipant);
    if (weakenedTraits !== undefined) {
      nextParticipant.weakenedTraits = recoverWeakenedTraitList(
        weakenedTraits,
        endedParticipantId,
        nextParticipant.kind === "object",
      );
    }
    participants[participantId] = nextParticipant;
  }

  return settleDeferredResistanceFatigue(withParticipantsAndEquipmentLifecycle(
    state,
    participants,
    state.equipmentLifecycle,
    state.complicationOccurrences,
    state.gmSkillAdjudications,
    updateHeroicFeatDuration(state.heroPointAdjudications, endedParticipantId),
    state.constructDamageHistory,
    state.demoralizeHistory,
  ));
}

/** Expire only scene-bound equipment, leaving initiative and other state intact. */
export function expireSceneEquipment(state: SessionState): SessionState {
  let changed = false;
  const participants = Object.fromEntries(Object.entries(state.participants).map(([id, row]) => {
    const expired = new Set(getOnHandAssetIds(row) ?? []);
    if (!expired.size) return [id, row];
    changed = true;
    const gear = row.sessionEquipment ? { ...row.sessionEquipment } : undefined;
    if (gear) {
      if (gear.readyWeaponIds) gear.readyWeaponIds = gear.readyWeaponIds.filter((assetId) => !expired.has(assetId));
      if (gear.stowedWeaponIds) gear.stowedWeaponIds = gear.stowedWeaponIds.filter((assetId) => !expired.has(assetId));
      if (gear.equippedArmorId && expired.has(gear.equippedArmorId)) delete gear.equippedArmorId;
      if (gear.equippedShieldId && expired.has(gear.equippedShieldId)) delete gear.equippedShieldId;
      if (gear.readyRepairToolId && expired.has(gear.readyRepairToolId)) delete gear.readyRepairToolId;
      if (gear.alternateChoices) gear.alternateChoices = gear.alternateChoices.map((entry) => {
        if (!entry.activeAssetId || !expired.has(entry.activeAssetId)) return entry;
        const { activeAssetId: _expired, ...retained } = entry;
        return retained;
      });
    }
    return [id, { ...row, onHandAssetIds: [], ...(gear ? { sessionEquipment: gear } : {}) }];
  }));
  const hasActiveRepairs = Object.values(state.equipmentLifecycle ?? {}).some(({ entries }) =>
    entries.some((entry) => entry.juryRigged?.status === "active"));
  const hasDeviceLoans = !!state.deviceProtectionLoans?.length;
  if (!changed && !hasActiveRepairs && !hasDeviceLoans) return state;
  return {
    ...state,
    participants,
    ...(hasActiveRepairs ? { equipmentLifecycle: expireEquipmentLifecycleJuryRigs(state) } : {}),
    ...(hasDeviceLoans ? { deviceProtectionLoans: [] } : {}),
  };
}

export function endSessionScene(state: SessionState): SessionState {
  state = expireSceneEquipment(state);
  const participants: Record<string, ParticipantSessionState> = {};

  for (const [participantId, participant] of Object.entries(
    state.participants,
  )) {
    const nextParticipant = cloneParticipant(participant);
    delete nextParticipant.favoredEnvironmentStance;
    nextParticipant.conditions = expireConditionList(
      nextParticipant.conditions,
      "scene",
    );
    nextParticipant.temporaryModifiers = expireTemporaryModifierList(
      nextParticipant.temporaryModifiers,
      "scene",
    );
    participants[participantId] = nextParticipant;
  }

  return settleDeferredResistanceFatigue(withParticipantsAndEquipmentLifecycle(
    clearFortuneScene(state),
    participants,
    state.equipmentLifecycle,
    state.complicationOccurrences,
    state.gmSkillAdjudications,
    updateHeroicFeatDuration(state.heroPointAdjudications, null),
    state.constructDamageHistory,
    state.demoralizeHistory,
  ));
}

export function recoverSessionState(state: SessionState): SessionState {
  const participants: Record<string, ParticipantSessionState> = {};

  for (const [participantId, participant] of Object.entries(
    state.participants,
  )) {
    const nextParticipant = cloneParticipant(participant);
    nextParticipant.conditions = expireConditionList(
      nextParticipant.conditions,
      "until-recovery",
    );
    nextParticipant.temporaryModifiers = expireTemporaryModifierList(
      nextParticipant.temporaryModifiers,
      "until-recovery",
    );
    participants[participantId] = nextParticipant;
  }

  return settleDeferredResistanceFatigue(withParticipantsAndEquipmentLifecycle(
    state,
    participants,
    state.equipmentLifecycle,
    state.complicationOccurrences,
    state.gmSkillAdjudications,
    state.heroPointAdjudications,
    state.constructDamageHistory,
    state.demoralizeHistory,
  ));
}

export function recoverSessionFatigue(
  state: SessionState,
  request: SessionRestRecoveryRequest,
): SessionState {
  if (typeof request !== "object" || request === null) {
    throw new Error("session rest recovery request must be an object");
  }
  assertNonEmpty(
    request.participantId,
    "rest participant id must not be empty",
  );
  if (!Number.isFinite(request.hours) || request.hours < 0) {
    throw new Error("rest hours must be a finite non-negative number");
  }
  if (typeof request.comfortable !== "boolean") {
    throw new Error("rest comfort must be boolean");
  }
  if (request.hours < 1 || !request.comfortable) return state;

  const participant = hasOwnParticipant(state, request.participantId)
    ? state.participants[request.participantId]
    : undefined;
  if (participant === undefined) return state;

  const nextParticipant = cloneParticipant(participant);
  nextParticipant.conditions = nextParticipant.conditions.filter(
    (condition) =>
      !isFatiguedCondition(condition.conditionId) &&
      !isExhaustedCondition(condition.conditionId),
  );
  if (nextParticipant.conditions.length === participant.conditions.length) {
    return state;
  }

  return withParticipant(state, request.participantId, nextParticipant);
}

function applyEquipmentLifecycleSessionEvent(
  state: SessionState,
  event: EquipmentLifecycleEvent,
): { state: SessionState; changed: boolean } {
  assertNonEmpty(event.participantId, "participant id must not be empty");
  const participant = hasOwnParticipant(state, event.participantId)
    ? state.participants[event.participantId]
    : undefined;
  if (participant === undefined) {
    throw new Error("participant must exist");
  }
  const assets = cloneEquipmentAssets(getEquipmentAssets(participant)) ?? [];
  const current = getEquipmentLifecycleState(state, event.participantId);
  const applied = applyEquipmentLifecycleEvent(current, assets, event);
  return {
    state: withEquipmentLifecycle(state, event.participantId, applied.state),
    changed: applied.changed,
  };
}

export function applySessionEvent(
  state: SessionState,
  event: SessionEvent,
  context?: { replacingAfflictionConditions?: boolean },
): { state: SessionState; changed: boolean } {
  const result = applySessionEventTransition(state, event);
  let next = result.state;
  if (result.changed) {
    if (event.type === "remove-condition" && !context?.replacingAfflictionConditions) {
      next = settleDeferredResistanceFatigue(next, event.participantId);
    }
    if (event.type === "record-damage") {
      next = appendConstructDamageMilestone(
        next,
        event.participantId,
        "damage",
      );
    }
    if (
      event.type === "apply-condition" &&
      event.condition.source === "damage-resistance"
    ) {
      next = appendConstructDamageMilestone(
        next,
        event.condition.participantId,
        "damage",
      );
    }
    if (
      event.type === "apply-temporary-modifier" &&
      event.modifier.source === "damage-resistance"
    ) {
      next = appendConstructDamageMilestone(
        next,
        event.modifier.participantId,
        "damage",
      );
    }
    if (event.type === "repair-construct") {
      next = appendConstructDamageMilestone(
        next,
        event.participantId,
        "repair",
      );
    }
  }
  if (
    event.type === "register-participant" &&
    event.kind === "character" &&
    event.protectionEffects?.length &&
    !next.participants[event.participantId]?.protectionEffects
  ) {
    next = withParticipant(next, event.participantId, {
      ...next.participants[event.participantId],
      protectionEffects: event.protectionEffects.map((effect) => ({
        ...effect,
        status: "inactive",
      })),
    });
  }
  if (event.type === "register-participant" && event.kind === "character" &&
    event.movementEffects !== undefined && next.participants[event.participantId]?.movementEffects === undefined) {
    next = withParticipant(next, event.participantId, {
      ...next.participants[event.participantId],
      movementEffects: event.movementEffects.map((effect) => ({ ...effect })),
    });
  }
  next = reconcileSessionMovement(interruptUnavailableProtection(next));
  return { state: next, changed: result.changed || next !== result.state };
}

function applySessionEventTransition(
  state: SessionState,
  event: SessionEvent,
): { state: SessionState; changed: boolean } {
  switch (event.type) {
    case "register-participant": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      validateSessionParticipantKind(event.kind);
      const { proneFighting, moveByAction } = event;
      for (const flag of [proneFighting, moveByAction]) {
        if (flag !== undefined && (flag !== true || event.kind !== "character"))
          throw new Error("Combat advantages are valid only for character participants.");
      }
      const requestedBaseAbilityRanks = cloneBaseAbilityRankSnapshot(
        event.baseAbilityRanks,
      );
      const requestedAbsentAbilities = cloneAbsentAbilityIds(
        event.absentAbilities,
      );
      const requestedRegeneration = cloneRegenerationProfile(
        event.regeneration,
      );
      const requestedEquipmentAssets = cloneEquipmentAssets(
        event.equipmentAssets,
      );
      const equipmentBudgetVerified = requestedEquipmentAssets !== undefined &&
        Object.hasOwn(event, "equipmentBudgetVerified") && event.equipmentBudgetVerified === true;
      const verifiedGroupIds = requestedEquipmentAssets && Array.isArray(event.verifiedAlternateEquipmentGroupIds)
        ? [...new Set(event.verifiedAlternateEquipmentGroupIds.filter(
          (id) => typeof id === "string" && requestedEquipmentAssets.some((asset) => asset.alternateEquipment?.groupId === id),
        ))] : [];
      if (
        !Object.prototype.hasOwnProperty.call(event, "objectProfile") &&
        "objectProfile" in event
      ) {
        throw new Error("object profile fields must be own properties");
      }
      const existingParticipant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      let requestedObjectProfile: ParticipantSessionState["objectProfile"];
      try {
        requestedObjectProfile = cloneInanimateObjectProfile(
          event.objectProfile,
        );
      } catch (error) {
        if (
          existingParticipant?.objectProfile !== undefined &&
          event.objectProfile !== undefined &&
          !areObjectProfilesEqual(
            existingParticipant.objectProfile,
            event.objectProfile,
          )
        ) {
          throw new Error("object profile cannot change");
        }
        throw error;
      }
      if (requestedObjectProfile !== undefined && event.kind !== "object") {
        throw new Error("object profile is valid only for object participants");
      }
      if (
        !Object.prototype.hasOwnProperty.call(event, "noStamina") &&
        "noStamina" in event
      ) {
        throw new Error("noStamina fields must be own properties");
      }
      if (
        Object.prototype.hasOwnProperty.call(event, "noStamina") &&
        typeof event.noStamina !== "boolean"
      ) {
        throw new Error("noStamina must be a boolean");
      }
      if (event.noStamina === true && event.kind !== "character") {
        throw new Error("noStamina is valid only for character participants");
      }
      const requestedNoStamina = event.noStamina;
      const constructBasePair = event.constructBasePair;
      validateConstructBasePair({ ...event, absentAbilities: requestedAbsentAbilities });
      const participant = existingParticipant
        ? cloneParticipant(existingParticipant)
        : emptyParticipant();
      if (participant.kind !== undefined && participant.kind !== event.kind) {
        throw new Error("participant kind cannot change");
      }
      if (
        participant.baseAbilityRanks !== undefined &&
        requestedBaseAbilityRanks !== undefined &&
        !areBaseAbilityRankSnapshotsEqual(
          participant.baseAbilityRanks,
          requestedBaseAbilityRanks,
        )
      ) {
        throw new Error("base ability ranks cannot change");
      }
      if (
        participant.absentAbilities !== undefined &&
        requestedAbsentAbilities !== undefined &&
        !areAbsentAbilityIdsEqual(
          participant.absentAbilities,
          requestedAbsentAbilities,
        )
      ) {
        throw new Error("absent abilities cannot change");
      }
      if (
        participant.regeneration !== undefined &&
        requestedRegeneration !== undefined &&
        (participant.regeneration.powerId !== requestedRegeneration.powerId ||
          participant.regeneration.effectId !==
            requestedRegeneration.effectId ||
          participant.regeneration.rank !== requestedRegeneration.rank ||
          participant.regeneration.persistent !==
            requestedRegeneration.persistent ||
          participant.regeneration.source !== requestedRegeneration.source)
      ) {
        throw new Error("regeneration profile cannot change");
      }
      if (
        participant.equipmentAssets !== undefined &&
        requestedEquipmentAssets !== undefined &&
        !areEquipmentAssetSnapshotsEqual(
          participant.equipmentAssets,
          requestedEquipmentAssets,
        )
      ) {
        throw new Error("equipment asset snapshot cannot change");
      }
      if (
        participant.noStamina !== undefined &&
        requestedNoStamina !== undefined &&
        participant.noStamina !== requestedNoStamina
      ) {
        throw new Error("noStamina cannot change");
      }
      if (
        participant.objectProfile !== undefined &&
        requestedObjectProfile !== undefined &&
        !areObjectProfilesEqual(
          participant.objectProfile,
          requestedObjectProfile,
        )
      ) {
        throw new Error("object profile cannot change");
      }
      if (constructBasePair !== undefined && participant.constructBasePair !== undefined &&
          constructBasePair !== participant.constructBasePair) {
        throw new Error("construct base pair cannot change");
      }
      const shouldBackfillConstructBasePair = participant.constructBasePair === undefined && constructBasePair !== undefined;
      if (participant.kind === event.kind) {
        const shouldBackfillBaseAbilityRanks =
          participant.baseAbilityRanks === undefined &&
          requestedBaseAbilityRanks !== undefined;
        const shouldBackfillAbsentAbilities =
          participant.absentAbilities === undefined &&
          requestedAbsentAbilities !== undefined;
        const shouldBackfillRegeneration =
          participant.regeneration === undefined &&
          requestedRegeneration !== undefined;
        const shouldBackfillEquipmentAssets =
          participant.equipmentAssets === undefined &&
          requestedEquipmentAssets !== undefined;
        const shouldBackfillNoStamina =
          participant.noStamina === undefined &&
          requestedNoStamina !== undefined;
        const shouldBackfillObjectProfile =
          participant.objectProfile === undefined &&
          requestedObjectProfile !== undefined;
        const shouldBackfillObjectDamageState =
          event.kind === "object" &&
          participant.objectDamageState === undefined &&
          (requestedObjectProfile !== undefined ||
            participant.objectProfile !== undefined);
        const shouldBackfillMoveBy = participant.moveByAction === undefined && moveByAction === true;
        const shouldBackfillProneFighting = participant.proneFighting === undefined && proneFighting === true;
        if (
          shouldBackfillProneFighting ||
          shouldBackfillMoveBy ||
          shouldBackfillBaseAbilityRanks ||
          shouldBackfillAbsentAbilities ||
          shouldBackfillRegeneration ||
          shouldBackfillEquipmentAssets ||
          shouldBackfillNoStamina ||
          shouldBackfillConstructBasePair ||
          shouldBackfillObjectProfile ||
          shouldBackfillObjectDamageState
        ) {
          return {
            state: withParticipant(state, event.participantId, {
              ...participant,
              ...(shouldBackfillConstructBasePair ? { constructBasePair } : {}),
              ...(shouldBackfillProneFighting ? { proneFighting } : {}),
              ...(shouldBackfillMoveBy ? { moveByAction } : {}),
              ...(shouldBackfillBaseAbilityRanks
                ? { baseAbilityRanks: requestedBaseAbilityRanks }
                : {}),
              ...(shouldBackfillAbsentAbilities
                ? { absentAbilities: requestedAbsentAbilities }
                : {}),
              ...(shouldBackfillRegeneration
                ? {
                    regeneration: createRegenerationState(
                      requestedRegeneration,
                    ),
                  }
                : {}),
              ...(shouldBackfillEquipmentAssets
                ? { equipmentAssets: requestedEquipmentAssets,
                  ...(equipmentBudgetVerified ? { equipmentBudgetVerified: true as const } : {}),
                  ...(verifiedGroupIds.length ? { verifiedAlternateEquipmentGroupIds: verifiedGroupIds } : {}),
                 }
                : {}),
              ...(shouldBackfillNoStamina
                ? { noStamina: requestedNoStamina }
                : {}),
              ...(shouldBackfillObjectProfile
                ? { objectProfile: requestedObjectProfile }
                : {}),
              ...(shouldBackfillObjectDamageState
                ? { objectDamageState: { structuralState: "intact" as const } }
                : {}),
            }),
            changed: true,
          };
        }
        return { state, changed: false };
      }
      return {
        state: withParticipant(state, event.participantId, {
          ...participant,
          kind: event.kind,
          ...(constructBasePair === undefined ? {} : { constructBasePair }),
          ...(proneFighting === true ? { proneFighting } : {}),
          ...(moveByAction === true ? { moveByAction } : {}),
          ...(requestedBaseAbilityRanks === undefined
            ? {}
            : { baseAbilityRanks: requestedBaseAbilityRanks }),
          ...(requestedAbsentAbilities === undefined
            ? {}
            : { absentAbilities: requestedAbsentAbilities }),
          ...(requestedRegeneration === undefined
            ? {}
            : { regeneration: createRegenerationState(requestedRegeneration) }),
          ...(requestedEquipmentAssets === undefined
            ? {}
            : { equipmentAssets: requestedEquipmentAssets,
              ...(equipmentBudgetVerified ? { equipmentBudgetVerified: true as const } : {}),
              ...(verifiedGroupIds.length ? { verifiedAlternateEquipmentGroupIds: verifiedGroupIds } : {}),
              }),
          ...(requestedNoStamina === undefined
            ? {}
            : { noStamina: requestedNoStamina }),
          ...(requestedObjectProfile === undefined
            ? {}
            : {
                objectProfile: requestedObjectProfile,
                objectDamageState: { structuralState: "intact" as const },
              }),
        }),
        changed: true,
      };
    }

    case "set-regeneration-source": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      if (typeof event.available !== "boolean") {
        throw new Error("regeneration source availability must be boolean");
      }
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      const regeneration = participant.regeneration;
      if (regeneration === undefined) {
        throw new Error("participant does not have regeneration");
      }
      if (regeneration.source === undefined) {
        throw new Error("regeneration does not require a source");
      }
      const currentAvailable = regeneration.sourceAvailable === true;
      if (currentAvailable === event.available) {
        return { state, changed: false };
      }
      const nextParticipant = cloneParticipant(participant);
      nextParticipant.regeneration = {
        ...regeneration,
        sourceAvailable: event.available,
      };
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "repair-construct": {
      if (event.source !== "technology-check") {
        throw new Error("construct repair source is invalid");
      }
      return repairConstruct(state, event.participantId, event.check);
    }

    case "adjudicate-object-damage": {
      if (event.source !== "toughness-check") {
        throw new Error("object damage source is invalid");
      }
      return adjudicateInanimateObjectDamage(
        state,
        event.participantId,
        event.intent,
        event.failureDegrees,
      );
    }

    case "repair-object": {
      if (event.source !== "technology-check") {
        throw new Error("object repair source is invalid");
      }
      return repairInanimateObject(state, event.participantId, event.check);
    }

    case "adjudicate-equipment-on-hand": {
      const { participantId, assetId, decision } = event;
      const row = hasOwnParticipant(state, participantId) ? state.participants[participantId] : undefined;
      const asset = row?.equipmentAssets?.find((item) => item.id === assetId);
      if (!row || row.kind === "object" || !asset)
        throw new SessionEquipmentRejected("O item não pertence à ficha operacional do participante.");
      if (decision === "denied") return { state, changed: false };
      if (decision !== "approved") throw new SessionEquipmentRejected("Decisão de equipamento inválida.");
      const current = getSessionEquipmentAvailability(state, participantId, assetId);
      if (row.onHandAssetIds?.includes(assetId) || current.status === "ready" || current.status === "stowed") return { state, changed: false };
      if (current.status === "unavailable" || current.status === "depleted")
        throw new SessionEquipmentRejected("Recupere ou repare o equipamento antes de colocá-lo em mãos.");
      try {
        return {
          state: executeEquipmentOnHand(state, row.equipmentAssets!, { participantId, assetId }, decision).session,
          changed: true,
        };
      } catch (cause) {
        throw new SessionEquipmentRejected(cause instanceof Error ? cause.message : "Não foi possível colocar o equipamento em mãos.");
      }
    }

    case "expire-scene-equipment": {
      const next = expireSceneEquipment(state);
      return { state: next, changed: next !== state };
    }

    case "adjudicate-session-equipment": {
      const { participantId, assetId, mode } = event;
      const participant = state.participants[participantId];
      const sessionEquipment = adjudicateSessionEquipment(
        state,
        participantId,
        assetId,
        mode,
        event.equipmentSwitchTurnKey,
      );
      if (
        JSON.stringify(participant.sessionEquipment ?? {}) ===
        JSON.stringify(sessionEquipment)
      ) {
        return { state, changed: false };
      }
      return {
        state: withParticipant(state, participantId, {
          ...cloneParticipant(participant),
          sessionEquipment,
        }),
        changed: true,
      };
    }

    case "damage-equipment":
    case "repair-equipment":
    case "jury-rig-equipment":
    case "expire-jury-rigged-equipment":
    case "set-equipment-condition":
    case "restore-equipment":
      return applyEquipmentLifecycleSessionEvent(state, event);

    case "apply-condition": {
      validateCondition(event.condition);
      if (hasConditionInstanceId(state, event.condition.id)) {
        throw new Error("condition instance id must be unique");
      }
      const participant = hasOwnParticipant(
        state,
        event.condition.participantId,
      )
        ? state.participants[event.condition.participantId]
        : undefined;
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();

      nextParticipant.conditions = [
        ...nextParticipant.conditions,
        cloneCondition(event.condition),
      ];

      return {
        state: withParticipant(
          state,
          event.condition.participantId,
          nextParticipant,
        ),
        changed: true,
      };
    }

    case "break-entrancement-threat": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(event.conditionInstanceId, "condition instance id must not be empty");
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      const trance = participant?.conditions.find(({ id }) => id === event.conditionInstanceId);
      if (!trance || !isEntrancedCondition(trance.conditionId)) {
        return { state, changed: false };
      }
      return applySessionEvent(state, {
        type: "remove-condition",
        participantId: event.participantId,
        conditionInstanceId: event.conditionInstanceId,
      });
    }

    case "remove-condition": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(
        event.conditionInstanceId,
        "condition instance id must not be empty",
      );
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (
        participant === undefined ||
        !participant.conditions.some(
          (condition) => condition.id === event.conditionInstanceId,
        )
      ) {
        return { state, changed: false };
      }

      const nextParticipant = cloneParticipant(participant);
      nextParticipant.conditions = nextParticipant.conditions.filter(
        (condition) => condition.id !== event.conditionInstanceId,
      );
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "record-damage": {
      validateConsequenceEvent(event);
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();
      nextParticipant.damage += event.amount;
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "recover-natural-damage": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      const recovered = recoverNaturalDamage(state, event.participantId);
      return { state: recovered.state, changed: recovered.changed };
    }

    case "record-fatigue": {
      validateConsequenceEvent(event);
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();
      nextParticipant.fatigue += event.amount;
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "record-complication": {
      assertNonEmpty(
        event.occurrenceId,
        "complication occurrence id must not be empty",
      );
      assertNonEmpty(
        event.sceneId,
        "complication occurrence scene must not be empty",
      );
      assertNonEmpty(
        event.participantId,
        "complication occurrence participant id must not be empty",
      );
      assertNonEmpty(
        event.complicationId,
        "complication occurrence complication id must not be empty",
      );
      assertNonEmpty(
        event.complicationName,
        "complication occurrence name must not be empty",
      );
      assertNonEmpty(
        event.complicationDescription,
        "complication occurrence definition must not be empty",
      );
      assertNonEmpty(
        event.description,
        "complication occurrence description must not be empty",
      );
      if (event.source !== "gm-complication") {
        throw new Error("complication occurrence source is invalid");
      }

      const occurrences =
        cloneComplicationOccurrences(state.complicationOccurrences) ?? [];
      const occurrence: ComplicationOccurrence = {
        id: event.occurrenceId,
        sceneId: event.sceneId,
        participantId: event.participantId,
        complicationId: event.complicationId,
        complicationName: event.complicationName,
        complicationDescription: event.complicationDescription,
        description: event.description,
        heroPointAwarded: false,
      };
      const existing = occurrences.find(
        (candidate) => candidate.id === occurrence.id,
      );
      if (existing !== undefined) {
        if (areComplicationOccurrencesEqual(existing, occurrence)) {
          return { state, changed: false };
        }
        throw new Error("complication occurrence id conflicts");
      }

      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      if (participant.kind === "object") {
        throw new Error("complication participant must be a character");
      }
      return {
        state: {
          ...state,
          complicationOccurrences: [...occurrences, occurrence],
        },
        changed: true,
      };
    }

    case "gm-adjudicate-skill-check": {
      assertNonEmpty(
        event.participantId,
        "gm skill adjudication participant id must not be empty",
      );
      assertNonEmpty(
        event.skillId,
        "gm skill adjudication skill id must not be empty",
      );
      assertNonEmpty(
        event.taskContext,
        "gm skill adjudication task context must not be empty",
      );
      assertNonEmpty(
        event.resultSummary,
        "gm skill adjudication result summary must not be empty",
      );
      assertNonEmpty(
        event.gmDecision,
        "gm skill adjudication decision must not be empty",
      );
      if (
        event.contextualUseId !== undefined &&
        !findContextualSkillUse(event.skillId, event.contextualUseId)
      ) {
        throw new Error("uso contextual incompatível com a perícia");
      }
      if (
        event.specialization !== undefined &&
        event.specialization.trim() === ""
      ) {
        throw new Error(
          "gm skill adjudication specialization must not be empty",
        );
      }
      if (
        event.gmApproved !== undefined &&
        typeof event.gmApproved !== "boolean"
      ) {
        throw new Error("gm skill adjudication gmApproved must be a boolean");
      }
      const adjudications =
        cloneGmSkillAdjudications(state.gmSkillAdjudications) ?? [];
      const adjudication: GmSkillAdjudication = {
        type: "gm-adjudicate-skill-check",
        participantId: event.participantId,
        skillId: event.skillId,
        ...(event.contextualUseId === undefined
          ? {}
          : { contextualUseId: event.contextualUseId }),
        ...(event.specialization === undefined
          ? {}
          : { specialization: event.specialization }),
        taskContext: event.taskContext,
        ...(event.gmApproved === undefined
          ? {}
          : { gmApproved: event.gmApproved }),
        resultSummary: event.resultSummary,
        gmDecision: event.gmDecision,
      };
      return {
        state: {
          ...state,
          gmSkillAdjudications: [...adjudications, adjudication],
        },
        changed: true,
      };
    }

    case "grant-hero-point": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(
        event.occurrenceId,
        "hero point grant occurrence id must not be empty",
      );
      assertNonEmpty(event.reason, "hero point award reason must not be empty");
      if (!HERO_POINT_GRANT_SOURCES.includes(event.source)) {
        throw new Error("hero point source is invalid");
      }
      const existingGrant = Object.entries(state.participants)
        .flatMap(([participantId, participant]) =>
          (participant.heroPointGrants ?? []).map((grant) => ({
            participantId,
            grant,
          })),
        )
        .find(({ grant }) => grant.id === event.occurrenceId);
      if (existingGrant !== undefined) {
        if (
          existingGrant.participantId === event.participantId &&
          existingGrant.grant.source === event.source &&
          existingGrant.grant.reason === event.reason
        ) {
          return { state, changed: false };
        }
        throw new Error(
          "hero point award conflicts with an existing adjudication",
        );
      }
      if (event.source !== "complication") {
        if (
          state.complicationOccurrences?.some(
            (occurrence) => occurrence.id === event.occurrenceId,
          )
        ) {
          throw new Error(
            "hero point award conflicts with an existing adjudication",
          );
        }
        const participant = hasOwnParticipant(state, event.participantId)
          ? state.participants[event.participantId]
          : undefined;
        if (participant === undefined) {
          throw new Error("participant must exist");
        }
        if (participant.kind === "object") {
          throw new Error("hero point recipient must be a character");
        }
        const nextParticipant = cloneParticipant(participant);
        nextParticipant.heroPoints += 1;
        const grants =
          cloneHeroPointGrantOccurrences(nextParticipant.heroPointGrants) ?? [];
        nextParticipant.heroPointGrants = [
          ...grants,
          {
            id: event.occurrenceId,
            participantId: event.participantId,
            source: event.source,
            reason: event.reason,
          },
        ];
        return {
          state: withParticipant(state, event.participantId, nextParticipant),
          changed: true,
        };
      }
      const occurrences =
        cloneComplicationOccurrences(state.complicationOccurrences) ?? [];
      const occurrenceIndex = occurrences.findIndex(
        (occurrence) => occurrence.id === event.occurrenceId,
      );
      if (occurrenceIndex < 0) {
        throw new Error("complication occurrence must exist");
      }
      const occurrence = occurrences[occurrenceIndex];
      if (occurrence.participantId !== event.participantId) {
        throw new Error(
          "hero point award participant does not match complication occurrence",
        );
      }
      if (occurrence.heroPointAwarded) {
        if (
          occurrence.heroPointAwardReason === undefined ||
          occurrence.heroPointAwardReason === event.reason
        ) {
          return { state, changed: false };
        }
        throw new Error(
          "hero point award conflicts with an existing adjudication",
        );
      }
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      if (participant.kind === "object") {
        throw new Error("hero point recipient must be a character");
      }
      const nextParticipant = cloneParticipant(participant);
      nextParticipant.heroPoints += 1;
      occurrences[occurrenceIndex] = {
        ...occurrence,
        heroPointAwarded: true,
        heroPointAwardReason: event.reason,
      };
      return {
        state: {
          ...withParticipant(state, event.participantId, nextParticipant),
          complicationOccurrences: occurrences,
        },
        changed: true,
      };
    }

    case "spend-hero-point": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      validateHeroPointPurpose(event.purpose);
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      const nextParticipant = cloneParticipant(participant);
      if (nextParticipant.heroPoints <= 0) {
        throw new Error("hero points balance is empty");
      }
      nextParticipant.heroPoints -= 1;
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "grant-equipment-on-hand": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(event.assetId, "asset id must not be empty");
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      const currentAssetIds = getOnHandAssetIds(participant) ?? [];
      if (currentAssetIds.includes(event.assetId)) {
        throw new Error("equipment is already on-hand");
      }
      const nextParticipant = cloneParticipant(participant);
      nextParticipant.onHandAssetIds = [...currentAssetIds, event.assetId];
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "use-extraordinary-effort":
    case "use-extra-effort": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(event.turnKey, "turn key must not be empty");
      const extraordinary = event.type === "use-extraordinary-effort";
      if (extraordinary) {
        if (!Array.isArray(event.benefits) || event.benefits.length !== 2)
          throw new Error("Esforço Extraordinário exige exatamente dois benefícios.");
        validateExtraEffortBenefit(event.benefits[0]);
        validateExtraEffortBenefit(event.benefits[1]);
      } else {
        validateExtraEffortBenefit(event.benefit);
      }
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      const nextParticipant = cloneParticipant(participant);
      if (nextParticipant.extraEffort.usedTurnKey === event.turnKey) {
        throw new Error("extra effort already used this turn");
      }
      if (extraordinary && (nextParticipant.kind !== "character" || nextParticipant.conditions.some(
        ({ conditionId }) => isExhaustedCondition(conditionId) || isIncapacitatingCondition(conditionId),
      ))) throw new Error("O personagem exausto ou incapacitado não pode usar Esforço Extraordinário.");

      const source = extraordinary ? undefined : event.deferResistanceFatigueBySource;
      if (source !== undefined && (
        event.type !== "use-extra-effort" || event.benefit !== "save" || typeof source !== "string" || !source.trim() ||
        !doesControlSourceRemain(nextParticipant.conditions, source)
      )) throw new Error("deferred fatigue requires an active control source and resistance benefit");

      const extraEffort = nextParticipant.extraEffort;
      nextParticipant.extraEffort = {
        ...extraEffort,
        usedTurnKey: event.turnKey,
        pendingFatigue: extraEffort.pendingFatigue + (extraordinary ? 2 : source === undefined ? 1 : 0),
        ...(source === undefined ? {} : {
          deferredResistance: [...(extraEffort.deferredResistance ?? []), { source, due: false }],
        }),
      };
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "set-extra-effort-fatigue-recovery": {
      if (typeof event.enabled !== "boolean" || !hasOwnParticipant(state, event.participantId))
        throw new Error("Escolha de recuperação inválida.");
      const participant = cloneParticipant(state.participants[event.participantId]);
      if (participant.kind === "object") throw new Error("O participante não pode recuperar fadiga.");
      const { extraEffort } = participant;
      if (event.enabled && (participant.heroPoints < 1 || (
        extraEffort.pendingFatigue === 0 && !extraEffort.deferredResistance?.some((entry) => !entry.due)
      ))) throw new Error("Sem Ponto Heroico ou fadiga pendente para o próximo turno.");
      if ((extraEffort.useHeroPointForFatigue === true) === event.enabled) return { state, changed: false };
      if (event.enabled) extraEffort.useHeroPointForFatigue = true;
      else delete extraEffort.useHeroPointForFatigue;
      return { state: withParticipant(state, event.participantId, participant), changed: true };
    }

    case "cancel-extra-effort-fatigue": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      const nextParticipant = cloneParticipant(participant);
      if (nextParticipant.extraEffort.pendingFatigue === 0) {
        return { state, changed: false };
      }
      nextParticipant.extraEffort = {
        ...nextParticipant.extraEffort,
        pendingFatigue: nextParticipant.extraEffort.pendingFatigue - 1,
      };
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "apply-extra-effort-fatigue": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        throw new Error("participant must exist");
      }
      const nextParticipant = cloneParticipant(participant);
      if (nextParticipant.extraEffort.pendingFatigue === 0) {
        return { state, changed: false };
      }
      const pendingFatigue = nextParticipant.extraEffort.pendingFatigue;
      nextParticipant.fatigue += pendingFatigue;
      nextParticipant.conditions = applyExtraEffortFatigueConditions(
        nextParticipant.conditions,
        event.participantId,
        pendingFatigue,
      );
      nextParticipant.extraEffort = {
        ...nextParticipant.extraEffort,
        pendingFatigue: 0,
      };
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "apply-temporary-modifier": {
      validateTemporaryModifier(event.modifier);
      if (hasTemporaryModifierId(state, event.modifier.id)) {
        throw new Error("temporary modifier id must be unique");
      }
      const participant = hasOwnParticipant(state, event.modifier.participantId)
        ? state.participants[event.modifier.participantId]
        : undefined;
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();
      nextParticipant.temporaryModifiers = [
        ...nextParticipant.temporaryModifiers,
        cloneTemporaryModifier(event.modifier),
      ];
      return {
        state: withParticipant(
          state,
          event.modifier.participantId,
          nextParticipant,
        ),
        changed: true,
      };
    }

    case "apply-weakened-trait": {
      validateWeakenedTrait(event.weakenedTrait);
      const participant = hasOwnParticipant(
        state,
        event.weakenedTrait.participantId,
      )
        ? state.participants[event.weakenedTrait.participantId]
        : undefined;
      const nextParticipant = participant
        ? cloneParticipant(participant)
        : emptyParticipant();
      const currentTraits = getWeakenedTraits(nextParticipant) ?? [];
      const nextTrait = cloneWeakenedTrait(event.weakenedTrait);
      nextParticipant.weakenedTraits = currentTraits.some(
        (weakenedTrait) => weakenedTrait.id === nextTrait.id,
      )
        ? currentTraits.map((weakenedTrait) =>
            weakenedTrait.id === nextTrait.id ? nextTrait : weakenedTrait,
          )
        : [...currentTraits, nextTrait];
      return {
        state: withParticipant(
          state,
          event.weakenedTrait.participantId,
          nextParticipant,
        ),
        changed: true,
      };
    }

    case "remove-weakened-trait": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(
        event.weakenedTraitId,
        "weakened trait id must not be empty",
      );
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        return { state, changed: false };
      }
      const currentTraits = getWeakenedTraits(participant) ?? [];
      if (
        !currentTraits.some(
          (weakenedTrait) => weakenedTrait.id === event.weakenedTraitId,
        )
      ) {
        return { state, changed: false };
      }
      const nextParticipant = cloneParticipant(participant);
      nextParticipant.weakenedTraits = currentTraits.filter(
        (weakenedTrait) => weakenedTrait.id !== event.weakenedTraitId,
      );
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    case "remove-temporary-modifier": {
      assertNonEmpty(event.participantId, "participant id must not be empty");
      assertNonEmpty(
        event.modifierId,
        "temporary modifier id must not be empty",
      );
      const participant = hasOwnParticipant(state, event.participantId)
        ? state.participants[event.participantId]
        : undefined;
      if (participant === undefined) {
        return { state, changed: false };
      }
      const nextParticipant = cloneParticipant(participant);
      if (
        !nextParticipant.temporaryModifiers.some(
          (modifier) => modifier.id === event.modifierId,
        )
      ) {
        return { state, changed: false };
      }
      nextParticipant.temporaryModifiers =
        nextParticipant.temporaryModifiers.filter(
          (modifier) => modifier.id !== event.modifierId,
        );
      return {
        state: withParticipant(state, event.participantId, nextParticipant),
        changed: true,
      };
    }

    default:
      throw new Error("session event type is invalid");
  }
}

export function collectTemporaryModifiers(
  state: SessionState,
  participantId: string,
  kind: CheckKind,
  source?: string,
  descriptors?: readonly string[],
  checkTrait?: CheckTrait,
  includeContext = true,
): readonly CheckModifier[] {
  assertNonEmpty(participantId, "participant id must not be empty");
  validateCheckKind(kind);
  if (checkTrait !== undefined && !isCheckTrait(checkTrait)) {
    throw new Error("temporary modifier check trait is invalid");
  }
  if (source !== undefined) {
    assertNonEmpty(source, "temporary modifier source must not be empty");
  }
  if (descriptors !== undefined) {
    validateDescriptorQuery(descriptors);
  }
  const participant = hasOwnParticipant(state, participantId)
    ? state.participants[participantId]
    : undefined;
  if (participant === undefined) {
    return [];
  }

  const temporaryModifiers = cloneTemporaryModifiers(
    getTemporaryModifiers(participant),
  )
    .filter(
      (modifier) =>
        (source === undefined || modifier.source === source) &&
        (modifier.appliesTo === undefined ||
          modifier.appliesTo.includes(kind)) &&
        matchesDescriptorScope(modifier, descriptors),
    )
    .map(({ label, value }) => ({ label, value }));

  if (source !== undefined || !includeContext) {
    return temporaryModifiers;
  }

  const conditionModifiers = collectSessionConditionModifiers(
    participant.conditions,
    kind,
    checkTrait,
  );

  // Saving-throw executors add these once here, not in the sheet defense projection.
  return [...temporaryModifiers, ...getInspirationModifier(state, participantId), ...conditionModifiers];
}

function matchesDescriptorScope(
  modifier: TemporaryModifier,
  descriptors: readonly string[] | undefined,
): boolean {
  if (modifier.appliesToDescriptors === undefined) return true;
  if (descriptors === undefined || descriptors.length === 0) return false;
  const normalized = new Set(descriptors.map(normalizeDescriptor));
  return modifier.appliesToDescriptors.some((descriptor) =>
    normalized.has(normalizeDescriptor(descriptor)),
  );
}

export function consumeTemporaryModifiersForCheck(
  state: SessionState,
  participantId: string,
  kind: CheckKind,
  descriptors: readonly string[],
  source?: string,
  context: { checkTrait?: CheckTrait; includeContext?: boolean } = {},
): SessionCheckModifierConsumption {
  const modifiers = collectTemporaryModifiers(
    state,
    participantId,
    kind,
    source,
    descriptors,
    context.checkTrait,
    context.includeContext,
  );
  const participant = hasOwnParticipant(state, participantId)
    ? state.participants[participantId]
    : undefined;
  if (participant === undefined) {
    return { state, modifiers, events: [] };
  }

  let nextState = state;
  const events: SessionEvent[] = [];
  for (const modifier of cloneTemporaryModifiers(
    getTemporaryModifiers(participant),
  )) {
    if (
      modifier.consumption !== "next-applicable-check" ||
      (modifier.appliesTo !== undefined &&
        !modifier.appliesTo.includes(kind)) ||
      !matchesDescriptorScope(modifier, descriptors) ||
      (source !== undefined && modifier.source !== source)
    ) {
      continue;
    }
    const event: SessionEvent = {
      type: "remove-temporary-modifier",
      participantId,
      modifierId: modifier.id,
    };
    const applied = applySessionEvent(nextState, event);
    if (applied.changed) {
      nextState = applied.state;
      events.push(event);
    }
  }

  return { state: nextState, modifiers, events };
}
