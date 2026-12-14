import { getEffectiveVehicleMovements } from "@/modules/character-assets/domain/vehicle-construction";
import { canTakeInitiativeTurn, isSceneSummonReady, nextReadySceneParticipant, pruneSceneSummonReadiness } from "./scene-summon-readiness";
import { isCreatedObjectParticipant, listCreatedObjectParticipantIds } from "./created-object-participants";
import { addSustainedObjectEffect } from "../../power-uses/domain/sustained-object-effects";
import { getSessionPersonalSizeProjection } from "../../power-uses/domain/personal-size-session";
import { trackRoundMovement } from "./takedown";
import { addConfirmedMovementZone } from "./confirmed-movement-terrain";
import { pruneRedirectTricks } from "./redirect-trick";
import { reconcileMoveBySequence } from "./move-by";
import { clonePerceptionAreaReceipt } from "./perception-area-receipt";
import { getAttackTradeoffStance } from "../../session-state/domain/attack-tradeoff-stance";
import { cloneNullifySuppression } from "../../power-uses/domain/nullify-suppression-ledger";
import { cloneConcentrationWeakenRecord } from "../../power-uses/domain/concentration-weaken-ledger";
import { expireEncounterReady } from "./ready-maneuver";
import { expireUnmaintainedGrab, hasValidGrabHold } from "./grab-maneuver";
import { consumeEncounterFeint, pruneEncounterSetUpFeints } from "./feint-maneuver";
import { cloneElevatedAreaReceipt } from "../../encounter-session-state/application/elevated-nullify-cylinder";
import { assertOpeningMovementAllowed, resolveEncounterSurprise } from "./surprise-round";
import { assertSessionActionAllowed, getSessionActionRestriction } from "../../session-state/domain/session-action-restriction";
import {
  compareInitiativeParticipants,
  startEncounterWithInitiative as resolveStartInitiative,
  validateInitiativeProfile,
  validateInitiativeTieBreak,
  type InitiativeRoller,
} from "./initiative";
import type {
  ActionBudget,
  EncounterAwarenessChoice,
  EncounterGrantableActionType,
  EncounterEvent,
  EncounterActionType,
  EncounterActionNature,
  EncounterLineOfEffectBlocker,
  EncounterPerceptionBlocker,
  EncounterParticipant,
  EncounterPosition,
  EncounterReactionDispatch,
  EncounterReactionDispatchClaim,
  EncounterReactionDispatchExecution,
  EncounterReactionDispatchFailedExecution,
  EncounterReactionDispatchRelease,
  EncounterReactionDispatchSelectionWindow,
  EncounterReactionDispatchSuccessfulExecution,
  EncounterReactionTrigger,
  EncounterState,
  EncounterStandUpProfile,
  EncounterVehicleAutomaticFailure,
  EncounterVehicleManeuverResolution,
  EncounterVehicleOperatorSnapshot,
  EncounterVehiclePursuitResolution,
  EncounterVehiclePursuitSideCheck,
} from "./types";
import {
  isValidEncounterPosition,
  validateLineOfEffectBlocker,
} from "./area-geometry";
import {
  getVehicleManeuverDefinition,
  getVehicleMovementDistanceFeet,
  isWithinVehicleMovementRange,
} from "./vehicle-movement";
import {
  resolveCharacterSkillCheckOutcome,
  resolveOpposedCharacterSkillCheckOutcome,
} from "../../skill-resolution";
import { isCheckTrait, resolveCheck } from "../../check-resolution";
import type {
  CheckKind,
  CheckRequest,
  ResolutionResult,
} from "../../check-resolution";
import type { SessionState } from "../../session-state";
import { isCharacterSizeRank } from "./character-size";
import {
  getCharacterAssetOperationalProfileViolations,
  hasRemoteControlVehicleFeature,
  type EquipmentVehicleProfile,
} from "../../character-assets";
import {
  isEncounterVehicleControlMode,
  resolveVehicleControl,
  withRemoteVehiclePosition,
  withVehicleControlPosition,
} from "./vehicle-control";
import {
  getEncounterVehiclePosition,
  getVehiclePassengerParticipantIds,
  validateVehiclePassengerRelationships,
  withVehiclePassengerPositions,
} from "./vehicle-passengers";
import {
  consumeCloudAreaSchedules,
  createCloudAreaScheduleState,
  validateCloudAreaResolutionRecord,
  validateCloudAreaScheduleState,
} from "../../power-uses/domain/cloud-area-schedule";
import {
  consumeSecondaryEffectSchedules,
  enqueueSecondaryEffectSchedules,
  validateSecondaryEffectScheduleState,
} from "../../power-uses/domain/secondary-effect-schedule";
import {
  consumeProgressiveAfflictionSchedules,
  enqueueProgressiveAfflictionSchedules,
  validateProgressiveAfflictionScheduleState,
} from "../../power-uses/domain/progressive-affliction-schedule";
import {
  enqueueAfflictionRecoverySchedules,
  removeAfflictionRecoverySchedules,
  validateAfflictionRecoveryScheduleState,
} from "../../power-uses/domain/affliction-recovery-schedule";
import {
  consumeProgressivePowerWeakenSchedules,
  enqueueProgressivePowerWeakenSchedules,
  validateProgressivePowerWeakenScheduleState,
} from "../../power-uses/domain/progressive-weaken-schedule";
import {
  consumeProgressiveSimultaneousWeakenSchedules,
  enqueueProgressiveSimultaneousWeakenSchedules,
  validateProgressiveSimultaneousWeakenScheduleState,
} from "../../power-uses/domain/progressive-simultaneous-weaken-schedule";
import {
  breakHomingAttackSchedules,
  consumeHomingAttackSchedules,
  enqueueHomingAttackSchedules,
  validateHomingAttackScheduleState,
} from "../../power-uses/domain/homing-attack-schedule";
import {
  breakHomingMultiTargetDamageSchedules,
  consumeHomingMultiTargetDamageSchedules,
  enqueueHomingMultiTargetDamageSchedules,
  validateHomingMultiTargetDamageScheduleState,
} from "../../power-uses/domain/homing-multi-target-damage-schedule";
import {
  breakHomingMultiTargetAfflictionSchedules,
  consumeHomingMultiTargetAfflictionSchedules,
  enqueueHomingMultiTargetAfflictionSchedules,
  validateHomingMultiTargetAfflictionScheduleState,
} from "../../power-uses/domain/homing-multi-target-affliction-schedule";
import {
  breakHomingMultiTargetWeakenSchedules,
  consumeHomingMultiTargetWeakenSchedules,
  enqueueHomingMultiTargetWeakenSchedules,
  validateHomingMultiTargetWeakenScheduleState,
} from "../../power-uses/domain/homing-multi-target-weaken-schedule";
import {
  splitHomingMultiTargetScheduleState,
  validateHomingMultiTargetScheduleState,
} from "../../power-uses/domain/homing-multi-target-schedule";
import { validateHomingLockBreakObservation } from "../../power-uses/domain/homing-lock";
import {
  clonePowerConcentrationAfflictions,
  enqueuePowerConcentrationAfflictions,
  removePowerConcentrationAffliction,
  validatePowerConcentrationAfflictionLedger,
} from "../../power-uses/domain/concentration-affliction-ledger";

const ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "full",
  "free",
  "reaction",
];

const ACTION_NATURES: readonly EncounterActionNature[] = ["physical", "mental"];

const BUDGET_ACTION_TYPES: readonly (keyof ActionBudget)[] = [
  "standard",
  "move",
  "free",
];

const GRANTABLE_ACTION_TYPES: readonly EncounterGrantableActionType[] = [
  "standard",
  "move",
];

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

export function validateEncounterReactionTrigger(
  trigger: unknown,
): asserts trigger is EncounterReactionTrigger {
  if (typeof trigger !== "object" || trigger === null) {
    throw new Error("reaction trigger must be an object");
  }
  const candidate = trigger as Record<string, unknown>;
  assertOwnProperties(
    candidate,
    ["id", "kind"],
    "reaction trigger fields must be own properties",
  );
  assertNonEmpty(
    candidate.id,
    "reaction trigger id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.kind,
    "reaction trigger kind must be a non-empty string",
  );
  if (!Object.prototype.hasOwnProperty.call(candidate, "participantId")) {
    throw new Error(
      "reaction trigger participant id must be a non-empty string",
    );
  }
  assertNonEmpty(
    candidate.participantId,
    "reaction trigger participant id must be a non-empty string",
  );
  if (candidate.sourceParticipantId !== undefined) {
    assertNonEmpty(
      candidate.sourceParticipantId,
      "reaction trigger source participant id must be a non-empty string",
    );
  }
}

export function assertEncounterReactionTriggerRecorded(
  state: EncounterState,
  trigger: EncounterReactionTrigger,
): void {
  const triggers = state.reactionTriggersById;
  if (
    triggers === undefined ||
    typeof triggers !== "object" ||
    triggers === null ||
    Array.isArray(triggers) ||
    !Object.prototype.hasOwnProperty.call(triggers, trigger.id)
  ) {
    throw new Error("reaction trigger was not recorded");
  }

  const recorded = triggers[trigger.id];
  validateEncounterReactionTrigger(recorded);
  if (
    recorded.kind !== trigger.kind ||
    recorded.participantId !== trigger.participantId ||
    (trigger.sourceParticipantId !== undefined &&
      recorded.sourceParticipantId !== trigger.sourceParticipantId)
  ) {
    throw new Error("reaction trigger does not match recorded event");
  }
}

export function getEncounterReactionDispatchId(
  triggerId: string,
  actorId: string,
  powerId: string,
  effectId: string,
): string {
  return JSON.stringify([triggerId, actorId, powerId, effectId]);
}

export function getEncounterReactionDispatchExecutionId(
  dispatchId: string,
  claimId: string,
): string {
  return JSON.stringify(["reaction-execution", dispatchId, claimId]);
}

export function getPendingEncounterReactionDispatches(
  state: EncounterState,
  window?: EncounterReactionDispatchSelectionWindow,
): EncounterReactionDispatch[] {
  if (window !== undefined) {
    validateEncounterReactionDispatchSelectionWindow(window);
  }
  const triggerIds =
    window === undefined ? undefined : new Set(window.triggerIds);
  return Object.values(cloneReactionDispatches(state.reactionDispatchesById))
    .filter(
      (dispatch) =>
        (dispatch.status ?? "pending") === "pending" &&
        (triggerIds === undefined || triggerIds.has(dispatch.triggerId)),
    )
    .sort((left, right) => {
      const priorityDifference = (right.priority ?? 0) - (left.priority ?? 0);
      if (priorityDifference !== 0) {
        return priorityDifference;
      }
      if (left.id < right.id) return -1;
      if (left.id > right.id) return 1;
      return 0;
    });
}

export function validateEncounterReactionDispatch(
  dispatch: unknown,
): asserts dispatch is EncounterReactionDispatch {
  if (typeof dispatch !== "object" || dispatch === null) {
    throw new Error("reaction dispatch must be an object");
  }
  const candidate = dispatch as Record<string, unknown>;
  assertOwnProperties(
    candidate,
    ["id", "triggerId", "actorId", "powerId", "effectId"],
    "reaction dispatch fields must be own properties",
  );
  assertNonEmpty(
    candidate.id,
    "reaction dispatch id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.triggerId,
    "reaction dispatch trigger id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.actorId,
    "reaction dispatch actor id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.powerId,
    "reaction dispatch power id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.effectId,
    "reaction dispatch effect id must be a non-empty string",
  );
  if (
    candidate.status !== undefined &&
    candidate.status !== "pending" &&
    candidate.status !== "claimed" &&
    candidate.status !== "completed"
  ) {
    throw new Error("reaction dispatch status is invalid");
  }
  if (
    candidate.priority !== undefined &&
    (!Number.isInteger(candidate.priority) ||
      !Number.isFinite(candidate.priority))
  ) {
    throw new Error("reaction dispatch priority must be a finite integer");
  }
  if (candidate.claimId !== undefined) {
    assertNonEmpty(
      candidate.claimId,
      "reaction dispatch claim id must be a non-empty string",
    );
  }
  if (candidate.status === "claimed" && candidate.claimId === undefined) {
    throw new Error("claimed reaction dispatch requires a claim id");
  }
  if (candidate.status === "pending" && candidate.claimId !== undefined) {
    throw new Error("pending reaction dispatch cannot have a claim id");
  }
  if (candidate.execution !== undefined) {
    validateEncounterReactionDispatchExecution(candidate.execution);
    if (candidate.execution.dispatchId !== candidate.id) {
      throw new Error("reaction dispatch execution id does not match dispatch");
    }
    if (
      candidate.execution.outcome === "succeeded" &&
      (candidate.status ?? "pending") !== "completed"
    ) {
      throw new Error(
        "successful reaction dispatch execution requires completion",
      );
    }
    if (
      candidate.execution.outcome === "succeeded" &&
      candidate.claimId !== candidate.execution.claimId
    ) {
      throw new Error(
        "successful reaction dispatch execution claim does not match dispatch",
      );
    }
    if (
      candidate.execution.outcome === "failed" &&
      candidate.status === "completed"
    ) {
      throw new Error(
        "failed reaction dispatch execution cannot mark completion",
      );
    }
  }
}

export function validateEncounterReactionDispatchClaim(
  claim: unknown,
): asserts claim is EncounterReactionDispatchClaim {
  if (typeof claim !== "object" || claim === null) {
    throw new Error("reaction dispatch claim must be an object");
  }
  const candidate = claim as Record<string, unknown>;
  assertOwnProperties(
    candidate,
    ["dispatchId", "actorId", "claimId"],
    "reaction dispatch claim fields must be own properties",
  );
  assertNonEmpty(
    candidate.dispatchId,
    "reaction dispatch id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.actorId,
    "reaction dispatch actor id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.claimId,
    "reaction dispatch claim id must be a non-empty string",
  );
}

export function validateEncounterReactionDispatchExecution(
  execution: unknown,
): asserts execution is EncounterReactionDispatchExecution {
  if (typeof execution !== "object" || execution === null) {
    throw new Error("reaction dispatch execution must be an object");
  }
  const candidate = execution as Record<string, unknown>;
  assertOwnProperties(
    candidate,
    ["dispatchId", "executionId", "claimId", "outcome"],
    "reaction dispatch execution fields must be own properties",
  );
  assertNonEmpty(
    candidate.dispatchId,
    "reaction dispatch id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.executionId,
    "reaction dispatch execution id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.claimId,
    "reaction dispatch claim id must be a non-empty string",
  );
  if (
    candidate.executionId !==
    getEncounterReactionDispatchExecutionId(
      candidate.dispatchId as string,
      candidate.claimId as string,
    )
  ) {
    throw new Error("reaction dispatch execution id is not canonical");
  }

  if (candidate.outcome === "succeeded") {
    assertOwnProperties(
      candidate,
      ["kind", "powerId", "effectId", "resolutionOutcome"],
      "successful reaction dispatch execution fields must be own properties",
    );
    if (candidate.kind !== "attack" && candidate.kind !== "saving-throw") {
      throw new Error("reaction dispatch execution kind is invalid");
    }
    assertNonEmpty(
      candidate.powerId,
      "reaction dispatch execution power id must be a non-empty string",
    );
    assertNonEmpty(
      candidate.effectId,
      "reaction dispatch execution effect id must be a non-empty string",
    );
    assertNonEmpty(
      candidate.resolutionOutcome,
      "reaction dispatch execution outcome must be a non-empty string",
    );
    return;
  }

  if (candidate.outcome === "failed") {
    assertOwnProperties(
      candidate,
      ["message"],
      "failed reaction dispatch execution fields must be own properties",
    );
    assertNonEmpty(
      candidate.message,
      "reaction dispatch execution failure message must be a non-empty string",
    );
    return;
  }

  throw new Error("reaction dispatch execution outcome is invalid");
}

export function validateEncounterReactionDispatchRelease(
  release: unknown,
): asserts release is EncounterReactionDispatchRelease {
  if (typeof release !== "object" || release === null) {
    throw new Error("reaction dispatch release must be an object");
  }
  const candidate = release as Record<string, unknown>;
  assertOwnProperties(
    candidate,
    ["dispatchId", "claimId"],
    "reaction dispatch release fields must be own properties",
  );
  assertNonEmpty(
    candidate.dispatchId,
    "reaction dispatch id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.claimId,
    "reaction dispatch claim id must be a non-empty string",
  );
  if (candidate.execution !== undefined) {
    validateEncounterReactionDispatchExecution(candidate.execution);
    if (candidate.execution.dispatchId !== candidate.dispatchId) {
      throw new Error("reaction dispatch execution id does not match release");
    }
    if (candidate.execution.claimId !== candidate.claimId) {
      throw new Error(
        "reaction dispatch execution claim does not match release",
      );
    }
    if (candidate.execution.outcome !== "failed") {
      throw new Error("reaction dispatch release execution must be failed");
    }
  }
}

function validateEncounterReactionDispatchSelectionWindow(
  window: EncounterReactionDispatchSelectionWindow,
): void {
  if (
    typeof window !== "object" ||
    window === null ||
    !Array.isArray(window.triggerIds)
  ) {
    throw new Error("reaction dispatch selection window must list trigger ids");
  }
  for (const triggerId of window.triggerIds) {
    assertNonEmpty(
      triggerId,
      "reaction dispatch window trigger id must be a non-empty string",
    );
  }
}

function assertInteger(value: unknown, message: string): void {
  if (!Number.isInteger(value) || !Number.isFinite(value)) {
    throw new Error(message);
  }
}

function assertSafeInteger(value: unknown, message: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(message);
  }
}

function validatePosition(position: EncounterPosition): void {
  if (
    typeof position !== "object" ||
    position === null ||
    Array.isArray(position) ||
    Object.keys(position).length !== 2 ||
    !Object.prototype.hasOwnProperty.call(position, "x") ||
    !Object.prototype.hasOwnProperty.call(position, "y")
  ) {
    throw new Error("participant position must contain only x and y");
  }
  assertSafeInteger(
    position.x,
    "participant position x must be a safe integer",
  );
  assertSafeInteger(
    position.y,
    "participant position y must be a safe integer",
  );
}

function clonePosition(position: EncounterPosition): EncounterPosition {
  validatePosition(position);
  return { x: position.x, y: position.y };
}

function cloneLineOfEffectBlockers(
  blockers: EncounterState["lineOfEffectBlockers"],
): EncounterState["lineOfEffectBlockers"] {
  if (blockers === undefined) {
    return undefined;
  }
  if (!Array.isArray(blockers)) {
    throw new Error("line-of-effect blockers must be a list");
  }

  const ids = new Set<string>();
  return blockers.map((blocker) => {
    validateLineOfEffectBlocker(blocker);
    if (ids.has(blocker.id)) {
      throw new Error("line-of-effect blocker ids must be unique");
    }
    ids.add(blocker.id);
    return {
      id: blocker.id,
      start: clonePosition(blocker.start),
      end: clonePosition(blocker.end),
    } satisfies EncounterLineOfEffectBlocker;
  });
}

function clonePerceptionBlockers(
  blockers: EncounterState["perceptionBlockers"],
): EncounterState["perceptionBlockers"] {
  if (blockers === undefined) return undefined;
  if (!Array.isArray(blockers)) {
    throw new Error("perception blockers must be a list");
  }

  const cloned: EncounterPerceptionBlocker[] = [];
  for (const blocker of blockers) {
    validatePerceptionBlocker(blocker);
    if (
      cloned.some(
        (candidate) =>
          candidate.participantId === blocker.participantId &&
          candidate.sense === blocker.sense,
      )
    ) {
      throw new Error(
        "perception blocker participant/sense pair must be unique",
      );
    }
    cloned.push({
      participantId: blocker.participantId,
      sense: blocker.sense,
    });
  }
  return cloned;
}

function validatePerceptionBlocker(
  value: unknown,
): asserts value is EncounterPerceptionBlocker {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("perception blocker must be an object");
  }
  const candidate = value as Record<string, unknown>;
  const fields = Object.keys(candidate);
  if (
    fields.length !== 2 ||
    !fields.includes("participantId") ||
    !fields.includes("sense")
  ) {
    throw new Error("perception blocker contains unsupported fields");
  }
  assertNonEmpty(
    candidate.participantId,
    "perception blocker participant id must be a non-empty string",
  );
  assertNonEmpty(
    candidate.sense,
    "perception blocker sense must be a non-empty string",
  );
}

export function isEncounterPerceptionBlocked(
  state: EncounterState,
  participantId: string,
  sense: string,
): boolean {
  return (
    state.perceptionBlockers?.some(
      (blocker) =>
        blocker.participantId === participantId && blocker.sense === sense,
    ) ?? false
  );
}

function validateParticipant(participant: EncounterParticipant): void {
  if (typeof participant !== "object" || participant === null) {
    throw new Error("participant must be an object");
  }

  if (
    !Object.prototype.hasOwnProperty.call(participant, "id") ||
    !Object.prototype.hasOwnProperty.call(participant, "label") ||
    !Object.prototype.hasOwnProperty.call(participant, "initiative")
  ) {
    throw new Error("participant fields must be own properties");
  }

  assertNonEmpty(participant.id, "participant id must be a non-empty string");
  if (participant.kind !== undefined && participant.kind !== "object") {
    throw new Error("participant kind is invalid");
  }
  if (participant.remoteCampaignVehicle !== undefined) {
    const remote = participant.remoteCampaignVehicle;
    if (
      !remote ||
      participant.kind === "object" ||
      participant.position !== undefined ||
      participant.characterId !== undefined ||
      participant.userId !== undefined ||
      participant.vehicleControlMode !== "remote" ||
      participant.vehiclePosition === undefined ||
      participant.vehicleAssetId === undefined
    ) {
      throw new Error("campaign remote vehicle must not deploy the operator");
    }
    assertNonEmpty(remote.campaignId, "remote campaign id is required");
    assertNonEmpty(
      remote.registryAssetId,
      "remote vehicle registry id is required",
    );
    assertNonEmpty(
      remote.operatorUserId,
      "remote operator user id is required",
    );
    assertNonEmpty(
      remote.operatorCharacterId,
      "remote operator character id is required",
    );
  }
  if (participant.feintManeuver !== undefined) {
    const feint = participant.feintManeuver;
    if (
      participant.kind === "object" ||
      typeof feint !== "object" ||
      feint === null ||
      Array.isArray(feint) ||
      typeof feint.targetId !== "string" ||
      feint.targetId.trim() === "" ||
      feint.targetId === participant.id ||
      !Number.isSafeInteger(feint.expiresAfterRound) ||
      feint.expiresAfterRound < 1
    )
      throw new Error("feint maneuver is invalid");
  }
  if (
    participant.grabHold !== undefined &&
    !hasValidGrabHold(participant, participant.grabHold)
  )
    throw new Error("grab hold is invalid");
  if (participant.defending !== undefined &&
      (participant.defending !== true || participant.kind === "object"))
    throw new Error("defend maneuver is invalid");
  if (participant.aimManeuver !== undefined) {
    const aim = participant.aimManeuver;
    if (
      participant.kind === "object" ||
      typeof aim !== "object" ||
      aim === null ||
      Array.isArray(aim) ||
      !Number.isSafeInteger(aim.startedRound) ||
      aim.startedRound < 1 ||
      (aim.maintainedRound !== undefined &&
        (!Number.isSafeInteger(aim.maintainedRound) ||
          aim.maintainedRound < aim.startedRound))
    )
      throw new Error("aim maneuver is invalid");
  }
  if (participant.powerAttackManeuver !== undefined) {
    const maneuver: unknown = participant.powerAttackManeuver;
    if (
      typeof maneuver !== "object" ||
      maneuver === null ||
      Array.isArray(maneuver) ||
      Object.keys(maneuver).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(maneuver, "penalty")
    ) {
      throw new Error("power attack maneuver is invalid");
    }
    const penalty = (maneuver as { penalty: unknown }).penalty;
    if (
      participant.kind === "object" ||
      !Number.isInteger(penalty) ||
      (penalty as number) < 1 ||
      (penalty as number) > 5
    ) {
      throw new Error("power attack maneuver penalty is invalid");
    }
  }
  if (participant.objectMassRank !== undefined &&
    (participant.kind !== "object" || !Number.isSafeInteger(participant.objectMassRank))) {
    throw new Error("Somente objetos inanimados podem ter uma graduação de massa confirmada.");
  }
  if (participant.kind === "object") {
    if (
      participant.userId !== undefined ||
      participant.characterId !== undefined
    ) {
      throw new Error("object participant cannot have an account or character");
    }
    if (
      participant.objectAttachment !== undefined &&
      (participant.heldByParticipantId === undefined ||
        (participant.objectAttachment !== "held" &&
          participant.objectAttachment !== "worn"))
    ) {
      throw new Error(
        "Object attachment requires a bearer and a valid attachment",
      );
    }
    if (participant.heldByParticipantId !== undefined) {
      assertNonEmpty(
        participant.heldByParticipantId,
        "object holder participant id must be a non-empty string",
      );
      if (participant.heldByParticipantId === participant.id) {
        throw new Error("object cannot hold itself");
      }
    }
  } else if (
    participant.heldByParticipantId !== undefined ||
    participant.objectAttachment !== undefined
  ) {
    throw new Error("only an object participant can have a holder");
  }
  const hasVehicleAssetId = participant.vehicleAssetId !== undefined;
  const hasVehicleLabel = participant.vehicleLabel !== undefined;
  const hasVehicleProfile = participant.vehicleProfile !== undefined;
  if (hasVehicleAssetId) {
    assertNonEmpty(
      participant.vehicleAssetId,
      "vehicle asset id must be a non-empty string",
    );
  }
  if (hasVehicleLabel) {
    assertNonEmpty(
      participant.vehicleLabel,
      "vehicle label must be a non-empty string",
    );
  }
  if (hasVehicleAssetId || hasVehicleLabel || hasVehicleProfile) {
    if (
      participant.kind === "object" ||
      (participant.characterId === undefined &&
        !participant.remoteCampaignVehicle) ||
      !hasVehicleAssetId ||
      !hasVehicleLabel ||
      !hasVehicleProfile
    ) {
      throw new Error(
        "vehicle deployment requires a character, asset id, label and profile",
      );
    }
    validateVehicleProfile(participant.vehicleProfile);
  }
  if (
    participant.vehicleControlMode !== undefined ||
    participant.vehiclePosition !== undefined
  ) {
    if (
      !hasVehicleAssetId ||
      participant.vehicleProfile?.kind !== "vehicle" ||
      !isEncounterVehicleControlMode(
        participant.vehicleControlMode ?? "attached",
      )
    ) {
      throw new Error("vehicle control state requires an attached vehicle");
    }
    if (participant.vehicleControlMode === "remote") {
      if (!hasRemoteControlVehicleFeature(participant.vehicleProfile)) {
        throw new Error(
          "remote vehicle control requires the Remote Control feature",
        );
      }
      if (!isValidEncounterPosition(participant.vehiclePosition)) {
        throw new Error("vehicle position must contain safe integer x and y");
      }
    } else if (participant.vehiclePosition !== undefined) {
      throw new Error("vehicle position requires remote control mode");
    }
  }
  if (participant.vehicleOperator !== undefined) {
    if (
      participant.kind === "object" ||
      (participant.characterId === undefined &&
        !participant.remoteCampaignVehicle)
    ) {
      throw new Error(
        "vehicle operator snapshot requires a character participant",
      );
    }
    validateVehicleOperatorSnapshot(participant.vehicleOperator);
  }
  if (participant.ridingVehicleParticipantId !== undefined) {
    assertNonEmpty(
      participant.ridingVehicleParticipantId,
      "passenger vehicle participant id must be non-empty",
    );
    if (
      participant.kind === "object" ||
      participant.characterId === undefined
    ) {
      throw new Error("only a character participant can ride in a vehicle");
    }
  }
  if (participant.vehicleCampaignContext !== undefined) {
    const context = participant.vehicleCampaignContext;
    if (!hasVehicleAssetId || participant.kind === "object") {
      throw new Error("campaign vehicle context requires a deployed vehicle");
    }
    assertNonEmpty(context.campaignId, "campaign vehicle id must be non-empty");
    assertNonEmpty(
      context.campaignName,
      "campaign vehicle name must be non-empty",
    );
    assertNonEmpty(
      context.owner.userId,
      "vehicle owner user id must be non-empty",
    );
    assertNonEmpty(
      context.owner.characterId,
      "vehicle owner character id must be non-empty",
    );
    assertNonEmpty(
      context.owner.label,
      "vehicle owner label must be non-empty",
    );
    if (context.custody.kind === "member") {
      assertNonEmpty(
        context.custody.userId,
        "vehicle custodian user id must be non-empty",
      );
      assertNonEmpty(
        context.custody.characterId,
        "vehicle custodian character id must be non-empty",
      );
      assertNonEmpty(
        context.custody.label,
        "vehicle custodian label must be non-empty",
      );
    } else if (context.custody.kind !== "campaign-storage") {
      throw new Error("campaign vehicle custody context is invalid");
    }
  }
  if (participant.userId !== undefined) {
    assertNonEmpty(
      participant.userId,
      "participant user id must be a non-empty string",
    );
  }
  assertNonEmpty(
    participant.label,
    "participant label must be a non-empty string",
  );
  if (participant.profileImage !== undefined) {
    assertNonEmpty(
      participant.profileImage,
      "participant profile image must be a non-empty string",
    );
  }
  assertInteger(
    participant.initiative,
    "participant initiative must be a finite integer",
  );

  if (participant.position !== undefined) {
    validatePosition(participant.position);
  }

  if (
    participant.sizeRank !== undefined &&
    !isCharacterSizeRank(participant.sizeRank)
  ) {
    throw new Error("participant size rank must be a supported integer");
  }

  if (participant.characterId !== undefined) {
    assertNonEmpty(
      participant.characterId,
      "participant character id must be a non-empty string",
    );
  }

  if (participant.initiativeTieBreak !== undefined) {
    validateInitiativeTieBreak(participant.initiativeTieBreak);
  }

  if (participant.initiativeProfile !== undefined) {
    validateInitiativeProfile(participant.initiativeProfile);
    if (
      participant.initiativeProfile.id !== participant.id ||
      participant.characterId === undefined ||
      participant.kind === "object"
    ) {
      throw new Error("initiative profile requires its character participant");
    }
  }
  if (
    participant.canSeizeInitiative !== undefined &&
    typeof participant.canSeizeInitiative !== "boolean"
  ) {
    throw new Error("Seize Initiative eligibility must be a boolean");
  }
  if (
    participant.canAvoidSurpriseVulnerability !== undefined &&
    (typeof participant.canAvoidSurpriseVulnerability !== "boolean" || participant.kind === "object")
  ) {
    throw new Error("Uncanny Dodge eligibility is invalid");
  }
  if (
    participant.seizeInitiativeUsed !== undefined &&
    typeof participant.seizeInitiativeUsed !== "boolean"
  ) {
    throw new Error("Seize Initiative election must be a boolean");
  }
  if (
    participant.initiativeCheckSkipped !== undefined &&
    typeof participant.initiativeCheckSkipped !== "boolean"
  ) {
    throw new Error("initiative check status must be a boolean");
  }
  if (
    participant.canSeizeInitiative === true &&
    (participant.characterId === undefined ||
      participant.userId === undefined ||
      participant.kind === "object" ||
      participant.initiativeProfile === undefined)
  ) {
    throw new Error(
      "Seize Initiative eligibility requires a character profile",
    );
  }
  if (participant.standUpProfile !== undefined) {
    if (
      participant.kind === "object" ||
      participant.characterId === undefined ||
      participant.userId === undefined
    ) {
      throw new Error("stand-up profile requires a character participant");
    }
    validateStandUpProfile(participant.standUpProfile);
  }
  if (
    participant.canStandUpInstantly !== undefined &&
    typeof participant.canStandUpInstantly !== "boolean"
  ) {
    throw new Error("Instant Up eligibility must be a boolean");
  }
  if (
    participant.canStandUpInstantly === true &&
    (participant.kind === "object" ||
      participant.characterId === undefined ||
      participant.userId === undefined)
  ) {
    throw new Error("Instant Up eligibility requires a character participant");
  }
  if (
    participant.seizeInitiativeUsed === true &&
    participant.canSeizeInitiative !== true
  ) {
    throw new Error("Seize Initiative requires an eligible participant");
  }
  if (
    participant.initiativeCheckSkipped === true &&
    participant.seizeInitiativeUsed !== true
  ) {
    throw new Error("skipped initiative check requires Seize Initiative");
  }

  if (participant.tiebreaker !== undefined) {
    assertInteger(
      participant.tiebreaker,
      "participant tiebreaker must be a finite integer",
    );
  }
}

export function attachVehicleToEncounterParticipant(
  state: EncounterState,
  attachment: {
    participantId: string;
    vehicleAssetId: string;
    vehicleLabel: string;
    vehicleProfile: EquipmentVehicleProfile;
  },
): { state: EncounterState; changed: boolean } {
  assertNonEmpty(
    attachment.participantId,
    "vehicle participant id must be a non-empty string",
  );
  assertNonEmpty(
    attachment.vehicleAssetId,
    "vehicle asset id must be a non-empty string",
  );
  assertNonEmpty(attachment.vehicleLabel, "vehicle label must be non-empty");

  const participant = state.participants[attachment.participantId];
  if (
    participant === undefined ||
    participant.kind === "object" ||
    participant.characterId === undefined
  ) {
    throw new Error("vehicle deployment requires a character participant");
  }
  if (participant.vehicleAssetId === attachment.vehicleAssetId) {
    return { state, changed: false };
  }
  if (participant.vehiclePositionLocked) throw new TabletopPositionLockError();
  if (
    getVehiclePassengerParticipantIds(
      state.participants,
      attachment.participantId,
    ).length > 0
  ) {
    throw new Error("vehicle cannot be replaced while passengers are onboard");
  }

  const nextParticipant: EncounterParticipant = {
    ...participant,
    vehicleAssetId: attachment.vehicleAssetId,
    vehicleLabel: attachment.vehicleLabel.trim(),
    vehicleProfile: attachment.vehicleProfile,
  };
  delete nextParticipant.vehicleControlMode;
  delete nextParticipant.vehiclePosition;
  validateParticipant(nextParticipant);
  const participants = cloneParticipants(state.participants);
  participants[attachment.participantId] = cloneParticipant(nextParticipant);
  return {
    state: { ...state, participants },
    changed: true,
  };
}

function cloneParticipant(
  participant: EncounterParticipant,
): EncounterParticipant {
  return {
    ...participant,
    ...(participant.remoteCampaignVehicle === undefined
      ? {}
      : { remoteCampaignVehicle: { ...participant.remoteCampaignVehicle } }),
    ...(participant.feintManeuver === undefined
      ? {}
      : { feintManeuver: { ...participant.feintManeuver } }),
    ...(participant.readiedAction === undefined
      ? {}
      : { readiedAction: {
          ...participant.readiedAction,
          ...(participant.readiedAction.destination
            ? { destination: { ...participant.readiedAction.destination } }
            : {}),
        } }),
    ...(participant.grabHold === undefined
      ? {}
      : { grabHold: { ...participant.grabHold } }),
    ...(participant.defending === true ? { defending: true as const } : {}),
    ...(participant.aimManeuver === undefined
      ? {}
      : { aimManeuver: { ...participant.aimManeuver } }),
    ...(participant.powerAttackManeuver === undefined
      ? {}
      : { powerAttackManeuver: { ...participant.powerAttackManeuver } }),
    ...(participant.position === undefined
      ? {}
      : { position: clonePosition(participant.position) }),
    ...(participant.vehiclePosition === undefined
      ? {}
      : { vehiclePosition: clonePosition(participant.vehiclePosition) }),
    ...(participant.initiativeTieBreak === undefined
      ? {}
      : {
          initiativeTieBreak: {
            ...participant.initiativeTieBreak,
            rolls: [...participant.initiativeTieBreak.rolls],
          },
        }),
    ...(participant.initiativeProfile === undefined
      ? {}
      : { initiativeProfile: { ...participant.initiativeProfile } }),
    ...(participant.standUpProfile === undefined
      ? {}
      : {
          standUpProfile: {
            ...participant.standUpProfile,
            acrobatics: { ...participant.standUpProfile.acrobatics },
          },
        }),
    ...(participant.vehicleProfile === undefined
      ? {}
      : {
          vehicleProfile: cloneVehicleProfile(participant.vehicleProfile),
        }),
    ...(participant.vehicleOperator === undefined
      ? {}
      : {
          vehicleOperator: cloneVehicleOperatorSnapshot(
            participant.vehicleOperator,
          ),
        }),
    ...(participant.vehicleCampaignContext === undefined
      ? {}
      : {
          vehicleCampaignContext: {
            ...participant.vehicleCampaignContext,
            owner: { ...participant.vehicleCampaignContext.owner },
            custody: { ...participant.vehicleCampaignContext.custody },
          },
        }),
  };
}

function validateStandUpProfile(
  profile: unknown,
): asserts profile is EncounterStandUpProfile {
  if (
    typeof profile !== "object" ||
    profile === null ||
    Array.isArray(profile) ||
    !("agility" in profile) ||
    !("acrobatics" in profile)
  ) {
    throw new Error("stand-up profile is invalid");
  }
  const candidate = profile as EncounterStandUpProfile;
  assertInteger(candidate.agility, "stand-up Agility must be a finite integer");
  if (
    typeof candidate.acrobatics !== "object" ||
    candidate.acrobatics === null ||
    Array.isArray(candidate.acrobatics) ||
    !("ranks" in candidate.acrobatics)
  ) {
    throw new Error("stand-up Acrobatics profile is invalid");
  }
  if (
    !Number.isInteger(candidate.acrobatics.ranks) ||
    candidate.acrobatics.ranks < 0
  ) {
    throw new Error("stand-up Acrobatics ranks must be a non-negative integer");
  }
  if (candidate.acrobatics.ranks === 0) {
    throw new Error("stand-up Acrobatics profile requires training");
  }
  if (candidate.acrobatics.otherBonus !== undefined) {
    assertInteger(
      candidate.acrobatics.otherBonus,
      "stand-up Acrobatics bonus must be a finite integer",
    );
  }
}

function validateVehicleOperatorSnapshot(
  operator: unknown,
): asserts operator is EncounterVehicleOperatorSnapshot {
  if (
    typeof operator !== "object" ||
    operator === null ||
    Array.isArray(operator) ||
    !("skill" in operator) ||
    !("attribute" in operator)
  ) {
    throw new Error("vehicle operator snapshot is invalid");
  }
  const candidate = operator as EncounterVehicleOperatorSnapshot;
  if (
    typeof candidate.skill !== "object" ||
    candidate.skill === null ||
    Array.isArray(candidate.skill) ||
    candidate.skill.id !== "VEICULOS" ||
    candidate.skill.attribute !== "DES" ||
    candidate.skill.onlyTrained !== true
  ) {
    throw new Error("vehicle operator snapshot must contain Vehicles");
  }
  if (
    typeof candidate.attribute !== "object" ||
    candidate.attribute === null ||
    Array.isArray(candidate.attribute) ||
    candidate.attribute.id !== "DES"
  ) {
    throw new Error("vehicle operator snapshot must contain Dexterity");
  }
  assertNonEmpty(
    candidate.skill.name,
    "vehicle operator skill name must be non-empty",
  );
  assertNonEmpty(
    candidate.attribute.name,
    "vehicle operator attribute name must be non-empty",
  );
  assertInteger(
    candidate.attribute.value,
    "vehicle operator Dexterity must be an integer",
  );
  if (
    candidate.skill.value !== undefined &&
    !Number.isFinite(candidate.skill.value)
  ) {
    throw new Error("vehicle operator skill value must be finite");
  }
  if (
    candidate.skill.others !== undefined &&
    !Number.isFinite(candidate.skill.others)
  ) {
    throw new Error("vehicle operator skill bonus must be finite");
  }
}

function cloneVehicleOperatorSnapshot(
  operator: EncounterVehicleOperatorSnapshot,
): EncounterVehicleOperatorSnapshot {
  validateVehicleOperatorSnapshot(operator);
  return {
    skill: { ...operator.skill },
    attribute: { ...operator.attribute },
  };
}

function cloneVehicleProfile(
  profile: EquipmentVehicleProfile,
): EquipmentVehicleProfile {
  return {
    ...profile,
    speed: profile.speed.map((movement) => ({ ...movement })),
    ...(profile.construction === undefined ? {} : { construction: structuredClone(profile.construction) }),
    ...(profile.features === undefined
      ? {}
      : { features: [...profile.features] }),
  };
}

function validateVehicleProfile(
  profile: unknown,
): asserts profile is EquipmentVehicleProfile {
  const violation = getCharacterAssetOperationalProfileViolations(
    { kind: "equipment", profile },
    "vehicle",
  ).find((item) => item.severity === "error");
  if (violation !== undefined) {
    throw new Error(`vehicle profile is invalid: ${violation.message}`);
  }
}

function cloneParticipants(
  participants: Readonly<Record<string, EncounterParticipant>>,
): Record<string, EncounterParticipant> {
  return Object.fromEntries(
    Object.entries(participants).map(([id, participant]) => [
      id,
      cloneParticipant(participant),
    ]),
  );
}

export class EncounterActionBudgetError extends Error {}

function createActionBudget(): ActionBudget {
  return { standard: 1, move: 1, free: 1 };
}

function cloneActionBudget(budget: ActionBudget): ActionBudget {
  return { ...budget };
}

function cloneActionBudgets(
  actionsByParticipant: Readonly<Record<string, ActionBudget>> | undefined,
): Record<string, ActionBudget> {
  if (actionsByParticipant === undefined) {
    return {};
  }

  if (
    typeof actionsByParticipant !== "object" ||
    actionsByParticipant === null
  ) {
    throw new Error("action budgets must be an object");
  }

  return Object.fromEntries(
    Object.entries(actionsByParticipant).map(([participantId, budget]) => [
      participantId,
      cloneActionBudget(budget),
    ]),
  );
}

function cloneDelayedTurns(
  delayedTurns: EncounterState["delayedTurnsByParticipant"],
): Record<
  string,
  NonNullable<EncounterState["delayedTurnsByParticipant"]>[string]
> {
  if (delayedTurns === undefined) {
    return {};
  }
  if (typeof delayedTurns !== "object" || delayedTurns === null) {
    throw new Error("delayed turns must be an object");
  }
  return Object.fromEntries(
    Object.entries(delayedTurns).map(([participantId, delayedTurn]) => {
      assertNonEmpty(
        participantId,
        "delayed turn participant id must not be empty",
      );
      if (
        typeof delayedTurn !== "object" ||
        delayedTurn === null ||
        !Number.isInteger(delayedTurn.round) ||
        delayedTurn.round < 1 ||
        !Number.isInteger(delayedTurn.initiativeIndex) ||
        delayedTurn.initiativeIndex < 0
      ) {
        throw new Error("delayed turn is invalid");
      }
      return [participantId, { ...delayedTurn }];
    }),
  );
}

function cloneReactionTriggers(
  triggers: Readonly<Record<string, EncounterReactionTrigger>> | undefined,
): Record<string, EncounterReactionTrigger> {
  if (triggers === undefined) {
    return {};
  }
  if (
    typeof triggers !== "object" ||
    triggers === null ||
    Array.isArray(triggers)
  ) {
    throw new Error("reaction trigger ledger must be an object");
  }

  return Object.fromEntries(
    Object.entries(triggers).map(([id, trigger]) => {
      validateEncounterReactionTrigger(trigger);
      if (trigger.id !== id) {
        throw new Error(
          "reaction trigger ledger key does not match trigger id",
        );
      }
      return [id, { ...trigger }];
    }),
  );
}

function cloneReactionDispatches(
  dispatches: Readonly<Record<string, EncounterReactionDispatch>> | undefined,
): Record<string, EncounterReactionDispatch> {
  if (dispatches === undefined) {
    return {};
  }
  if (
    typeof dispatches !== "object" ||
    dispatches === null ||
    Array.isArray(dispatches)
  ) {
    throw new Error("reaction dispatch ledger must be an object");
  }

  return Object.fromEntries(
    Object.entries(dispatches).map(([id, dispatch]) => {
      validateEncounterReactionDispatch(dispatch);
      if (dispatch.id !== id) {
        throw new Error("reaction dispatch ledger key does not match id");
      }
      if (
        dispatch.id !==
        getEncounterReactionDispatchId(
          dispatch.triggerId,
          dispatch.actorId,
          dispatch.powerId,
          dispatch.effectId,
        )
      ) {
        throw new Error("reaction dispatch id is not canonical");
      }
      const execution = dispatch.execution;
      if (execution !== undefined) {
        validateEncounterReactionDispatchExecution(execution);
      }
      return [
        id,
        {
          ...dispatch,
          status: dispatch.status ?? "pending",
          ...(execution === undefined ? {} : { execution: { ...execution } }),
        },
      ];
    }),
  );
}

function cloneSecondaryEffectScheduleState(
  schedule: EncounterState["secondaryEffectSchedule"],
): NonNullable<EncounterState["secondaryEffectSchedule"]> | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateSecondaryEffectScheduleState(schedule);
  return { pending: [...schedule.pending] };
}

function cloneHomingAttackScheduleState(
  schedule: EncounterState["homingAttackSchedule"],
): NonNullable<EncounterState["homingAttackSchedule"]> | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateHomingAttackScheduleState(schedule);
  return { pending: [...schedule.pending] };
}

function validateHomingAttackScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["homingAttackSchedule"]>,
): void {
  for (const item of schedule.pending) {
    const actorId = item.request.use.actorId;
    const targetId = item.request.use.targetId;
    if (!hasOwnParticipant(state.participants, actorId)) {
      throw new Error("homing attack schedule actor was not found");
    }
    if (!hasOwnParticipant(state.participants, targetId)) {
      throw new Error("homing attack schedule target was not found");
    }
  }
}

function cloneHomingMultiTargetDamageScheduleState(
  schedule: EncounterState["homingMultiTargetDamageSchedule"],
): NonNullable<EncounterState["homingMultiTargetDamageSchedule"]> | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateHomingMultiTargetDamageScheduleState(schedule);
  return { pending: [...schedule.pending] };
}

function validateHomingMultiTargetDamageScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["homingMultiTargetDamageSchedule"]>,
): void {
  for (const item of schedule.pending) {
    const firstUse = item.request.uses[0].use.use;
    if (!hasOwnParticipant(state.participants, firstUse.actorId)) {
      throw new Error(
        "homing multi-target damage schedule actor was not found",
      );
    }
    if (!hasOwnParticipant(state.participants, item.targetId)) {
      throw new Error(
        "homing multi-target damage schedule target was not found",
      );
    }
  }
}

function cloneHomingMultiTargetAfflictionScheduleState(
  schedule: EncounterState["homingMultiTargetAfflictionSchedule"],
):
  | NonNullable<EncounterState["homingMultiTargetAfflictionSchedule"]>
  | undefined {
  if (schedule === undefined) return undefined;
  validateHomingMultiTargetAfflictionScheduleState(schedule);
  return {
    pending: schedule.pending.map((item) => ({
      ...item,
      request: {
        ...item.request,
        uses: item.request.uses.map((entry) => ({
          use: {
            ...entry.use,
            use: {
              ...entry.use.use,
              rule: { ...entry.use.use.rule },
              modifiers: [...entry.use.use.modifiers],
              targetDefense: { ...entry.use.use.targetDefense },
            },
            resistanceModifiers: [...entry.use.resistanceModifiers],
          },
        })),
      },
    })),
  };
}

function validateHomingMultiTargetAfflictionScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["homingMultiTargetAfflictionSchedule"]>,
): void {
  for (const item of schedule.pending) {
    const actorId = item.request.uses[0].use.use.actorId;
    if (state.participants[actorId] === undefined) {
      throw new Error(
        "homing multi-target affliction schedule actor was not found",
      );
    }
    if (state.participants[item.targetId] === undefined) {
      throw new Error(
        "homing multi-target affliction schedule target was not found",
      );
    }
  }
}

function cloneHomingMultiTargetWeakenScheduleState(
  schedule: EncounterState["homingMultiTargetWeakenSchedule"],
): NonNullable<EncounterState["homingMultiTargetWeakenSchedule"]> | undefined {
  if (schedule === undefined) return undefined;
  validateHomingMultiTargetWeakenScheduleState(schedule);
  return {
    pending: schedule.pending.map((item) => ({
      ...item,
      request: {
        ...item.request,
        uses: item.request.uses.map((entry) => ({
          ...entry,
          use: {
            ...entry.use,
            use: {
              ...entry.use.use,
              rule: { ...entry.use.use.rule },
              modifiers: [...entry.use.use.modifiers],
              targetDefense: { ...entry.use.use.targetDefense },
            },
            resistanceModifiers: [...entry.use.resistanceModifiers],
          },
        })),
      },
    })),
  };
}

function validateHomingMultiTargetWeakenScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["homingMultiTargetWeakenSchedule"]>,
): void {
  for (const item of schedule.pending) {
    const actorId = item.request.uses[0].use.use.actorId;
    if (state.participants[actorId] === undefined) {
      throw new Error(
        "homing multi-target weaken schedule actor was not found",
      );
    }
    if (state.participants[item.targetId] === undefined) {
      throw new Error(
        "homing multi-target weaken schedule target was not found",
      );
    }
  }
}

function validateSecondaryEffectScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["secondaryEffectSchedule"]>,
): void {
  for (const item of schedule.pending) {
    const actorId = item.request.use.actorId;
    const targetId = item.request.use.targetId;
    if (!hasOwnParticipant(state.participants, actorId)) {
      throw new Error("secondary effect schedule actor was not found");
    }
    if (!hasOwnParticipant(state.participants, targetId)) {
      throw new Error("secondary effect schedule target was not found");
    }
  }
}

function cloneAfflictionRecoveryScheduleState(
  schedule: EncounterState["afflictionRecoverySchedule"],
): NonNullable<EncounterState["afflictionRecoverySchedule"]> | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateAfflictionRecoveryScheduleState(schedule);
  return { pending: [...schedule.pending] };
}

function validateAfflictionRecoveryScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["afflictionRecoverySchedule"]>,
): void {
  for (const item of schedule.pending) {
    if (!hasOwnParticipant(state.participants, item.request.actorId)) {
      throw new Error("affliction recovery schedule actor was not found");
    }
    if (!hasOwnParticipant(state.participants, item.request.targetId)) {
      throw new Error("affliction recovery schedule target was not found");
    }
  }
}

function cloneProgressiveAfflictionScheduleState(
  schedule: EncounterState["progressiveAfflictionSchedule"],
): NonNullable<EncounterState["progressiveAfflictionSchedule"]> | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateProgressiveAfflictionScheduleState(schedule);
  return { pending: [...schedule.pending] };
}

function validateProgressiveAfflictionScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["progressiveAfflictionSchedule"]>,
): void {
  for (const item of schedule.pending) {
    const actorId = item.request.actorId;
    const targetId = item.request.targetId;
    if (!hasOwnParticipant(state.participants, actorId)) {
      throw new Error("progressive affliction schedule actor was not found");
    }
    if (!hasOwnParticipant(state.participants, targetId)) {
      throw new Error("progressive affliction schedule target was not found");
    }
  }
}

function cloneProgressivePowerWeakenScheduleState(
  schedule: EncounterState["progressiveWeakenSchedule"],
): NonNullable<EncounterState["progressiveWeakenSchedule"]> | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateProgressivePowerWeakenScheduleState(schedule);
  return { pending: [...schedule.pending] };
}

function validateProgressivePowerWeakenScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["progressiveWeakenSchedule"]>,
): void {
  for (const item of schedule.pending) {
    const actorId = item.request.actorId;
    const targetId = item.request.targetId;
    if (!hasOwnParticipant(state.participants, actorId)) {
      throw new Error("progressive weaken schedule actor was not found");
    }
    if (!hasOwnParticipant(state.participants, targetId)) {
      throw new Error("progressive weaken schedule target was not found");
    }
  }
}

function cloneProgressiveSimultaneousWeakenScheduleState(
  schedule: EncounterState["progressiveSimultaneousWeakenSchedule"],
):
  | NonNullable<EncounterState["progressiveSimultaneousWeakenSchedule"]>
  | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateProgressiveSimultaneousWeakenScheduleState(schedule);
  return { pending: [...schedule.pending] };
}

function validateProgressiveSimultaneousWeakenScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<
    EncounterState["progressiveSimultaneousWeakenSchedule"]
  >,
): void {
  for (const item of schedule.pending) {
    const actorId = item.request.actorId;
    const targetId = item.request.targetId;
    if (!hasOwnParticipant(state.participants, actorId)) {
      throw new Error(
        "progressive simultaneous weaken schedule actor was not found",
      );
    }
    if (!hasOwnParticipant(state.participants, targetId)) {
      throw new Error(
        "progressive simultaneous weaken schedule target was not found",
      );
    }
  }
}

function cloneConcentrationAfflictions(
  concentrations: EncounterState["concentrationAfflictions"],
): EncounterState["concentrationAfflictions"] {
  if (concentrations === undefined) {
    return undefined;
  }
  return clonePowerConcentrationAfflictions(concentrations);
}

function cloneCloudAreaScheduleState(
  schedule: EncounterState["cloudAreaSchedule"],
): NonNullable<EncounterState["cloudAreaSchedule"]> | undefined {
  if (schedule === undefined) {
    return undefined;
  }
  validateCloudAreaScheduleState(schedule);
  return {
    version: schedule.version,
    pending: schedule.pending.map((entry) => entry.elevation === undefined
      ? entry
      : { ...entry, elevation: { ...entry.elevation } }),
  };
}

function validateCloudAreaScheduleParticipants(
  state: EncounterState,
  schedule: NonNullable<EncounterState["cloudAreaSchedule"]>,
): void {
  for (const item of schedule.pending) {
    if (!hasOwnParticipant(state.participants, item.actorId)) {
      throw new Error("Cloud schedule actor was not found");
    }
    if (!hasOwnParticipant(state.participants, item.target.targetId)) {
      throw new Error("Cloud schedule target was not found");
    }
  }
}

function cloneCloudAreaResolutions(
  resolutions: EncounterState["cloudAreaResolutions"],
): EncounterState["cloudAreaResolutions"] {
  if (resolutions === undefined) {
    return undefined;
  }
  if (!Array.isArray(resolutions)) {
    throw new Error("Cloud resolution ledger must be a list");
  }
  const ids = new Set<string>();
  return resolutions.map((resolution) => {
    validateCloudAreaResolutionRecord(resolution);
    if (ids.has(resolution.id)) {
      throw new Error("Cloud resolution ids must be unique");
    }
    ids.add(resolution.id);
    return {
      ...resolution,
      ...(resolution.elevation === undefined ? {} : { elevation: { ...resolution.elevation } }),
      ...(resolution.counter === null
        ? { counter: null }
        : { counter: { ...resolution.counter } }),
      ...(resolution.dodge === undefined
        ? {}
        : { dodge: { ...resolution.dodge } }),
    };
  });
}

function cloneVehicleManeuverResolution(
  resolution: EncounterVehicleManeuverResolution,
): EncounterVehicleManeuverResolution {
  if (typeof resolution !== "object" || resolution === null) {
    throw new Error("vehicle maneuver resolution is invalid");
  }
  const hasCheck = Object.prototype.hasOwnProperty.call(resolution, "check");
  const hasAutomaticFailure = Object.prototype.hasOwnProperty.call(
    resolution,
    "automaticFailure",
  );
  if (hasAutomaticFailure) {
    validateVehicleAutomaticFailure(resolution.automaticFailure);
    if (
      hasCheck ||
      resolution.moved !== false ||
      resolution.outcome !== "failure"
    ) {
      throw new Error(
        "vehicle maneuver automatic failure result is inconsistent",
      );
    }
    return {
      ...resolution,
      from: { ...resolution.from },
      destination: { ...resolution.destination },
      automaticFailure: { ...resolution.automaticFailure },
    };
  }
  if (
    !hasCheck ||
    typeof resolution.check !== "object" ||
    resolution.check === null
  ) {
    throw new Error("vehicle maneuver resolution has no check result");
  }
  validateVehicleManeuverCheck(resolution.check);
  const checkOutcome = resolution.check.outcome;
  if (
    (checkOutcome !== "success" && checkOutcome !== "failure") ||
    resolution.outcome !== checkOutcome ||
    resolution.moved !== (checkOutcome === "success")
  ) {
    throw new Error("vehicle maneuver outcome does not match its check result");
  }
  return {
    ...resolution,
    from: { ...resolution.from },
    destination: { ...resolution.destination },
    check: {
      ...resolution.check,
      request: {
        ...resolution.check.request,
        modifiers: resolution.check.request.modifiers.map((modifier) => ({
          ...modifier,
        })),
        target: { ...resolution.check.request.target },
      },
    },
  };
}

function validateVehicleManeuverCheck(
  check: unknown,
): asserts check is ResolutionResult {
  if (typeof check !== "object" || check === null) {
    throw new Error("vehicle maneuver check result is invalid");
  }
  const candidate = check as Record<string, unknown>;
  assertVehicleFields(
    candidate,
    [
      "request",
      "modifierTotal",
      "total",
      "margin",
      "degree",
      "outcome",
      "naturalResult",
      "explanation",
    ],
    "vehicle maneuver check result is invalid",
    [
      "request",
      "modifierTotal",
      "total",
      "margin",
      "degree",
      "outcome",
      "naturalResult",
      "explanation",
    ],
  );
  const request = candidate.request;
  if (
    typeof request !== "object" ||
    request === null ||
    Array.isArray(request)
  ) {
    throw new Error("vehicle maneuver check request is invalid");
  }
  const checkRequest = request as Record<string, unknown>;
  assertVehicleFields(
    checkRequest,
    ["kind", "checkTrait", "d20", "modifiers", "target"],
    "vehicle maneuver check request is invalid",
    ["kind", "d20", "modifiers", "target"],
  );
  const target = checkRequest.target;
  if (
    !["pericia", "ataque", "salvamento", "defesa"].includes(
      checkRequest.kind as CheckKind,
    ) ||
    (checkRequest.checkTrait !== undefined &&
      (!Object.prototype.hasOwnProperty.call(checkRequest, "checkTrait") ||
        !isCheckTrait(checkRequest.checkTrait))) ||
    !Array.isArray(checkRequest.modifiers) ||
    checkRequest.modifiers.some(
      (modifier) =>
        typeof modifier !== "object" ||
        modifier === null ||
        Array.isArray(modifier) ||
        typeof (modifier as Record<string, unknown>).label !== "string" ||
        ((modifier as Record<string, unknown>).label as string).trim() === "" ||
        !Number.isFinite((modifier as Record<string, unknown>).value),
    ) ||
    typeof target !== "object" ||
    target === null ||
    Array.isArray(target) ||
    typeof (target as Record<string, unknown>).label !== "string" ||
    ((target as Record<string, unknown>).label as string).trim() === "" ||
    !["cd", "defesa"].includes(
      (target as Record<string, unknown>).kind as string,
    )
  ) {
    throw new Error("vehicle maneuver check request is invalid");
  }
  for (const modifier of checkRequest.modifiers) {
    assertVehicleFields(
      modifier as unknown as Record<string, unknown>,
      ["label", "value"],
      "vehicle maneuver check request is invalid",
      ["label", "value"],
    );
  }
  assertVehicleFields(
    target as Record<string, unknown>,
    ["label", "value", "kind"],
    "vehicle maneuver check request is invalid",
    ["label", "value", "kind"],
  );

  let expected: ResolutionResult;
  try {
    expected = resolveCheck(request as CheckRequest);
  } catch {
    throw new Error("vehicle maneuver check request is invalid");
  }
  if (
    candidate.modifierTotal !== expected.modifierTotal ||
    candidate.total !== expected.total ||
    candidate.margin !== expected.margin ||
    candidate.degree !== expected.degree ||
    candidate.outcome !== expected.outcome ||
    candidate.naturalResult !== expected.naturalResult ||
    candidate.explanation !== expected.explanation
  ) {
    throw new Error("vehicle maneuver check result is inconsistent");
  }
}

function assertVehicleFields(
  record: Record<string, unknown>,
  allowed: readonly string[],
  message: string,
  required: readonly string[] = [],
): void {
  if (
    Reflect.ownKeys(record).some(
      (field) => typeof field !== "string" || !allowed.includes(field),
    ) ||
    required.some(
      (field) => !Object.prototype.hasOwnProperty.call(record, field),
    )
  ) {
    throw new Error(message);
  }
}

function validateVehicleAutomaticFailure(
  failure: unknown,
  allowedExtraFields: readonly string[] = [],
): asserts failure is EncounterVehicleAutomaticFailure {
  if (typeof failure !== "object" || failure === null) {
    throw new Error("vehicle automatic failure record is invalid");
  }
  const candidate = failure as Record<string, unknown>;
  assertVehicleFields(
    candidate,
    ["requiredAbilityId", "outcome", "explanation", ...allowedExtraFields],
    "vehicle automatic failure record is invalid",
  );
  if (
    typeof candidate.requiredAbilityId !== "string" ||
    candidate.requiredAbilityId.trim() === "" ||
    candidate.outcome !== "failure" ||
    typeof candidate.explanation !== "string" ||
    candidate.explanation.trim() === ""
  ) {
    throw new Error("vehicle automatic failure record is invalid");
  }
}

function validateVehiclePursuitSideCheck(
  check: EncounterVehiclePursuitSideCheck,
  participantId: string,
): void {
  if (
    typeof check !== "object" ||
    check === null ||
    Array.isArray(check) ||
    check.participantId !== participantId ||
    typeof check.participantLabel !== "string" ||
    check.participantLabel.trim() === "" ||
    typeof check.vehicleLabel !== "string" ||
    check.vehicleLabel.trim() === ""
  ) {
    throw new Error("vehicle pursuit check record is invalid");
  }
  const hasRollData = ["d20", "modifierTotal", "total", "modifiers"].some(
    (key) => Object.prototype.hasOwnProperty.call(check, key),
  );
  if (check.kind === "automatic-failure") {
    if (hasRollData) {
      throw new Error(
        "automatic vehicle pursuit failure cannot include a roll",
      );
    }
    validateVehicleAutomaticFailure(check, [
      "participantId",
      "participantLabel",
      "vehicleLabel",
      "kind",
    ]);
    assertVehicleFields(
      check as unknown as Record<string, unknown>,
      [
        "participantId",
        "participantLabel",
        "vehicleLabel",
        "kind",
        "requiredAbilityId",
        "outcome",
        "explanation",
      ],
      "vehicle pursuit check has unsupported fields",
      [
        "participantId",
        "participantLabel",
        "vehicleLabel",
        "kind",
        "requiredAbilityId",
        "outcome",
        "explanation",
      ],
    );
    return;
  }
  if (check.kind === "not-rolled") {
    if (hasRollData) {
      throw new Error("unrolled vehicle pursuit check cannot include a roll");
    }
    assertVehicleFields(
      check as unknown as Record<string, unknown>,
      ["participantId", "participantLabel", "vehicleLabel", "kind"],
      "vehicle pursuit check has unsupported fields",
      ["participantId", "participantLabel", "vehicleLabel", "kind"],
    );
    return;
  }
  if (check.kind !== undefined && check.kind !== "resolved") {
    throw new Error("vehicle pursuit check kind is invalid");
  }
  assertVehicleFields(
    check as unknown as Record<string, unknown>,
    [
      "participantId",
      "participantLabel",
      "vehicleLabel",
      "kind",
      "d20",
      "modifierTotal",
      "total",
      "modifiers",
    ],
    "vehicle pursuit check has unsupported fields",
    [
      "participantId",
      "participantLabel",
      "vehicleLabel",
      "d20",
      "modifierTotal",
      "total",
      "modifiers",
    ],
  );
  if (
    !Number.isSafeInteger(check.d20) ||
    check.d20 < 1 ||
    check.d20 > 20 ||
    !Number.isSafeInteger(check.modifierTotal) ||
    !Number.isSafeInteger(check.total) ||
    check.total !== check.d20 + check.modifierTotal ||
    !Array.isArray(check.modifiers) ||
    check.modifiers.some(
      (modifier) =>
        typeof modifier !== "object" ||
        modifier === null ||
        typeof modifier.label !== "string" ||
        modifier.label.trim() === "" ||
        !Number.isSafeInteger(modifier.value),
    ) ||
    check.modifiers.reduce((sum, modifier) => sum + modifier.value, 0) !==
      check.modifierTotal
  ) {
    throw new Error("vehicle pursuit check record is invalid");
  }
  for (const modifier of check.modifiers) {
    assertVehicleFields(
      modifier as unknown as Record<string, unknown>,
      ["label", "value"],
      "vehicle pursuit check has unsupported fields",
      ["label", "value"],
    );
  }
}

function isResolvedVehiclePursuitSide(
  check: EncounterVehiclePursuitSideCheck,
): check is Extract<EncounterVehiclePursuitSideCheck, { kind?: "resolved" }> {
  return check.kind === undefined || check.kind === "resolved";
}

function cloneVehiclePursuitResolution(
  resolution: EncounterVehiclePursuitResolution,
): EncounterVehiclePursuitResolution {
  if (
    typeof resolution !== "object" ||
    resolution === null ||
    Array.isArray(resolution) ||
    typeof resolution.pursuerParticipantId !== "string" ||
    resolution.pursuerParticipantId.trim() === "" ||
    typeof resolution.pursuedParticipantId !== "string" ||
    resolution.pursuedParticipantId.trim() === "" ||
    resolution.pursuerParticipantId === resolution.pursuedParticipantId
  ) {
    throw new Error("vehicle pursuit resolution is invalid");
  }
  assertVehicleFields(
    resolution as unknown as Record<string, unknown>,
    [
      "pursuerParticipantId",
      "pursuedParticipantId",
      "outcome",
      "winner",
      "pursuer",
      "pursued",
      "tieBreak",
    ],
    "vehicle pursuit resolution has unsupported fields",
    [
      "pursuerParticipantId",
      "pursuedParticipantId",
      "outcome",
      "winner",
      "pursuer",
      "pursued",
    ],
  );
  validateVehiclePursuitSideCheck(
    resolution.pursuer,
    resolution.pursuerParticipantId,
  );
  validateVehiclePursuitSideCheck(
    resolution.pursued,
    resolution.pursuedParticipantId,
  );

  let expectedWinner: EncounterVehiclePursuitResolution["winner"] | undefined;
  if (
    isResolvedVehiclePursuitSide(resolution.pursuer) &&
    isResolvedVehiclePursuitSide(resolution.pursued)
  ) {
    expectedWinner =
      resolution.pursuer.total !== resolution.pursued.total
        ? resolution.pursuer.total > resolution.pursued.total
          ? "pursuer"
          : "pursued"
        : resolution.pursuer.modifierTotal !== resolution.pursued.modifierTotal
          ? resolution.pursuer.modifierTotal > resolution.pursued.modifierTotal
            ? "pursuer"
            : "pursued"
          : undefined;
  } else if (
    resolution.pursuer.kind === "automatic-failure" &&
    resolution.pursued.kind === "not-rolled"
  ) {
    expectedWinner = "pursued";
  } else if (
    resolution.pursued.kind === "automatic-failure" &&
    resolution.pursuer.kind === "not-rolled"
  ) {
    expectedWinner = "pursuer";
  } else if (
    resolution.pursuer.kind === "automatic-failure" &&
    resolution.pursued.kind === "automatic-failure"
  ) {
    expectedWinner = "none";
  } else {
    throw new Error("vehicle pursuit check results are inconsistent");
  }
  if (
    resolution.winner !== "pursuer" &&
    resolution.winner !== "pursued" &&
    resolution.winner !== "none"
  ) {
    throw new Error("vehicle pursuit winner is invalid");
  }
  if (expectedWinner !== undefined && resolution.winner !== expectedWinner) {
    throw new Error("vehicle pursuit winner does not match its check results");
  }
  const expectedOutcome =
    resolution.winner === "none"
      ? "unresolved"
      : resolution.winner === "pursuer"
        ? "caught"
        : "escaped";
  if (resolution.outcome !== expectedOutcome) {
    throw new Error("vehicle pursuit outcome does not match its winner");
  }

  let tieBreak: EncounterVehiclePursuitResolution["tieBreak"];
  if (expectedWinner === undefined) {
    const record = resolution.tieBreak;
    if (
      record === undefined ||
      typeof record !== "object" ||
      record === null ||
      Array.isArray(record)
    ) {
      throw new Error("vehicle pursuit tie-break is invalid");
    }
    assertVehicleFields(
      record as unknown as Record<string, unknown>,
      ["d20", "winner"],
      "vehicle pursuit tie-break is invalid",
      ["d20", "winner"],
    );
    if (
      !Number.isSafeInteger(record.d20) ||
      record.d20 < 1 ||
      record.d20 > 20 ||
      record.winner !== (record.d20 <= 10 ? "pursuer" : "pursued") ||
      record.winner !== resolution.winner
    ) {
      throw new Error("vehicle pursuit tie-break is invalid");
    }
    tieBreak = { ...record };
  } else if (resolution.tieBreak !== undefined) {
    throw new Error("vehicle pursuit has an unexpected tie-break");
  }

  const cloneSideCheck = (
    check: EncounterVehiclePursuitSideCheck,
  ): EncounterVehiclePursuitSideCheck =>
    isResolvedVehiclePursuitSide(check)
      ? {
          ...check,
          modifiers: check.modifiers.map((modifier) => ({ ...modifier })),
        }
      : { ...check };

  return {
    ...resolution,
    pursuer: cloneSideCheck(resolution.pursuer),
    pursued: cloneSideCheck(resolution.pursued),
    ...(tieBreak === undefined ? {} : { tieBreak }),
  };
}

function validateConcentrationAfflictionParticipants(
  state: EncounterState,
  concentrations: NonNullable<EncounterState["concentrationAfflictions"]>,
): void {
  for (const concentration of concentrations) {
    if (!hasOwnParticipant(state.participants, concentration.actorId)) {
      throw new Error("concentration affliction actor was not found");
    }
    if (!hasOwnParticipant(state.participants, concentration.targetId)) {
      throw new Error("concentration affliction target was not found");
    }
  }
}

function cloneState(state: EncounterState): EncounterState {
  return {
    ...state,
    participants: cloneParticipants(state.participants),
    initiativeOrder: [...state.initiativeOrder],
    ...(state.surpriseRound === undefined
      ? {}
      : { surpriseRound: { actingIds: [...state.surpriseRound.actingIds] } }),
    actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
    ...(state.directAttackVisibility === undefined ? {} : {
      directAttackVisibility: state.directAttackVisibility.map((record) => ({
        ...record, attackerPosition: { ...record.attackerPosition }, targetPosition: { ...record.targetPosition },
      })),
    }),
    ...(state.sustainedObjectEffects === undefined ? {} : {
      sustainedObjectEffects: state.sustainedObjectEffects.reduce(
        (effects, next) => addSustainedObjectEffect(effects, next),
        [] as NonNullable<EncounterState["sustainedObjectEffects"]>,
      ),
    }),
    ...(state.confirmedMovementZones === undefined ? {} : {
      confirmedMovementZones: state.confirmedMovementZones.reduce(
        (zones, zone) => addConfirmedMovementZone(zones, zone),
        [] as NonNullable<EncounterState["confirmedMovementZones"]>,
      ),
    }),
    ...(state.lineOfEffectBlockers === undefined
      ? {}
      : {
          lineOfEffectBlockers: cloneLineOfEffectBlockers(
            state.lineOfEffectBlockers,
          ),
        }),
    ...(state.perceptionBlockers === undefined
      ? {}
      : {
          perceptionBlockers: clonePerceptionBlockers(state.perceptionBlockers),
        }),
    ...(state.delayedTurnsByParticipant === undefined
      ? {}
      : {
          delayedTurnsByParticipant: cloneDelayedTurns(
            state.delayedTurnsByParticipant,
          ),
        }),
    ...(state.cureUseTurnByParticipant === undefined
      ? {}
      : {
          cureUseTurnByParticipant: {
            ...state.cureUseTurnByParticipant,
          },
        }),
    ...(state.reactionTriggersById === undefined
      ? {}
      : {
          reactionTriggersById: cloneReactionTriggers(
            state.reactionTriggersById,
          ),
        }),
    ...(state.reactionDispatchesById === undefined
      ? {}
      : {
          reactionDispatchesById: cloneReactionDispatches(
            state.reactionDispatchesById,
          ),
        }),
    ...(state.secondaryEffectSchedule === undefined
      ? {}
      : {
          secondaryEffectSchedule: cloneSecondaryEffectScheduleState(
            state.secondaryEffectSchedule,
          ),
        }),
    ...(state.homingAttackSchedule === undefined
      ? {}
      : {
          homingAttackSchedule: cloneHomingAttackScheduleState(
            state.homingAttackSchedule,
          ),
        }),
    ...(state.homingMultiTargetDamageSchedule === undefined
      ? {}
      : {
          homingMultiTargetDamageSchedule:
            cloneHomingMultiTargetDamageScheduleState(
              state.homingMultiTargetDamageSchedule,
            ),
        }),
    ...(state.homingMultiTargetAfflictionSchedule === undefined
      ? {}
      : {
          homingMultiTargetAfflictionSchedule:
            cloneHomingMultiTargetAfflictionScheduleState(
              state.homingMultiTargetAfflictionSchedule,
            ),
        }),
    ...(state.homingMultiTargetWeakenSchedule === undefined
      ? {}
      : {
          homingMultiTargetWeakenSchedule:
            cloneHomingMultiTargetWeakenScheduleState(
              state.homingMultiTargetWeakenSchedule,
            ),
        }),
    ...(state.secondChanceApprovals === undefined ? {} : {
      secondChanceApprovals: state.secondChanceApprovals.map((entry) => ({ ...entry, focus: { ...entry.focus } })),
    }),
    ...(state.staticArraySelections === undefined ? {} : {
      staticArraySelections: state.staticArraySelections.map((entry) => ({ ...entry })),
    }),
    ...(state.minionParticipantIds === undefined ? {} : { minionParticipantIds: [...state.minionParticipantIds] }),
    ...(state.roundMovement === undefined ? {} : { roundMovement: {
      ...state.roundMovement, milliFeetById: { ...state.roundMovement.milliFeetById },
    } }),
    ...(state.takedownWindow === undefined ? {} : { takedownWindow: {
      ...state.takedownWindow, priorPosition: { ...state.takedownWindow.priorPosition },
      range: { ...state.takedownWindow.range }, descriptors: [...state.takedownWindow.descriptors],
    } }),
    ...(state.redirectAttackWindow === undefined ? {} : { redirectAttackWindow: {
      ...state.redirectAttackWindow, range: { ...state.redirectAttackWindow.range },
      descriptors: [...state.redirectAttackWindow.descriptors],
    } }),
    ...(state.redirectTricks === undefined ? {} : { redirectTricks: state.redirectTricks.map((row) => ({ ...row })) }),
    ...(state.setUpFeints === undefined ? {} : { setUpFeints: state.setUpFeints.map((row) => ({ ...row })) }),
    ...(state.lastFeint?.setUpAllyIds === undefined ? {} : { lastFeint: {
      ...state.lastFeint,
      setUpAllyIds: [...state.lastFeint.setUpAllyIds],
    } }),
    ...(state.moveBySequence === undefined ? {} : { moveBySequence: {
      ...state.moveBySequence,
      from: { ...state.moveBySequence.from },
      intermediate: { ...state.moveBySequence.intermediate },
    } }),
    ...(state.defendedWeaponWindow === undefined ? {} : { defendedWeaponWindow: { ...state.defendedWeaponWindow, options: [...state.defendedWeaponWindow.options] } }),
    ...(state.lastWeaponDefenseReaction === undefined ? {} : { lastWeaponDefenseReaction: { ...state.lastWeaponDefenseReaction } }),
    ...(state.lastSceneObjectAttack === undefined ? {} : { lastSceneObjectAttack: { ...state.lastSceneObjectAttack } }),
    ...(state.lastAid === undefined ? {} : { lastAid: { ...state.lastAid } }),
    ...(state.lastTrip === undefined ? {} : { lastTrip: { ...state.lastTrip } }),
    ...(state.lastDisarm === undefined
      ? {}
      : { lastDisarm: { ...state.lastDisarm } }),
    ...(state.concentrationAfflictions === undefined
      ? {}
      : {
          concentrationAfflictions: cloneConcentrationAfflictions(
            state.concentrationAfflictions,
          ),
        }),
    ...(state.concentrationWeakens === undefined
      ? {}
      : { concentrationWeakens: state.concentrationWeakens.map(cloneConcentrationWeakenRecord) }),
    ...(state.nullifySuppressions === undefined
      ? {}
      : { nullifySuppressions: state.nullifySuppressions.map(cloneNullifySuppression) }),
    ...(state.afflictionRecoverySchedule === undefined
      ? {}
      : {
          afflictionRecoverySchedule: cloneAfflictionRecoveryScheduleState(
            state.afflictionRecoverySchedule,
          ),
        }),
    ...(state.progressiveAfflictionSchedule === undefined
      ? {}
      : {
          progressiveAfflictionSchedule:
            cloneProgressiveAfflictionScheduleState(
              state.progressiveAfflictionSchedule,
            ),
        }),
    ...(state.progressiveWeakenSchedule === undefined
      ? {}
      : {
          progressiveWeakenSchedule: cloneProgressivePowerWeakenScheduleState(
            state.progressiveWeakenSchedule,
          ),
        }),
    ...(state.progressiveSimultaneousWeakenSchedule === undefined
      ? {}
      : {
          progressiveSimultaneousWeakenSchedule:
            cloneProgressiveSimultaneousWeakenScheduleState(
              state.progressiveSimultaneousWeakenSchedule,
            ),
        }),
    ...(state.lastPerceptionArea === undefined ? {} : {
      lastPerceptionArea: clonePerceptionAreaReceipt(state.lastPerceptionArea),
    }),
    ...(state.lastElevatedArea === undefined ? {} : {
      lastElevatedArea: cloneElevatedAreaReceipt(state.lastElevatedArea),
    }),
    ...(state.cloudAreaSchedule === undefined
      ? {}
      : {
          cloudAreaSchedule: cloneCloudAreaScheduleState(
            state.cloudAreaSchedule,
          ),
        }),
    ...(state.cloudAreaResolutions === undefined
      ? {}
      : {
          cloudAreaResolutions: cloneCloudAreaResolutions(
            state.cloudAreaResolutions,
          ),
        }),
    ...(state.lastVehicleManeuver === undefined
      ? {}
      : {
          lastVehicleManeuver: cloneVehicleManeuverResolution(
            state.lastVehicleManeuver,
          ),
        }),
    ...(state.lastVehiclePursuit === undefined
      ? {}
      : {
          lastVehiclePursuit: cloneVehiclePursuitResolution(
            state.lastVehiclePursuit,
          ),
        }),
  };
}

function sortParticipantIds(
  participants: Readonly<Record<string, EncounterParticipant>>,
): string[] {
  return Object.values(participants)
    .sort(compareInitiativeParticipants)
    .map((participant) => participant.id);
}

function hasOwnParticipant(
  participants: Readonly<Record<string, EncounterParticipant>>,
  participantId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(participants, participantId);
}

function assertValidInitiativeOrder(state: EncounterState): void {
  const createdIds = new Set(listCreatedObjectParticipantIds(state));
  const participantIds = Object.keys(state.participants).filter((id) => !createdIds.has(id));
  const order = state.initiativeOrder;
  const uniqueIds = new Set(order);

  if (
    order.length !== participantIds.length ||
    uniqueIds.size !== order.length ||
    order.some(
      (participantId) => createdIds.has(participantId) || !hasOwnParticipant(state.participants, participantId),
    )
  ) {
    throw new Error("initiative order must match participants");
  }
}

function defaultInitiativeRoller(): number {
  return Math.floor(Math.random() * 20) + 1;
}

function chooseCombatants(state: EncounterState, combatantIds?: readonly string[]): EncounterState {
  if (combatantIds === undefined) return state;
  const selected = new Set(combatantIds);
  if (selected.size === 0 || selected.size !== combatantIds.length ||
      combatantIds.some((id) => !hasOwnParticipant(state.participants, id) || state.participants[id].kind === "object")) {
    throw new Error("Escolha ao menos um personagem desta mesa para o combate.");
  }
  return {
    ...state,
    participants: Object.fromEntries(Object.entries(state.participants).map(([id, participant]) => {
      const { sceneOnly: _sceneOnly, ...entry } = participant;
      return [id, entry.kind === "object" || selected.has(id) ? entry : { ...entry, sceneOnly: true as const }];
    })),
  };
}

export function startEncounterStateWithInitiative(
  state: EncounterState,
  roller: InitiativeRoller = defaultInitiativeRoller,
  awareness?: readonly EncounterAwarenessChoice[],
  combatantIds?: readonly string[],
  observeRolls?: (roll: import("./initiative").ResolvedInitiativeDice) => void,
): { state: EncounterState; changed: boolean } {
  if (state.started) return { state, changed: false };
  const scoped = chooseCombatants(state, combatantIds);
  const notEnrolled = scoped.initiativeOrder.filter((id) => scoped.participants[id]?.sceneOnly);

  const resolution = resolveStartInitiative(
    Object.values(scoped.participants).filter((participant) => !participant.sceneOnly),
    roller,
    observeRolls,
  );
  const resolvedById = new Map(
    resolution.participants.map(
      (participant) => [participant.id, participant] as const,
    ),
  );
  const participants = Object.fromEntries(
    Object.entries(scoped.participants).map(([participantId, participant]) => {
      if (participant.sceneOnly) return [participantId, participant];
      const resolved = resolvedById.get(participantId);
      if (resolved === undefined) {
        throw new Error("initiative resolution omitted a participant");
      }
      const nextParticipant: EncounterParticipant = {
        ...participant,
        initiative: resolved.initiative,
        ...(resolved.initiativeTieBreak === undefined
          ? {}
          : { initiativeTieBreak: resolved.initiativeTieBreak }),
        ...(resolved.initiativeCheckSkipped === undefined
          ? {}
          : { initiativeCheckSkipped: resolved.initiativeCheckSkipped }),
      };
      validateParticipant(nextParticipant);
      return [participantId, nextParticipant];
    }),
  );
  return applyEncounterEvent(
    {
      ...scoped,
      participants,
      initiativeOrder: [...resolution.initiativeOrder, ...notEnrolled],
    },
    { type: "start-encounter", awareness },
  );
}

export function assertEncounterTeamAttackAllowed(
  state: EncounterState,
  participantIds: readonly string[],
): void {
  if (!state.started) {
    throw new Error("encounter must be started before spending a Team Attack");
  }
  assertValidInitiativeOrder(state);
  if (!Array.isArray(participantIds) || participantIds.length < 2) {
    throw new Error("team attack requires at least two participants");
  }
  const uniqueIds = new Set<string>();
  for (const participantId of participantIds) {
    assertNonEmpty(
      participantId,
      "team attack participant id must not be empty",
    );
    if (uniqueIds.has(participantId)) {
      throw new Error("team attack participant ids must be unique");
    }
    uniqueIds.add(participantId);
    if (!hasOwnParticipant(state.participants, participantId)) {
      throw new Error("team attack participant was not found");
    }
    if (!canTakeInitiativeTurn(state, participantId)) {
      throw new Error("an inanimate object cannot contribute to a team attack");
    }
  }

  const activeParticipantId = state.activeParticipantId;
  if (activeParticipantId === null || !uniqueIds.has(activeParticipantId)) {
    throw new Error("team attack active participant must be included");
  }
  const activeIndex = state.initiativeOrder.indexOf(activeParticipantId);
  if (activeIndex === -1) {
    throw new Error(
      "team attack active participant is not in initiative order",
    );
  }
  const actionsByParticipant = getValidActionBudgets(state);
  const delayedTurns = state.delayedTurnsByParticipant;
  for (const participantId of participantIds) {
    const initiativeIndex = state.initiativeOrder.indexOf(participantId);
    if (initiativeIndex > activeIndex) {
      throw new Error("team attack active participant must be the slowest");
    }
    if (actionsByParticipant[participantId].standard < 1) {
      throw new Error("standard action has no remaining balance");
    }
    if (participantId === activeParticipantId) continue;
    const delayedTurn = delayedTurns?.[participantId];
    if (delayedTurn === undefined || delayedTurn.round !== state.round) {
      throw new Error("team attack participant must have delayed");
    }
    if (delayedTurn.initiativeIndex !== initiativeIndex) {
      throw new Error("team attack delayed initiative does not match");
    }
  }
}

function withParticipant(
  participants: Readonly<Record<string, EncounterParticipant>>,
  participantId: string,
  participant: EncounterParticipant,
): Record<string, EncounterParticipant> {
  return Object.fromEntries([
    ...Object.entries(participants),
    [participantId, participant],
  ]);
}

function assertNotStarted(state: EncounterState): void {
  if (state.started) {
    throw new Error("encounter has already started");
  }
}

function assertValidActionType(
  value: unknown,
): asserts value is EncounterActionType {
  if (!ACTION_TYPES.includes(value as EncounterActionType)) {
    throw new Error("encounter action type is invalid");
  }
}

export function validateEncounterActionNature(
  value: unknown,
  message = "encounter action nature is invalid",
): asserts value is EncounterActionNature | undefined {
  if (
    value !== undefined &&
    !ACTION_NATURES.includes(value as EncounterActionNature)
  ) {
    throw new Error(message);
  }
}

function assertValidActionConversion(event: {
  from: unknown;
  to: unknown;
}): void {
  if (event.from !== "standard" || event.to !== "move") {
    throw new Error("action conversion is invalid");
  }
}

function assertValidActionGrant(event: {
  actionType: unknown;
  source: unknown;
}): asserts event is {
  actionType: EncounterGrantableActionType;
  source: "extra-effort";
} {
  if (event.source !== "extra-effort") {
    throw new Error("action grant source is invalid");
  }
  if (
    !GRANTABLE_ACTION_TYPES.includes(
      event.actionType as EncounterGrantableActionType,
    )
  ) {
    throw new Error("action grant type is invalid");
  }
}

function assertValidActionBudget(budget: ActionBudget): void {
  if (
    typeof budget !== "object" ||
    budget === null ||
    BUDGET_ACTION_TYPES.some(
      (actionType) =>
        !Object.prototype.hasOwnProperty.call(budget, actionType) ||
        !Number.isInteger(budget[actionType]) ||
        budget[actionType] < 0,
    )
  ) {
    throw new Error("action budget is invalid");
  }
}

function assertEmptyPreStartActionBudgets(state: EncounterState): void {
  const actionsByParticipant = state.actionsByParticipant;
  if (actionsByParticipant === undefined) {
    return;
  }

  if (
    typeof actionsByParticipant !== "object" ||
    actionsByParticipant === null
  ) {
    throw new Error("action budgets must be an object");
  }

  if (Object.keys(actionsByParticipant).length > 0) {
    throw new Error("action budgets must be empty before starting");
  }
}

function getValidActionBudgets(
  state: EncounterState,
): Readonly<Record<string, ActionBudget>> {
  const actionsByParticipant = state.actionsByParticipant;
  if (
    typeof actionsByParticipant !== "object" ||
    actionsByParticipant === null
  ) {
    throw new Error("action budgets are required for a started encounter");
  }

  const createdIds = new Set(listCreatedObjectParticipantIds(state));
  const participantIds = Object.keys(state.participants).filter((id) => !createdIds.has(id));
  const budgetIds = Object.keys(actionsByParticipant);
  if (
    budgetIds.length !== participantIds.length ||
    participantIds.some(
      (participantId) =>
        !Object.prototype.hasOwnProperty.call(
          actionsByParticipant,
          participantId,
        ),
    )
  ) {
    throw new Error("action budgets must match participants");
  }

  for (const participantId of participantIds) {
    assertValidActionBudget(actionsByParticipant[participantId]);
  }

  return actionsByParticipant;
}

export function createEncounterState(id: string): EncounterState {
  assertNonEmpty(id, "encounter id must be a non-empty string");

  return {
    id,
    started: false,
    round: 0,
    participants: {},
    initiativeOrder: [],
    activeParticipantId: null,
    actionsByParticipant: {},
  };
}

export function declarePowerAttackManeuver(
  state: EncounterState,
  participantId: string,
  penalty: number,
  session?: SessionState,
): EncounterState {
  if (!state.started) {
    throw new Error("encounter must be started before declaring Power Attack");
  }
  assertNonEmpty(
    participantId,
    "Power Attack participant id must be non-empty",
  );
  if (state.activeParticipantId !== participantId) {
    throw new Error("Power Attack can only be declared on the active turn");
  }
  if (!Number.isInteger(penalty) || penalty < 1 || penalty > 5) {
    throw new Error("Power Attack penalty must be between 1 and 5");
  }
  const participant = state.participants[participantId];
  if (participant === undefined || participant.kind === "object") {
    throw new Error("Power Attack requires a character participant");
  }
  if (participant.powerAttackManeuver !== undefined) {
    throw new Error("Power Attack cannot be changed before the next turn");
  }
  if (getAttackTradeoffStance(session, participantId))
    throw new Error("Não combine esta manobra com Ataque Poderoso.");


  const nextState = cloneState(state);
  return {
    ...nextState,
    participants: {
      ...nextState.participants,
      [participantId]: {
        ...nextState.participants[participantId]!,
        powerAttackManeuver: { penalty },
      },
    },
  };
}

function applyEncounterEvents(
  state: EncounterState,
  events: readonly EncounterEvent[],
): { state: EncounterState; changed: boolean } {
  let nextState = state;
  let changed = false;
  for (const event of events) {
    const result = applyEncounterEvent(nextState, event);
    nextState = result.state;
    changed = changed || result.changed;
  }
  return { state: nextState, changed };
}

function withoutAimParticipant(
  state: EncounterState,
  participantId: string,
): EncounterState {
  const current = state.participants[participantId];
  if (!current?.aimManeuver) return state;
  const participant = { ...current };
  delete participant.aimManeuver;
  return {
    ...state,
    participants: { ...state.participants, [participantId]: participant },
  };
}

function reconcileSlamMovementProof(state: EncounterState, event: EncounterEvent): EncounterState {
  const proof = state.verifiedMovementByParticipant;
  if (!proof) return state;

  // A checked move belongs to the current turn and to the position it reached.
  // Remove a stale proof before a later map edit can put the token back there.
  const participantId = state.activeParticipantId;
  const active = participantId && Object.hasOwn(proof, participantId) ? proof[participantId] : undefined;
  const position = participantId && state.participants[participantId]?.position;
  const valid = event.type !== "advance-turn" && event.type !== "delay-turn" &&
    active?.round === state.round && active?.destination !== undefined &&
    position && active.destination.x === position.x && active.destination.y === position.y;
  if (valid && participantId && active) {
    if (Object.keys(proof).length === 1) return state;
    return { ...state, verifiedMovementByParticipant: { [participantId]: active } };
  }
  const next = { ...state };
  delete next.verifiedMovementByParticipant;
  return next;
}

/** Placement controls never grant permission to move another locked anchor
 * indirectly (e.g. by moving a carrier with a locked passenger). */
export class TabletopPositionLockError extends Error {
  constructor(message = "A posição desta peça está travada. O mestre precisa destravá-la.") { super(message); }
}

export function assertEncounterAnchorsUnchanged(before: EncounterState, after: EncounterState): void {
  if (before.participants === after.participants) return;
  const same = (a: EncounterPosition | undefined, b: EncounterPosition | undefined) =>
    a?.x === b?.x && a?.y === b?.y;
  for (const [id, old] of Object.entries(before.participants)) {
    if (!old.positionLocked && !old.vehiclePositionLocked) continue;
    const next = Object.hasOwn(after.participants, id) ? after.participants[id] : undefined;
    // Deleting a piece is a separate, already authorized operation.
    if (!next) continue;
    if ((old.positionLocked && !same(old.position, next.position)) ||
        (old.vehiclePositionLocked && !same(old.vehiclePosition, next.vehiclePosition))) {
      throw new TabletopPositionLockError();
    }
  }
}

export function applyEncounterEvent(
  state: EncounterState,
  event: EncounterEvent,
  session?: SessionState,
): { state: EncounterState; changed: boolean } {
  const reduced = reduceEncounterEvent(state, event, session);
  assertEncounterAnchorsUnchanged(state, reduced.state);
  const reconciled = reduced.changed
    ? reconcileSlamMovementProof(
        trackRoundMovement(state, pruneRedirectTricks(pruneEncounterSetUpFeints(reconcileMoveBySequence(reduced.state, event)))),
        event,
      )
    : reduced.state;
  const result = reconciled === reduced.state ? reduced : { ...reduced, state: reconciled };
  if (!result.changed || !result.state.directAttackVisibility?.length) return result;
  const current = result.state.directAttackVisibility.filter((row) => {
    const from = result.state.participants[row.attackerId]?.position;
    const to = result.state.participants[row.targetId]?.position;
    return from?.x === row.attackerPosition.x && from?.y === row.attackerPosition.y &&
      to?.x === row.targetPosition.x && to?.y === row.targetPosition.y;
  });
  if (current.length === result.state.directAttackVisibility.length) return result;
  return { ...result, state: { ...result.state, directAttackVisibility: current } };
}

function reduceEncounterEvent(
  state: EncounterState,
  event: EncounterEvent,
  session?: SessionState,
): { state: EncounterState; changed: boolean } {
  if (typeof event !== "object" || event === null) {
    throw new Error("encounter event must be an object");
  }
  validateVehiclePassengerRelationships(state.participants);

  if (
    "participantId" in event &&
    state.participants[event.participantId]?.remoteCampaignVehicle &&
    event.type !== "set-position-lock" &&
    event.type !== "move-vehicle" &&
    event.type !== "vehicle-maneuver" &&
    event.type !== "remove-participant"
  ) {
    throw new Error(
      "this action would require an operator deployed in the encounter",
    );
  }
  if (
    event.type === "resolve-vehicle-pursuit" &&
    (state.participants[event.pursuerParticipantId]?.remoteCampaignVehicle ||
      state.participants[event.pursuedParticipantId]?.remoteCampaignVehicle)
  ) {
    throw new Error(
      "resolve the campaign remote vehicle with its movement or maneuver action",
    );
  }

  switch (event.type) {
    case "add-participant": {
      if (state.started && event.participant.kind !== "object" && event.participant.sceneOnly !== true) assertNotStarted(state);
      if (!state.started) assertEmptyPreStartActionBudgets(state);
      validateParticipant(event.participant);
      if (event.participant.grabHold !== undefined || event.participant.readiedAction !== undefined)
        throw new Error("participant cannot enter with an active maneuver");

      if (hasOwnParticipant(state.participants, event.participant.id)) {
        throw new Error("participant id must be unique");
      }

      const participants = withParticipant(
        cloneParticipants(state.participants),
        event.participant.id,
        cloneParticipant(event.participant),
      );
      validateVehiclePassengerRelationships(participants);
      return {
        state: {
          ...state,
          participants,
          initiativeOrder: state.started
            ? [...state.initiativeOrder, event.participant.id]
            : sortParticipantIds(participants),
          actionsByParticipant: state.started
            ? { ...cloneActionBudgets(state.actionsByParticipant), [event.participant.id]: { standard: 0, move: 0, free: 0 } }
            : cloneActionBudgets(state.actionsByParticipant),
        },
        changed: true,
      };
    }

    case "seize-initiative": {
      assertNotStarted(state);
      assertEmptyPreStartActionBudgets(state);
      assertNonEmpty(
        event.participantId,
        "Seize Initiative participant id must be non-empty",
      );
      const participant = state.participants[event.participantId];
      if (participant === undefined) {
        throw new Error("participant was not found");
      }
      if (
        participant.kind === "object" ||
        participant.characterId === undefined ||
        participant.canSeizeInitiative !== true
      ) {
        throw new Error("participant does not have Seize Initiative");
      }
      if (participant.seizeInitiativeUsed === true) {
        throw new Error("participant already used Seize Initiative");
      }
      const participants = {
        ...cloneParticipants(state.participants),
        [event.participantId]: {
          ...cloneParticipant(participant),
          seizeInitiativeUsed: true,
        },
      };
      return {
        state: {
          ...state,
          participants,
          initiativeOrder: sortParticipantIds(participants),
        },
        changed: true,
      };
    }

    case "remove-participant": {
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertNotStarted(state);
      assertEmptyPreStartActionBudgets(state);

      if (!hasOwnParticipant(state.participants, event.participantId)) {
        return { state, changed: false };
      }
      if (
        getVehiclePassengerParticipantIds(
          state.participants,
          event.participantId,
        ).length > 0
      ) {
        throw new Error(
          "vehicle cannot be removed while passengers are onboard",
        );
      }

      const participants = Object.fromEntries(
        Object.entries(state.participants)
          .filter(([participantId]) => participantId !== event.participantId)
          .map(([participantId, participant]) => [
            participantId,
            cloneParticipant(participant),
          ]),
      );
      validateVehiclePassengerRelationships(participants);
      const remainingPerceptionBlockers = state.perceptionBlockers?.filter(
        (blocker) => blocker.participantId !== event.participantId,
      );
      const authority = state.constructAuthorityById
        ? { ...state.constructAuthorityById }
        : undefined;
      const history = [...(state.constructControlHistory ?? [])];
      if (authority) {
        delete authority[event.participantId];
        for (const [participantId, control] of Object.entries(authority)) {
          if (control.ownerParticipantId !== event.participantId) continue;
          const revoked = { ...control, ownerParticipantId: null };
          authority[participantId] = revoked;
          history.push({
            kind: "authority",
            participantId,
            actorUserId: null,
            round: state.round,
            authority: revoked,
          });
        }
      }
      const nextState: EncounterState = {
        ...state,
        participants,
        initiativeOrder: sortParticipantIds(participants),
        actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
        ...(authority === undefined
          ? {}
          : { constructAuthorityById: authority }),
        ...(history.length === 0
          ? {}
          : { constructControlHistory: history.slice(-100) }),
      };
      if (
        remainingPerceptionBlockers === undefined ||
        remainingPerceptionBlockers.length === 0
      ) {
        delete nextState.perceptionBlockers;
      } else {
        nextState.perceptionBlockers = clonePerceptionBlockers(
          remainingPerceptionBlockers,
        );
      }
      return {
        state: nextState,
        changed: true,
      };
    }

    case "set-minion-category": {
      const { participantId, minion } = event;
      const row = hasOwnParticipant(state.participants, participantId) ? state.participants[participantId] : undefined;
      if (!row?.characterId || row.kind === "object" || typeof minion !== "boolean")
        throw new Error("Só um personagem com ficha pode ser classificado como capanga.");
      const before = state.minionParticipantIds ?? [];
      if (before.includes(participantId) === minion) return { state, changed: false };
      const next = minion ? [...before, participantId] : before.filter((id) => id !== participantId);
      return { changed: true, state: { ...state, minionParticipantIds: next } };
    }

    case "set-initiative": {
      assertNotStarted(state);
      assertEmptyPreStartActionBudgets(state);
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertInteger(
        event.initiative,
        "participant initiative must be a finite integer",
      );
      if (event.tiebreaker !== undefined) {
        assertInteger(
          event.tiebreaker,
          "participant tiebreaker must be a finite integer",
        );
      }

      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      const participant = state.participants[event.participantId];

      const participants = cloneParticipants(state.participants);
      const updatedParticipant = {
        ...participant,
        initiative: event.initiative,
        ...(event.tiebreaker === undefined
          ? {}
          : { tiebreaker: event.tiebreaker }),
      };
      const updatedParticipants = withParticipant(
        participants,
        event.participantId,
        updatedParticipant,
      );
      return {
        state: {
          ...state,
          participants: updatedParticipants,
          initiativeOrder: sortParticipantIds(updatedParticipants),
          actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
        },
        changed: true,
      };
    }

    case "set-position-lock": {
      const participant = Object.hasOwn(state.participants, event.participantId) ? state.participants[event.participantId] : undefined;
      const remote = event.anchor === "remote-vehicle";
      if (!participant || (remote ? !participant.vehiclePosition : !participant.position)) {
        throw new TabletopPositionLockError("Posicione a peça no mapa antes de travá-la.");
      }
      const flag = remote ? "vehiclePositionLocked" : "positionLocked";
      if ((participant[flag] === true) === event.locked) return { state, changed: false };
      const next = { ...participant };
      if (event.locked) next[flag] = true;
      else delete next[flag];
      return { state: { ...state, participants: { ...state.participants, [event.participantId]: next } }, changed: true };
    }

    case "set-position": {
      if (isCreatedObjectParticipant(state, event.participantId))
        throw new Error("Um objeto sustentado por Criar permanece onde apareceu.");

      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      if (event.position !== null) {
        validatePosition(event.position);
      }

      const participants = cloneParticipants(state.participants);
      const participant = participants[event.participantId];
      if (participant.ridingVehicleParticipantId !== undefined) {
        throw new Error(
          "passenger must leave the vehicle before changing position",
        );
      }
      if (
        event.position === null &&
        participant.vehicleControlMode !== "remote" &&
        getVehiclePassengerParticipantIds(participants, event.participantId)
          .length > 0
      ) {
        throw new Error("vehicle with passengers must keep a position");
      }
      const updatedParticipant =
        event.position === null
          ? (() => {
              const withoutPosition = { ...participant };
              delete withoutPosition.position;
              return withoutPosition;
            })()
          : {
              ...participant,
              position: clonePosition(event.position),
            };

      let updatedParticipants = withParticipant(
        participants,
        event.participantId,
        updatedParticipant,
      );
      if (
        event.position !== null &&
        participant.vehicleControlMode !== "remote"
      ) {
        updatedParticipants = withVehiclePassengerPositions(
          updatedParticipants,
          event.participantId,
          event.position,
        );
      }
      validateVehiclePassengerRelationships(updatedParticipants);
      return {
        state: {
          ...state,
          participants: updatedParticipants,
          actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
        },
        changed: true,
      };
    }

    case "set-vehicle-position": {
      assertNonEmpty(
        event.participantId,
        "vehicle position participant id must be a non-empty string",
      );
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("vehicle position participant was not found");
      }
      if (event.position !== null) {
        validatePosition(event.position);
      }

      const participant = state.participants[event.participantId];
      const updatedParticipant = withRemoteVehiclePosition(
        participant,
        event.position,
      );
      if (updatedParticipant === participant) {
        return { state, changed: false };
      }
      validateParticipant(updatedParticipant);
      const participants = cloneParticipants(state.participants);
      participants[event.participantId] = cloneParticipant(updatedParticipant);
      const updatedParticipants =
        event.position === null
          ? participants
          : withVehiclePassengerPositions(
              participants,
              event.participantId,
              event.position,
            );
      validateVehiclePassengerRelationships(updatedParticipants);
      return {
        state: { ...state, participants: updatedParticipants },
        changed: true,
      };
    }

    case "move-vehicle": {
      if (!state.started) {
        throw new Error("encounter must be started before moving a vehicle");
      }
      assertNonEmpty(
        event.participantId,
        "vehicle movement participant id must be a non-empty string",
      );
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("vehicle movement participant was not found");
      }
      if (state.activeParticipantId !== event.participantId) {
        throw new Error("only the active participant can move a vehicle");
      }

      assertSessionActionAllowed(session, event.participantId, "move");

      const participant = state.participants[event.participantId];
      if (
        typeof participant.vehicleAssetId !== "string" ||
        participant.vehicleAssetId.trim() === ""
      ) {
        throw new Error("vehicle movement requires an attached vehicle");
      }
      if (participant.vehicleProfile?.kind !== "vehicle") {
        throw new Error("vehicle movement requires a vehicle profile");
      }
      if (
        event.controlMode !== undefined &&
        !isEncounterVehicleControlMode(event.controlMode)
      ) {
        throw new Error("vehicle control mode is invalid");
      }
      const control = resolveVehicleControl(participant, event.controlMode);
      const movement = getEffectiveVehicleMovements(participant.vehicleProfile).find(
        (candidate) => candidate.mode === event.mode,
      );
      if (movement === undefined) {
        throw new Error("vehicle movement mode is unavailable");
      }
      validatePosition(event.position);
      if (
        control.origin.x === event.position.x &&
        control.origin.y === event.position.y
      ) {
        throw new Error("vehicle movement destination must change position");
      }
      if (
        !isWithinVehicleMovementRange(
          control.origin,
          event.position,
          movement.rank,
        )
      ) {
        throw new Error(
          `vehicle movement exceeds the selected Speed distance of ${getVehicleMovementDistanceFeet(movement.rank)} feet`,
        );
      }

      const currentActionsByParticipant = getValidActionBudgets(state);
      const budget = currentActionsByParticipant[event.participantId];
      if (budget.move === 0) {
        throw new Error("move action has no remaining balance");
      }

      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.participantId] = {
        ...budget,
        move: budget.move - 1,
      };
      const participants = cloneParticipants(state.participants);
      const updatedParticipant = withVehicleControlPosition(
        participant,
        control.mode,
        event.position,
      );
      validateParticipant(updatedParticipant);
      participants[event.participantId] = updatedParticipant;
      const updatedParticipants = withVehiclePassengerPositions(
        participants,
        event.participantId,
        event.position,
      );
      validateVehiclePassengerRelationships(updatedParticipants);
      return {
        state: {
          ...state,
          participants: updatedParticipants,
          actionsByParticipant,
        },
        changed: true,
      };
    }

    case "vehicle-maneuver": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before maneuvering a vehicle",
        );
      }
      assertNonEmpty(
        event.participantId,
        "vehicle maneuver participant id must be a non-empty string",
      );
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("vehicle maneuver participant was not found");
      }
      if (state.activeParticipantId !== event.participantId) {
        throw new Error("only the active participant can maneuver a vehicle");
      }

      assertSessionActionAllowed(session, event.participantId, "move");

      const participant = state.participants[event.participantId];
      if (
        typeof participant.vehicleAssetId !== "string" ||
        participant.vehicleAssetId.trim() === ""
      ) {
        throw new Error("vehicle maneuver requires an attached vehicle");
      }
      if (participant.vehicleProfile?.kind !== "vehicle") {
        throw new Error("vehicle maneuver requires a vehicle profile");
      }
      if (participant.vehicleOperator === undefined) {
        throw new Error(
          "vehicle maneuver requires a frozen Vehicles operator snapshot",
        );
      }
      if (
        event.controlMode !== undefined &&
        !isEncounterVehicleControlMode(event.controlMode)
      ) {
        throw new Error("vehicle control mode is invalid");
      }
      const control = resolveVehicleControl(participant, event.controlMode);
      const movement = getEffectiveVehicleMovements(participant.vehicleProfile).find(
        (candidate) => candidate.mode === event.mode,
      );
      if (movement === undefined) {
        throw new Error("vehicle maneuver mode is unavailable");
      }
      validatePosition(event.position);
      if (
        control.origin.x === event.position.x &&
        control.origin.y === event.position.y
      ) {
        throw new Error("vehicle maneuver destination must change position");
      }
      if (
        !isWithinVehicleMovementRange(
          control.origin,
          event.position,
          movement.rank,
        )
      ) {
        throw new Error(
          `vehicle maneuver exceeds the selected Speed distance of ${getVehicleMovementDistanceFeet(movement.rank)} feet`,
        );
      }

      const currentActionsByParticipant = getValidActionBudgets(state);
      const budget = currentActionsByParticipant[event.participantId];
      if (budget.move === 0) {
        throw new Error("move action has no remaining balance");
      }

      const definition = getVehicleManeuverDefinition(event.maneuverId);
      if (
        event.d20 !== undefined &&
        (!Number.isInteger(event.d20) || event.d20 < 1 || event.d20 > 20)
      ) {
        throw new Error("vehicle maneuver d20 must be an integer from 1 to 20");
      }
      const skillOutcome = resolveCharacterSkillCheckOutcome(
        {
          skillId: participant.vehicleOperator.skill.id,
          skills: [participant.vehicleOperator.skill],
          attributes: [participant.vehicleOperator.attribute],
          ...(session === undefined
            ? {}
            : { session, participantId: event.participantId }),
          target: {
            label: `CD ${definition.difficultyClass} · ${definition.label}`,
            value: definition.difficultyClass,
            kind: "cd",
          },
        },
        event.d20 === undefined ? undefined : () => event.d20 as number,
      );

      const moved =
        skillOutcome.kind === "resolved" &&
        skillOutcome.result.skill.check.outcome === "success";
      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.participantId] = {
        ...budget,
        move: budget.move - 1,
      };
      const participants = cloneParticipants(state.participants);
      const updatedParticipant = withVehicleControlPosition(
        participant,
        control.mode,
        moved ? event.position : control.origin,
      );
      validateParticipant(updatedParticipant);
      participants[event.participantId] = updatedParticipant;
      const updatedParticipants = withVehiclePassengerPositions(
        participants,
        event.participantId,
        moved ? event.position : control.origin,
      );
      validateVehiclePassengerRelationships(updatedParticipants);
      const maneuverResult = {
        participantId: event.participantId,
        maneuverId: event.maneuverId,
        mode: event.mode,
        from: clonePosition(control.origin),
        destination: clonePosition(event.position),
      };
      const lastVehicleManeuver: EncounterVehicleManeuverResolution =
        skillOutcome.kind === "resolved"
          ? {
              ...maneuverResult,
              moved,
              outcome: skillOutcome.result.skill.check.outcome,
              check: skillOutcome.result.skill.check,
            }
          : {
              ...maneuverResult,
              moved: false,
              outcome: "failure",
              automaticFailure: {
                requiredAbilityId: skillOutcome.requiredAbilityId,
                outcome: skillOutcome.outcome,
                explanation: skillOutcome.explanation,
              },
            };
      return {
        state: {
          ...state,
          participants: updatedParticipants,
          actionsByParticipant,
          lastVehicleManeuver,
        },
        changed: true,
      };
    }

    case "resolve-vehicle-pursuit": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before resolving a vehicle pursuit",
        );
      }
      assertNonEmpty(
        event.pursuerParticipantId,
        "vehicle pursuit pursuer id must be a non-empty string",
      );
      assertNonEmpty(
        event.pursuedParticipantId,
        "vehicle pursuit pursued id must be a non-empty string",
      );
      if (event.pursuerParticipantId === event.pursuedParticipantId) {
        throw new Error("vehicle pursuit requires two different participants");
      }
      if (
        !hasOwnParticipant(state.participants, event.pursuerParticipantId) ||
        !hasOwnParticipant(state.participants, event.pursuedParticipantId)
      ) {
        throw new Error("vehicle pursuit participant was not found");
      }
      if (state.activeParticipantId !== event.pursuerParticipantId) {
        throw new Error("only the active participant can start a pursuit");
      }

      assertSessionActionAllowed(session, event.pursuerParticipantId, "move");

      const pursuer = state.participants[event.pursuerParticipantId];
      const pursued = state.participants[event.pursuedParticipantId];
      const getOperator = (participant: EncounterParticipant) => {
        if (
          participant.kind === "object" ||
          participant.characterId === undefined ||
          typeof participant.vehicleAssetId !== "string" ||
          participant.vehicleAssetId.trim() === "" ||
          participant.vehicleProfile?.kind !== "vehicle"
        ) {
          throw new Error(
            "vehicle pursuit requires two participants with attached vehicles",
          );
        }
        const operator = participant.vehicleOperator;
        if (
          operator === undefined ||
          operator.skill.id !== "VEICULOS" ||
          operator.skill.attribute !== "DES" ||
          operator.attribute.id !== "DES" ||
          operator.skill.onlyTrained !== true ||
          typeof operator.skill.value !== "number" ||
          !Number.isSafeInteger(operator.skill.value) ||
          operator.skill.value <= 0
        ) {
          throw new Error(
            "vehicle pursuit requires a trained Vehicles operator with Dexterity",
          );
        }
        return operator;
      };
      const pursuerOperator = getOperator(pursuer);
      const pursuedOperator = getOperator(pursued);
      if (pursuer.vehicleAssetId === pursued.vehicleAssetId) {
        throw new Error("vehicle pursuit requires two different vehicles");
      }

      if (
        event.d20Rolls !== undefined &&
        (!Array.isArray(event.d20Rolls) ||
          event.d20Rolls.length !== 3 ||
          event.d20Rolls.some(
            (roll) => !Number.isInteger(roll) || roll < 1 || roll > 20,
          ))
      ) {
        throw new Error(
          "vehicle pursuit rolls must contain three d20 results from 1 to 20",
        );
      }

      const currentActionsByParticipant = getValidActionBudgets(state);
      const pursuerBudget =
        currentActionsByParticipant[event.pursuerParticipantId];
      if (pursuerBudget.move === 0) {
        throw new Error("move action has no remaining balance");
      }

      let rollIndex = 0;
      const opposedOutcome = resolveOpposedCharacterSkillCheckOutcome(
        {
          first: {
            actorId: pursuer.id,
            label: pursuer.label,
            skill: pursuerOperator.skill,
            attributes: [pursuerOperator.attribute],
            ...(session === undefined ? {} : { session }),
          },
          second: {
            actorId: pursued.id,
            label: pursued.label,
            skill: pursuedOperator.skill,
            attributes: [pursuedOperator.attribute],
            ...(session === undefined ? {} : { session }),
          },
        },
        () => {
          const roll = event.d20Rolls?.[rollIndex];
          rollIndex += 1;
          return roll ?? Math.floor(Math.random() * 20) + 1;
        },
      );
      const createSideCheck = (
        participant: EncounterParticipant,
        check: ResolutionResult,
      ): EncounterVehiclePursuitSideCheck => ({
        kind: "resolved",
        participantId: participant.id,
        participantLabel: participant.label,
        vehicleLabel: participant.vehicleLabel ?? participant.label,
        d20: check.request.d20,
        modifierTotal: check.modifierTotal,
        total: check.total,
        modifiers: check.request.modifiers.map((modifier) => ({
          label: modifier.label,
          value: modifier.value,
        })),
      });
      let lastVehiclePursuit: EncounterVehiclePursuitResolution;
      if (opposedOutcome.kind === "resolved") {
        const opposed = opposedOutcome.result;
        const winner = opposed.winner === "first" ? "pursuer" : "pursued";
        lastVehiclePursuit = {
          pursuerParticipantId: pursuer.id,
          pursuedParticipantId: pursued.id,
          winner,
          outcome: winner === "pursuer" ? "caught" : "escaped",
          pursuer: createSideCheck(pursuer, opposed.first.check),
          pursued: createSideCheck(pursued, opposed.second.check),
          ...(opposed.tieBreak === undefined
            ? {}
            : {
                tieBreak: {
                  d20: opposed.tieBreak.d20,
                  winner:
                    opposed.tieBreak.winner === "first" ? "pursuer" : "pursued",
                },
              }),
        };
      } else {
        const createFailedSide = (
          participant: EncounterParticipant,
          side: "first" | "second",
        ): EncounterVehiclePursuitSideCheck => {
          const base = {
            participantId: participant.id,
            participantLabel: participant.label,
            vehicleLabel: participant.vehicleLabel ?? participant.label,
          };
          const failure = opposedOutcome.failures.find(
            (candidate) => candidate.side === side,
          );
          return failure === undefined
            ? { ...base, kind: "not-rolled" }
            : {
                ...base,
                kind: "automatic-failure",
                requiredAbilityId: failure.requiredAbilityId,
                outcome: failure.outcome,
                explanation: failure.explanation,
              };
        };
        const winner =
          opposedOutcome.winner === "first"
            ? "pursuer"
            : opposedOutcome.winner === "second"
              ? "pursued"
              : "none";
        lastVehiclePursuit = {
          pursuerParticipantId: pursuer.id,
          pursuedParticipantId: pursued.id,
          winner,
          outcome:
            winner === "none"
              ? "unresolved"
              : winner === "pursuer"
                ? "caught"
                : "escaped",
          pursuer: createFailedSide(pursuer, "first"),
          pursued: createFailedSide(pursued, "second"),
        };
      }
      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.pursuerParticipantId] = {
        ...pursuerBudget,
        move: pursuerBudget.move - 1,
      };

      return {
        state: {
          ...state,
          actionsByParticipant,
          lastVehiclePursuit,
        },
        changed: true,
      };
    }

    case "set-size-rank": {
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      if (getSessionPersonalSizeProjection(session, event.participantId))
        throw new Error("Encerre o efeito de tamanho antes de editar o tamanho normal.");
      if (!isCharacterSizeRank(event.sizeRank)) {
        throw new Error("participant size rank must be a supported integer");
      }

      const participants = cloneParticipants(state.participants);
      return {
        state: {
          ...state,
          participants: withParticipant(participants, event.participantId, {
            ...participants[event.participantId],
            sizeRank: event.sizeRank,
          }),
          actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
        },
        changed: true,
      };
    }

    case "board-vehicle": {
      if (!state.started) {
        throw new Error("encounter must be started before boarding a vehicle");
      }
      assertNonEmpty(event.passengerId, "passenger id must be non-empty");
      assertNonEmpty(
        event.vehicleParticipantId,
        "vehicle participant id must be non-empty",
      );
      if (state.activeParticipantId !== event.passengerId) {
        throw new Error("only the active participant can board a vehicle");
      }

      assertSessionActionAllowed(
        session,
        event.passengerId,
        "move",
        "physical",
      );

      const passenger = state.participants[event.passengerId];
      const vehicle = state.participants[event.vehicleParticipantId];
      if (
        passenger === undefined ||
        passenger.kind === "object" ||
        passenger.characterId === undefined
      ) {
        throw new Error("only a character participant can board a vehicle");
      }
      if (passenger.ridingVehicleParticipantId !== undefined) {
        throw new Error("passenger is already riding in a vehicle");
      }
      if (
        vehicle === undefined ||
        vehicle.kind === "object" ||
        vehicle.characterId === undefined ||
        vehicle.vehicleAssetId === undefined ||
        vehicle.vehicleProfile?.kind !== "vehicle"
      ) {
        throw new Error("boarding requires a deployed vehicle participant");
      }
      const capacity = vehicle.vehicleProfile.passengerCapacity;
      if (capacity === undefined) {
        throw new Error("vehicle passenger capacity is unknown");
      }
      if (!Number.isSafeInteger(capacity) || capacity < 0) {
        throw new Error(
          "vehicle passenger capacity must be a safe non-negative integer",
        );
      }
      const vehiclePosition = getEncounterVehiclePosition(vehicle);
      if (
        vehiclePosition === undefined ||
        passenger.position?.x !== vehiclePosition.x ||
        passenger.position?.y !== vehiclePosition.y
      ) {
        throw new Error("passenger must be at the vehicle position to board");
      }
      const passengerIds = getVehiclePassengerParticipantIds(
        state.participants,
        vehicle.id,
      );
      if (passengerIds.length >= capacity) {
        throw new Error("vehicle passenger capacity is exceeded");
      }

      const currentActionsByParticipant = getValidActionBudgets(state);
      const budget = currentActionsByParticipant[event.passengerId];
      if (budget.move === 0) {
        throw new Error("move action has no remaining balance");
      }
      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.passengerId] = {
        ...budget,
        move: budget.move - 1,
      };
      const participants = cloneParticipants(state.participants);
      participants[event.passengerId] = {
        ...cloneParticipant(passenger),
        ridingVehicleParticipantId: vehicle.id,
        position: clonePosition(vehiclePosition),
      };
      validateVehiclePassengerRelationships(participants);
      return {
        state: { ...state, participants, actionsByParticipant },
        changed: true,
      };
    }

    case "leave-vehicle": {
      if (!state.started) {
        throw new Error("encounter must be started before leaving a vehicle");
      }
      assertNonEmpty(event.passengerId, "passenger id must be non-empty");
      if (state.activeParticipantId !== event.passengerId) {
        throw new Error("only the active participant can leave a vehicle");
      }
      assertSessionActionAllowed(
        session,
        event.passengerId,
        "move",
        "physical",
      );

      const passenger = state.participants[event.passengerId];
      if (
        passenger === undefined ||
        passenger.ridingVehicleParticipantId === undefined
      ) {
        throw new Error("participant is not riding in a vehicle");
      }
      const vehicle = state.participants[passenger.ridingVehicleParticipantId];
      const vehiclePosition =
        vehicle === undefined
          ? undefined
          : getEncounterVehiclePosition(vehicle);
      if (vehiclePosition === undefined) {
        throw new Error("passenger vehicle position is unavailable");
      }

      const currentActionsByParticipant = getValidActionBudgets(state);
      const budget = currentActionsByParticipant[event.passengerId];
      if (budget.move === 0) {
        throw new Error("move action has no remaining balance");
      }
      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.passengerId] = {
        ...budget,
        move: budget.move - 1,
      };
      const updatedPassenger = { ...cloneParticipant(passenger) };
      delete updatedPassenger.ridingVehicleParticipantId;
      updatedPassenger.position = clonePosition(vehiclePosition);
      const participants = cloneParticipants(state.participants);
      participants[event.passengerId] = updatedPassenger;
      validateVehiclePassengerRelationships(participants);
      return {
        state: { ...state, participants, actionsByParticipant },
        changed: true,
      };
    }

    case "confirm-inanimate-object-mass": {
      if (isCreatedObjectParticipant(state, event.participantId))
        throw new Error("A massa deste objeto é determinada pelo volume usado em Criar.");

      const target = Object.hasOwn(state.participants, event.participantId)
        ? state.participants[event.participantId] : undefined;
      if (!target || target.kind !== "object" || !Number.isSafeInteger(event.massRank))
        throw new Error("Informe uma graduação de massa válida para um objeto inanimado.");
      if (target.objectMassRank === event.massRank) return { state, changed: false };
      return {
        state: {
          ...state,
          participants: { ...state.participants, [target.id]: { ...target, objectMassRank: event.massRank } },
        },
        changed: true,
      };
    }

    case "add-confirmed-movement-zone": {
      const zones = state.confirmedMovementZones ?? [];
      return {
        state: { ...state, confirmedMovementZones: addConfirmedMovementZone(zones, event.zone) },
        changed: true,
      };
    }
    case "remove-confirmed-movement-zone": {
      assertNonEmpty(event.zoneId, "Informe qual região deve ser removida.");
      const zones = state.confirmedMovementZones ?? [];
      const remaining = zones.filter(({ id }) => id !== event.zoneId);
      if (remaining.length === zones.length) throw new Error("Região confirmada não encontrada.");
      return { state: { ...state, confirmedMovementZones: remaining }, changed: true };
    }

    case "add-line-of-effect-blocker": {
      validateLineOfEffectBlocker(event.blocker);
      const blockers =
        cloneLineOfEffectBlockers(state.lineOfEffectBlockers) ?? [];
      if (blockers.some((blocker) => blocker.id === event.blocker.id)) {
        throw new Error("line-of-effect blocker id must be unique");
      }

      return {
        state: {
          ...state,
          lineOfEffectBlockers: [
            ...blockers,
            {
              id: event.blocker.id,
              start: clonePosition(event.blocker.start),
              end: clonePosition(event.blocker.end),
            },
          ],
          actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
        },
        changed: true,
      };
    }

    case "remove-line-of-effect-blocker": {
      assertNonEmpty(
        event.blockerId,
        "line-of-effect blocker id must be a non-empty string",
      );
      const blockers =
        cloneLineOfEffectBlockers(state.lineOfEffectBlockers) ?? [];
      const remaining = blockers.filter(
        (blocker) => blocker.id !== event.blockerId,
      );
      if (remaining.length === blockers.length) {
        throw new Error("line-of-effect blocker was not found");
      }

      const nextState: EncounterState = {
        ...state,
        actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
      };
      if (remaining.length === 0) {
        delete nextState.lineOfEffectBlockers;
      } else {
        nextState.lineOfEffectBlockers = remaining;
      }
      return { state: nextState, changed: true };
    }

    case "add-perception-blocker": {
      assertNonEmpty(
        event.participantId,
        "perception blocker participant id must be a non-empty string",
      );
      assertNonEmpty(
        event.sense,
        "perception blocker sense must be a non-empty string",
      );
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("perception blocker participant was not found");
      }

      const blockers = clonePerceptionBlockers(state.perceptionBlockers) ?? [];
      if (
        blockers.some(
          (blocker) =>
            blocker.participantId === event.participantId &&
            blocker.sense === event.sense,
        )
      ) {
        throw new Error(
          "perception blocker participant/sense pair must be unique",
        );
      }

      return {
        state: {
          ...state,
          perceptionBlockers: [
            ...blockers,
            {
              participantId: event.participantId,
              sense: event.sense,
            },
          ],
          actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
        },
        changed: true,
      };
    }

    case "remove-perception-blocker": {
      assertNonEmpty(
        event.participantId,
        "perception blocker participant id must be a non-empty string",
      );
      assertNonEmpty(
        event.sense,
        "perception blocker sense must be a non-empty string",
      );
      const blockers = clonePerceptionBlockers(state.perceptionBlockers) ?? [];
      const remaining = blockers.filter(
        (blocker) =>
          !(
            blocker.participantId === event.participantId &&
            blocker.sense === event.sense
          ),
      );
      if (remaining.length === blockers.length) {
        throw new Error("perception blocker was not found");
      }

      const nextState: EncounterState = {
        ...state,
        actionsByParticipant: cloneActionBudgets(state.actionsByParticipant),
      };
      if (remaining.length === 0) {
        delete nextState.perceptionBlockers;
      } else {
        nextState.perceptionBlockers = remaining;
      }
      return { state: nextState, changed: true };
    }

    case "start-encounter": {
      if (state.started) {
        return { state, changed: false };
      }
      assertEmptyPreStartActionBudgets(state);
      assertValidInitiativeOrder(state);
      if (state.initiativeOrder.length === 0) {
        throw new Error("encounter must have participants before starting");
      }

      const scoped = chooseCombatants(state, event.combatantIds);
      const firstCombatant = scoped.initiativeOrder.find((id) => canTakeInitiativeTurn(scoped, id));
      if (!firstCombatant) throw new Error("encounter must have combatants before starting");

      const nextState = cloneState(scoped);
      nextState.started = true;
      nextState.round = (state.combatRoundOffset ?? 0) + 1;
      const surprise = resolveEncounterSurprise(nextState, event.awareness);
      if (surprise) nextState.surpriseRound = { actingIds: surprise.actingIds };
      nextState.activeParticipantId =
        surprise?.actingIds[0] ?? firstCombatant;
      nextState.actionsByParticipant = Object.fromEntries(
        nextState.initiativeOrder.map((participantId) => [
          participantId,
          !canTakeInitiativeTurn(nextState, participantId)
            ? { standard: 0, move: 0, free: 0 }
            : surprise
            ? surprise.actingIds.includes(participantId)
              ? { standard: 1, move: 0, free: 1 }
              : { standard: 0, move: 0, free: 0 }
            : createActionBudget(),
        ]),
      );
      return { state: nextState, changed: true };
    }

    case "set-direct-attack-visibility": {
      const { attackerId, targetId, cover, concealment } = event;
      if (attackerId === targetId || !Object.hasOwn(state.participants, attackerId) ||
          !Object.hasOwn(state.participants, targetId))
        throw new Error("Escolha dois combatentes deste encontro.");
      if (!(["none", "partial", "heavy", "complete"] as const).includes(cover) ||
          !(["none", "partial", "known-location", "unknown-location"] as const).includes(concealment))
        throw new Error("Cobertura ou ocultação inválida.");
      const rows = (state.directAttackVisibility ?? []).filter((row) =>
        row.attackerId !== attackerId || row.targetId !== targetId);
      if (cover !== "none" || concealment !== "none") {
        const attackerPosition = state.participants[attackerId].position;
        const targetPosition = state.participants[targetId].position;
        if (!attackerPosition || !targetPosition)
          throw new Error("Posicione atacante e alvo no mapa antes de registrar a circunstância.");
        if (rows.length >= 64) throw new Error("Remova uma circunstância antes de registrar outra.");
        rows.push({ attackerId, targetId, cover, concealment,
          attackerPosition: { ...attackerPosition }, targetPosition: { ...targetPosition } });
      }
      return { changed: true, state: { ...state, directAttackVisibility: rows } };
    }

    case "begin-defend": {
      const participant = state.participants[event.participantId];
      if (!state.started || state.activeParticipantId !== event.participantId ||
          !participant || participant.kind === "object")
        throw new Error("Somente o combatente ativo pode Defender.");
      if (participant.defending) throw new Error("Defender já está ativo.");
      const spent = applyEncounterEvent(state, {
        type: "spend-action", participantId: event.participantId,
        actionType: "standard", actionNature: "physical",
      }, session).state;
      return { state: {
        ...spent, participants: { ...spent.participants, [event.participantId]: {
          ...spent.participants[event.participantId], defending: true,
        } },
      }, changed: true };
    }

    case "begin-aim":
    case "maintain-aim": {
      const participant = state.participants[event.participantId];
      if (
        !state.started ||
        state.activeParticipantId !== event.participantId ||
        !participant ||
        participant.kind === "object"
      ) {
        throw new Error("only an active combatant can aim");
      }

      if (event.type === "maintain-aim") {
        assertSessionActionAllowed(
          session,
          event.participantId,
          "free",
          "physical",
        );
        const aim = participant.aimManeuver;
        if (!aim) throw new Error("there is no aim to maintain");
        if (aim.maintainedRound === state.round)
          return { state, changed: false };
        return {
          state: {
            ...state,
            participants: {
              ...state.participants,
              [event.participantId]: {
                ...participant,
                aimManeuver: { ...aim, maintainedRound: state.round },
              },
            },
          },
          changed: true,
        };
      }

      if (participant.aimManeuver)
        throw new Error("participant is already aiming");

      const spent = applyEncounterEvent(
        state,
        {
          type: "spend-action",
          participantId: event.participantId,
          actionType: "standard",
          actionNature: "physical",
        },
        session,
      );
      return {
        state: {
          ...spent.state,
          participants: {
            ...spent.state.participants,
            [event.participantId]: {
              ...participant,
              aimManeuver: { startedRound: state.round },
            },
          },
        },
        changed: true,
      };
    }

    case "spend-action": {
      if (!isSceneSummonReady(state, event.participantId))
        throw new Error("O capanga invocado só pode agir na próxima rodada.");
      if (!state.started) {
        throw new Error("encounter must be started before spending an action");
      }
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertValidActionType(event.actionType);
      validateEncounterActionNature(event.actionNature);

      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      if (!canTakeInitiativeTurn(state, event.participantId)) {
        throw new Error("an inanimate object cannot spend actions");
      }
      if (state.surpriseRound && !state.surpriseRound.actingIds.includes(event.participantId)) {
        throw new Error("Este participante não age na rodada de surpresa.");
      }
      assertSessionActionAllowed(
        session,
        event.participantId,
        event.actionType,
        event.actionNature,
      );
      if (event.actionType === "reaction") {
        if (event.reactionTrigger === undefined) {
          throw new Error("reaction trigger is required");
        }
        validateEncounterReactionTrigger(event.reactionTrigger);
        assertEncounterReactionTriggerRecorded(state, event.reactionTrigger);
        const nextState = withoutAimParticipant(state, event.participantId);
        return { state: nextState, changed: nextState !== state };
      }
      if (event.reactionTrigger !== undefined) {
        throw new Error("reaction trigger is only valid for reaction actions");
      }
      if (state.activeParticipantId !== event.participantId) {
        throw new Error("only the active participant can spend an action");
      }

      const currentActionsByParticipant = getValidActionBudgets(state);
      if (
        !Object.prototype.hasOwnProperty.call(
          currentActionsByParticipant,
          event.participantId,
        )
      ) {
        throw new Error("action budget was not found");
      }
      const budget = currentActionsByParticipant[event.participantId];
      if (typeof budget !== "object" || budget === null) {
        throw new Error("action budget was not found");
      }
      if (event.actionType === "free") {
        const nextState = withoutAimParticipant(state, event.participantId);
        return { state: nextState, changed: nextState !== state };
      }
      if (
        event.actionType === "full" &&
        (budget.standard === 0 || budget.move === 0)
      ) {
        throw new EncounterActionBudgetError("full action requires standard and move actions");
      }
      if (event.actionType !== "full" && budget[event.actionType] === 0) {
        throw new EncounterActionBudgetError(`${event.actionType} action has no remaining balance`);
      }

      const dazed = session !== undefined &&
        getSessionActionRestriction(session, event.participantId) === "dazed";
      if (dazed && event.actionType === "standard" && !state.surpriseRound && budget.move === 0) {
        throw new EncounterActionBudgetError("dazed participant has already used the round's action");
      }
      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.participantId] = {
        ...budget,
        standard: dazed
          ? 0
          : budget.standard - (event.actionType === "standard" || event.actionType === "full" ? 1 : 0),
        move: dazed
          ? 0
          : budget.move - (event.actionType === "move" || event.actionType === "full" ? 1 : 0),
      };
      return {
        state: withoutAimParticipant(
          { ...state, actionsByParticipant },
          event.participantId,
        ),
        changed: true,
      };
    }

    case "delay-turn": {
      if (state.surpriseRound) throw new Error("O adiamento de turno não está disponível na rodada de surpresa.");
      if (!state.started) {
        throw new Error("encounter must be started before delaying a turn");
      }
      assertNonEmpty(
        event.participantId,
        "delay participant id must be a non-empty string",
      );
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      if (!canTakeInitiativeTurn(state, event.participantId)) {
        throw new Error("an inanimate object cannot delay a turn");
      }
      if (state.activeParticipantId !== event.participantId) {
        throw new Error("only the active participant can delay a turn");
      }
      assertValidInitiativeOrder(state);
      const currentActionsByParticipant = getValidActionBudgets(state);
      const budget = currentActionsByParticipant[event.participantId];
      if (budget.standard !== 1 || budget.move !== 1) {
        throw new Error("cannot delay after taking an action");
      }
      if (!state.initiativeOrder.some((id) => id !== event.participantId && canTakeInitiativeTurn(state, id))) {
        throw new Error("delay requires another participant");
      }
      const activeIndex = state.initiativeOrder.indexOf(event.participantId);
      const { id: nextParticipantId, wrapsRound } = nextReadySceneParticipant(state, activeIndex);
      const nextState = cloneState(state);
      const delayedTurns = cloneDelayedTurns(state.delayedTurnsByParticipant);
      delayedTurns[event.participantId] = {
        round: state.round,
        initiativeIndex: activeIndex,
      };
      if (wrapsRound) {
        delete delayedTurns[nextParticipantId];
        nextState.round += 1;
      }
      pruneSceneSummonReadiness(nextState);
      if (nextState.participants[nextParticipantId]?.defending) {
        const { defending: _defend, ...nextParticipant } = nextState.participants[nextParticipantId];
        nextState.participants = { ...nextState.participants, [nextParticipantId]: nextParticipant };
      }
      nextState.activeParticipantId = nextParticipantId;
      if (wrapsRound) {
        const actionsByParticipant = cloneActionBudgets(
          currentActionsByParticipant,
        );
        actionsByParticipant[nextParticipantId] = createActionBudget();
        nextState.actionsByParticipant = actionsByParticipant;
      }
      if (Object.keys(delayedTurns).length === 0) {
        delete nextState.delayedTurnsByParticipant;
      } else {
        nextState.delayedTurnsByParticipant = delayedTurns;
      }
      return {
        state: expireEncounterReady(withoutAimParticipant(nextState, event.participantId), nextParticipantId),
        changed: true,
      };
    }

    case "spend-team-attack": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before spending a Team Attack",
        );
      }
      if (event.actionType !== "standard") {
        throw new Error("team attack action type must be standard");
      }
      validateEncounterActionNature(event.actionNature);
      assertEncounterTeamAttackAllowed(state, event.participantIds);

      const nextState = cloneState(state);
      const actionsByParticipant = cloneActionBudgets(
        state.actionsByParticipant,
      );
      for (const participantId of event.participantIds) {
        actionsByParticipant[participantId] = {
          ...actionsByParticipant[participantId],
          standard: actionsByParticipant[participantId].standard - 1,
        };
      }
      nextState.actionsByParticipant = actionsByParticipant;
      const delayedTurns = cloneDelayedTurns(state.delayedTurnsByParticipant);
      for (const participantId of event.participantIds) {
        delete delayedTurns[participantId];
      }
      if (Object.keys(delayedTurns).length === 0) {
        delete nextState.delayedTurnsByParticipant;
      } else {
        nextState.delayedTurnsByParticipant = delayedTurns;
      }
      return {
        state: event.participantIds.reduce(withoutAimParticipant, nextState),
        changed: true,
      };
    }

    case "convert-action": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before converting an action",
        );
      }
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertValidActionConversion(event);

      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      if (!canTakeInitiativeTurn(state, event.participantId)) {
        throw new Error("an inanimate object cannot convert an action");
      }
      if (state.activeParticipantId !== event.participantId) {
        throw new Error("only the active participant can convert an action");
      }

      assertSessionActionAllowed(session, event.participantId, "standard");
      if (state.surpriseRound) assertOpeningMovementAllowed(state, session, event.participantId);

      const currentActionsByParticipant = getValidActionBudgets(state);
      if (
        !Object.prototype.hasOwnProperty.call(
          currentActionsByParticipant,
          event.participantId,
        )
      ) {
        throw new Error("action budget was not found");
      }
      const budget = currentActionsByParticipant[event.participantId];
      if (typeof budget !== "object" || budget === null) {
        throw new Error("action budget was not found");
      }
      if (budget.standard === 0) {
        throw new Error("standard action has no remaining balance");
      }

      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.participantId] = {
        ...budget,
        standard: budget.standard - 1,
        move: budget.move + 1,
      };
      return {
        state: {
          ...state,
          actionsByParticipant,
        },
        changed: true,
      };
    }

    case "grant-action": {
      if (!state.started) {
        throw new Error("encounter must be started before granting an action");
      }
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertValidActionGrant(event);

      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      if (state.activeParticipantId !== event.participantId) {
        throw new Error("only the active participant can receive an action");
      }

      const currentActionsByParticipant = getValidActionBudgets(state);
      if (
        !Object.prototype.hasOwnProperty.call(
          currentActionsByParticipant,
          event.participantId,
        )
      ) {
        throw new Error("action budget was not found");
      }
      const budget = currentActionsByParticipant[event.participantId];
      if (typeof budget !== "object" || budget === null) {
        throw new Error("action budget was not found");
      }

      const actionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      actionsByParticipant[event.participantId] = {
        ...budget,
        [event.actionType]: budget[event.actionType] + 1,
      };
      return {
        state: {
          ...state,
          actionsByParticipant,
        },
        changed: true,
      };
    }

    case "record-cure-use": {
      if (!state.started) {
        throw new Error("encounter must be started before recording a Cure");
      }
      assertNonEmpty(
        event.participantId,
        "participant id must be a non-empty string",
      );
      assertNonEmpty(event.turnKey, "Cure turn key must be a non-empty string");
      if (!hasOwnParticipant(state.participants, event.participantId)) {
        throw new Error("participant was not found");
      }
      if (state.activeParticipantId !== event.participantId) {
        throw new Error("only the active participant can use Cure");
      }
      const currentTurnKey = `${state.round}:${state.activeParticipantId}`;
      if (event.turnKey !== currentTurnKey) {
        throw new Error("Cure turn key does not match encounter turn");
      }
      if (
        state.cureUseTurnByParticipant?.[event.participantId] === event.turnKey
      ) {
        throw new Error("power cure can only be used once per turn");
      }
      return {
        state: {
          ...state,
          cureUseTurnByParticipant: {
            ...(state.cureUseTurnByParticipant ?? {}),
            [event.participantId]: event.turnKey,
          },
        },
        changed: true,
      };
    }

    case "replace-secondary-effect-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a secondary effect schedule",
        );
      }
      validateSecondaryEffectScheduleState(event.schedule);
      validateSecondaryEffectScheduleParticipants(state, event.schedule);
      const current = state.secondaryEffectSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          secondaryEffectSchedule: cloneSecondaryEffectScheduleState(
            event.schedule,
          ),
        },
        changed: true,
      };
    }

    case "enqueue-secondary-effect-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a secondary effect schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("secondary effect schedules must be a list");
      }
      const incoming = { pending: event.schedules };
      validateSecondaryEffectScheduleState(incoming);
      validateSecondaryEffectScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.secondaryEffectSchedule ?? { pending: [] };
      const next = enqueueSecondaryEffectSchedules(current, event.schedules);
      return {
        state: {
          ...state,
          secondaryEffectSchedule: cloneSecondaryEffectScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-secondary-effect-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a secondary effect schedule",
        );
      }
      const current = state.secondaryEffectSchedule ?? { pending: [] };
      const consumption = consumeSecondaryEffectSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          secondaryEffectSchedule: cloneSecondaryEffectScheduleState(
            consumption.state,
          ),
        },
        changed: true,
      };
    }

    case "replace-homing-attack-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a Homing attack schedule",
        );
      }
      validateHomingAttackScheduleState(event.schedule);
      validateHomingAttackScheduleParticipants(state, event.schedule);
      const current = state.homingAttackSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingAttackSchedule: cloneHomingAttackScheduleState(event.schedule),
        },
        changed: true,
      };
    }

    case "enqueue-homing-attack-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a Homing attack schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("Homing attack schedules must be a list");
      }
      const incoming = { pending: event.schedules };
      validateHomingAttackScheduleState(incoming);
      validateHomingAttackScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.homingAttackSchedule ?? { pending: [] };
      const next = enqueueHomingAttackSchedules(current, event.schedules);
      return {
        state: {
          ...state,
          homingAttackSchedule: cloneHomingAttackScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-homing-attack-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a Homing attack schedule",
        );
      }
      const current = state.homingAttackSchedule ?? { pending: [] };
      const consumption = consumeHomingAttackSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingAttackSchedule: cloneHomingAttackScheduleState(
            consumption.state,
          ),
        },
        changed: true,
      };
    }

    case "replace-homing-multi-target-damage-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a Homing multi-target damage schedule",
        );
      }
      validateHomingMultiTargetDamageScheduleState(event.schedule);
      validateHomingMultiTargetDamageScheduleParticipants(
        state,
        event.schedule,
      );
      const current = state.homingMultiTargetDamageSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingMultiTargetDamageSchedule:
            cloneHomingMultiTargetDamageScheduleState(event.schedule),
        },
        changed: true,
      };
    }

    case "enqueue-homing-multi-target-damage-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a Homing multi-target damage schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("Homing multi-target damage schedules must be a list");
      }
      const incoming = { pending: event.schedules };
      validateHomingMultiTargetDamageScheduleState(incoming);
      validateHomingMultiTargetDamageScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.homingMultiTargetDamageSchedule ?? {
        pending: [],
      };
      const next = enqueueHomingMultiTargetDamageSchedules(
        current,
        event.schedules,
      );
      return {
        state: {
          ...state,
          homingMultiTargetDamageSchedule:
            cloneHomingMultiTargetDamageScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-homing-multi-target-damage-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a Homing multi-target damage schedule",
        );
      }
      const current = state.homingMultiTargetDamageSchedule ?? {
        pending: [],
      };
      const consumption = consumeHomingMultiTargetDamageSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingMultiTargetDamageSchedule:
            cloneHomingMultiTargetDamageScheduleState(consumption.state),
        },
        changed: true,
      };
    }

    case "replace-homing-multi-target-affliction-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a Homing multi-target affliction schedule",
        );
      }
      validateHomingMultiTargetAfflictionScheduleState(event.schedule);
      validateHomingMultiTargetAfflictionScheduleParticipants(
        state,
        event.schedule,
      );
      const current = state.homingMultiTargetAfflictionSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingMultiTargetAfflictionSchedule:
            cloneHomingMultiTargetAfflictionScheduleState(event.schedule),
        },
        changed: true,
      };
    }

    case "enqueue-homing-multi-target-affliction-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a Homing multi-target affliction schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error(
          "Homing multi-target affliction schedules must be a list",
        );
      }
      const incoming = { pending: event.schedules };
      validateHomingMultiTargetAfflictionScheduleState(incoming);
      validateHomingMultiTargetAfflictionScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.homingMultiTargetAfflictionSchedule ?? {
        pending: [],
      };
      const next = enqueueHomingMultiTargetAfflictionSchedules(
        current,
        event.schedules,
      );
      return {
        state: {
          ...state,
          homingMultiTargetAfflictionSchedule:
            cloneHomingMultiTargetAfflictionScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-homing-multi-target-affliction-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a Homing multi-target affliction schedule",
        );
      }
      const current = state.homingMultiTargetAfflictionSchedule ?? {
        pending: [],
      };
      const consumption = consumeHomingMultiTargetAfflictionSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingMultiTargetAfflictionSchedule:
            cloneHomingMultiTargetAfflictionScheduleState(consumption.state),
        },
        changed: true,
      };
    }

    case "replace-homing-multi-target-weaken-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a Homing multi-target weaken schedule",
        );
      }
      validateHomingMultiTargetWeakenScheduleState(event.schedule);
      validateHomingMultiTargetWeakenScheduleParticipants(
        state,
        event.schedule,
      );
      const current = state.homingMultiTargetWeakenSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingMultiTargetWeakenSchedule:
            cloneHomingMultiTargetWeakenScheduleState(event.schedule),
        },
        changed: true,
      };
    }

    case "enqueue-homing-multi-target-weaken-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a Homing multi-target weaken schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("Homing multi-target weaken schedules must be a list");
      }
      const incoming = { pending: event.schedules };
      validateHomingMultiTargetWeakenScheduleState(incoming);
      validateHomingMultiTargetWeakenScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.homingMultiTargetWeakenSchedule ?? {
        pending: [],
      };
      const next = enqueueHomingMultiTargetWeakenSchedules(
        current,
        event.schedules,
      );
      return {
        state: {
          ...state,
          homingMultiTargetWeakenSchedule:
            cloneHomingMultiTargetWeakenScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-homing-multi-target-weaken-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a Homing multi-target weaken schedule",
        );
      }
      const current = state.homingMultiTargetWeakenSchedule ?? {
        pending: [],
      };
      const consumption = consumeHomingMultiTargetWeakenSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          homingMultiTargetWeakenSchedule:
            cloneHomingMultiTargetWeakenScheduleState(consumption.state),
        },
        changed: true,
      };
    }

    case "replace-homing-multi-target-schedule": {
      validateHomingMultiTargetScheduleState(event.schedule);
      const split = splitHomingMultiTargetScheduleState(event.schedule);
      return applyEncounterEvents(state, [
        {
          type: "replace-homing-multi-target-damage-schedule",
          schedule: split.damage,
        },
        {
          type: "replace-homing-multi-target-affliction-schedule",
          schedule: split.affliction,
        },
        {
          type: "replace-homing-multi-target-weaken-schedule",
          schedule: split.weaken,
        },
      ]);
    }

    case "enqueue-homing-multi-target-schedules": {
      const unionState = {
        version: 1 as const,
        pending: event.schedules,
      };
      validateHomingMultiTargetScheduleState(unionState);
      const grouped = splitHomingMultiTargetScheduleState(unionState);
      const events: EncounterEvent[] = [];
      if (grouped.damage.pending.length > 0) {
        events.push({
          type: "enqueue-homing-multi-target-damage-schedules",
          schedules: grouped.damage.pending,
        });
      }
      if (grouped.affliction.pending.length > 0) {
        events.push({
          type: "enqueue-homing-multi-target-affliction-schedules",
          schedules: grouped.affliction.pending,
        });
      }
      if (grouped.weaken.pending.length > 0) {
        events.push({
          type: "enqueue-homing-multi-target-weaken-schedules",
          schedules: grouped.weaken.pending,
        });
      }
      return applyEncounterEvents(state, events);
    }

    case "consume-homing-multi-target-schedules":
      return applyEncounterEvents(state, [
        {
          type: "consume-homing-multi-target-damage-schedules",
          dueTurnKey: event.dueTurnKey,
        },
        {
          type: "consume-homing-multi-target-affliction-schedules",
          dueTurnKey: event.dueTurnKey,
        },
        {
          type: "consume-homing-multi-target-weaken-schedules",
          dueTurnKey: event.dueTurnKey,
        },
      ]);

    case "break-homing-locks": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before breaking a Homing lock",
        );
      }
      validateHomingLockBreakObservation(event.observation);

      let nextState = state;
      if (state.homingAttackSchedule !== undefined) {
        const next = breakHomingAttackSchedules(
          state.homingAttackSchedule,
          event.observation,
        );
        if (next !== state.homingAttackSchedule) {
          nextState = { ...nextState, homingAttackSchedule: next };
        }
      }
      if (state.homingMultiTargetDamageSchedule !== undefined) {
        const next = breakHomingMultiTargetDamageSchedules(
          state.homingMultiTargetDamageSchedule,
          event.observation,
        );
        if (next !== state.homingMultiTargetDamageSchedule) {
          nextState = { ...nextState, homingMultiTargetDamageSchedule: next };
        }
      }
      if (state.homingMultiTargetAfflictionSchedule !== undefined) {
        const next = breakHomingMultiTargetAfflictionSchedules(
          state.homingMultiTargetAfflictionSchedule,
          event.observation,
        );
        if (next !== state.homingMultiTargetAfflictionSchedule) {
          nextState = {
            ...nextState,
            homingMultiTargetAfflictionSchedule: next,
          };
        }
      }
      if (state.homingMultiTargetWeakenSchedule !== undefined) {
        const next = breakHomingMultiTargetWeakenSchedules(
          state.homingMultiTargetWeakenSchedule,
          event.observation,
        );
        if (next !== state.homingMultiTargetWeakenSchedule) {
          nextState = { ...nextState, homingMultiTargetWeakenSchedule: next };
        }
      }
      return { state: nextState, changed: nextState !== state };
    }

    case "replace-concentration-afflictions": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing concentration afflictions",
        );
      }
      validatePowerConcentrationAfflictionLedger(event.concentrations);
      validateConcentrationAfflictionParticipants(state, event.concentrations);
      if (state.concentrationAfflictions === event.concentrations) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          concentrationAfflictions: cloneConcentrationAfflictions(
            event.concentrations,
          ),
        },
        changed: true,
      };
    }

    case "enqueue-concentration-afflictions": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing concentration afflictions",
        );
      }
      validatePowerConcentrationAfflictionLedger(event.concentrations);
      validateConcentrationAfflictionParticipants(state, event.concentrations);
      if (event.concentrations.length === 0) {
        return { state, changed: false };
      }

      const current = state.concentrationAfflictions ?? [];
      const next = enqueuePowerConcentrationAfflictions(
        current,
        event.concentrations,
      );
      return {
        state: {
          ...state,
          concentrationAfflictions: cloneConcentrationAfflictions(next),
        },
        changed: true,
      };
    }

    case "remove-concentration-affliction": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before removing concentration afflictions",
        );
      }
      const current = state.concentrationAfflictions ?? [];
      const next = removePowerConcentrationAffliction(
        current,
        event.concentrationId,
      );
      if (next === current) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          concentrationAfflictions: cloneConcentrationAfflictions(next),
        },
        changed: true,
      };
    }

    case "upsert-concentration-weaken": {
      const token = cloneConcentrationWeakenRecord(event.concentration);
      const { actorId, targetId } = token.request;
      if (!state.started || !Object.hasOwn(state.participants, actorId) || !Object.hasOwn(state.participants, targetId))
        throw new Error("A concentração exige fonte e alvo no encontro ativo.");
      const prior = state.concentrationWeakens ?? [];
      const entry = prior.find((item) => item.id === token.id);
      if (entry && entry.lastMaintainedRound >= token.lastMaintainedRound) return { state, changed: false };
      return {
        state: { ...state, concentrationWeakens: [...prior.filter((item) => item.id !== token.id), token] },
        changed: true,
      };
    }

    case "remove-concentration-weaken": {
      const prior = state.concentrationWeakens ?? [];
      const remaining = prior.filter((token) => token.id !== event.concentrationId);
      if (remaining.length === prior.length) return { state, changed: false };
      return { state: { ...state, concentrationWeakens: remaining }, changed: true };
    }

    case "upsert-nullify-suppression": {
      const suppression = cloneNullifySuppression(event.suppression);
      const { nullifierId, targetId, encounterId } = suppression.token;
      if (!state.started || state.id !== encounterId || !Object.hasOwn(state.participants, nullifierId) ||
          !Object.hasOwn(state.participants, targetId))
        throw new Error("A supressão exige fonte e alvo no encontro ativo.");
      const prior = state.nullifySuppressions ?? [];
      if (prior.some((entry) => entry.id === suppression.id &&
          entry.token.lastMaintainedTurnKey === suppression.token.lastMaintainedTurnKey))
        return { state, changed: false };
      return { state: { ...state, nullifySuppressions: [
        ...prior.filter((entry) => entry.id !== suppression.id), suppression,
      ] }, changed: true };
    }

    case "remove-nullify-suppression": {
      const prior = state.nullifySuppressions ?? [];
      const remaining = prior.filter((entry) => entry.id !== event.suppressionId);
      if (remaining.length === prior.length) return { state, changed: false };
      return { state: { ...state, nullifySuppressions: remaining }, changed: true };
    }

    case "enqueue-affliction-recovery-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing affliction recovery schedules",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("affliction recovery schedules must be a list");
      }
      const incoming = { pending: event.schedules };
      validateAfflictionRecoveryScheduleState(incoming);
      validateAfflictionRecoveryScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }
      const current = state.afflictionRecoverySchedule ?? { pending: [] };
      const next = enqueueAfflictionRecoverySchedules(current, event.schedules);
      return {
        state: {
          ...state,
          afflictionRecoverySchedule:
            cloneAfflictionRecoveryScheduleState(next),
        },
        changed: true,
      };
    }

    case "remove-affliction-recovery-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before removing affliction recovery schedules",
        );
      }
      if (!Array.isArray(event.scheduleIds)) {
        throw new Error("affliction recovery schedule ids must be a list");
      }
      const current = state.afflictionRecoverySchedule ?? { pending: [] };
      const next = removeAfflictionRecoverySchedules(
        current,
        event.scheduleIds,
      );
      if (next === current || next.pending.length === current.pending.length) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          afflictionRecoverySchedule:
            cloneAfflictionRecoveryScheduleState(next),
        },
        changed: true,
      };
    }

    case "replace-progressive-affliction-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a progressive affliction schedule",
        );
      }
      validateProgressiveAfflictionScheduleState(event.schedule);
      validateProgressiveAfflictionScheduleParticipants(state, event.schedule);
      const current = state.progressiveAfflictionSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          progressiveAfflictionSchedule:
            cloneProgressiveAfflictionScheduleState(event.schedule),
        },
        changed: true,
      };
    }

    case "enqueue-progressive-affliction-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a progressive affliction schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("progressive affliction schedules must be a list");
      }
      const incoming = { pending: event.schedules };
      validateProgressiveAfflictionScheduleState(incoming);
      validateProgressiveAfflictionScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.progressiveAfflictionSchedule ?? { pending: [] };
      const next = enqueueProgressiveAfflictionSchedules(
        current,
        event.schedules,
      );
      return {
        state: {
          ...state,
          progressiveAfflictionSchedule:
            cloneProgressiveAfflictionScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-progressive-affliction-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a progressive affliction schedule",
        );
      }
      const current = state.progressiveAfflictionSchedule ?? { pending: [] };
      const consumption = consumeProgressiveAfflictionSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          progressiveAfflictionSchedule:
            cloneProgressiveAfflictionScheduleState(consumption.state),
        },
        changed: true,
      };
    }

    case "replace-progressive-weaken-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a progressive weaken schedule",
        );
      }
      validateProgressivePowerWeakenScheduleState(event.schedule);
      validateProgressivePowerWeakenScheduleParticipants(state, event.schedule);
      const current = state.progressiveWeakenSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          progressiveWeakenSchedule: cloneProgressivePowerWeakenScheduleState(
            event.schedule,
          ),
        },
        changed: true,
      };
    }

    case "enqueue-progressive-weaken-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a progressive weaken schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("progressive weaken schedules must be a list");
      }
      const incoming = { pending: event.schedules };
      validateProgressivePowerWeakenScheduleState(incoming);
      validateProgressivePowerWeakenScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.progressiveWeakenSchedule ?? { pending: [] };
      const next = enqueueProgressivePowerWeakenSchedules(
        current,
        event.schedules,
      );
      return {
        state: {
          ...state,
          progressiveWeakenSchedule:
            cloneProgressivePowerWeakenScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-progressive-weaken-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a progressive weaken schedule",
        );
      }
      const current = state.progressiveWeakenSchedule ?? { pending: [] };
      const consumption = consumeProgressivePowerWeakenSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          progressiveWeakenSchedule: cloneProgressivePowerWeakenScheduleState(
            consumption.state,
          ),
        },
        changed: true,
      };
    }

    case "replace-progressive-simultaneous-weaken-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a progressive simultaneous weaken schedule",
        );
      }
      validateProgressiveSimultaneousWeakenScheduleState(event.schedule);
      validateProgressiveSimultaneousWeakenScheduleParticipants(
        state,
        event.schedule,
      );
      const current = state.progressiveSimultaneousWeakenSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          progressiveSimultaneousWeakenSchedule:
            cloneProgressiveSimultaneousWeakenScheduleState(event.schedule),
        },
        changed: true,
      };
    }

    case "enqueue-progressive-simultaneous-weaken-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a progressive simultaneous weaken schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error(
          "progressive simultaneous weaken schedules must be a list",
        );
      }
      const incoming = { pending: event.schedules };
      validateProgressiveSimultaneousWeakenScheduleState(incoming);
      validateProgressiveSimultaneousWeakenScheduleParticipants(
        state,
        incoming,
      );
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.progressiveSimultaneousWeakenSchedule ?? {
        pending: [],
      };
      const next = enqueueProgressiveSimultaneousWeakenSchedules(
        current,
        event.schedules,
      );
      return {
        state: {
          ...state,
          progressiveSimultaneousWeakenSchedule:
            cloneProgressiveSimultaneousWeakenScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-progressive-simultaneous-weaken-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a progressive simultaneous weaken schedule",
        );
      }
      const current = state.progressiveSimultaneousWeakenSchedule ?? {
        pending: [],
      };
      const consumption = consumeProgressiveSimultaneousWeakenSchedules(
        current,
        event.dueTurnKey,
      );
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          progressiveSimultaneousWeakenSchedule:
            cloneProgressiveSimultaneousWeakenScheduleState(consumption.state),
        },
        changed: true,
      };
    }

    case "replace-cloud-area-schedule": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before replacing a Cloud area schedule",
        );
      }
      validateCloudAreaScheduleState(event.schedule);
      validateCloudAreaScheduleParticipants(state, event.schedule);
      const current = state.cloudAreaSchedule;
      if (current?.pending === event.schedule.pending) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          cloudAreaSchedule: cloneCloudAreaScheduleState(event.schedule),
        },
        changed: true,
      };
    }

    case "enqueue-cloud-area-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before enqueueing a Cloud area schedule",
        );
      }
      if (!Array.isArray(event.schedules)) {
        throw new Error("Cloud area schedules must be a list");
      }
      const incoming = createCloudAreaScheduleState(event.schedules);
      validateCloudAreaScheduleParticipants(state, incoming);
      if (event.schedules.length === 0) {
        return { state, changed: false };
      }

      const current = state.cloudAreaSchedule ?? createCloudAreaScheduleState();
      const next = createCloudAreaScheduleState([
        ...current.pending,
        ...event.schedules,
      ]);
      return {
        state: {
          ...state,
          cloudAreaSchedule: cloneCloudAreaScheduleState(next),
        },
        changed: true,
      };
    }

    case "consume-cloud-area-schedules": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before consuming a Cloud area schedule",
        );
      }
      const current = state.cloudAreaSchedule ?? createCloudAreaScheduleState();
      const consumption = consumeCloudAreaSchedules(current, event.dueTurnKey);
      if (consumption.due.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          cloudAreaSchedule: cloneCloudAreaScheduleState(consumption.state),
        },
        changed: true,
      };
    }

    case "record-perception-area": {
      const receipt = clonePerceptionAreaReceipt(event.receipt);
      if (!state.started || state.round !== receipt.round ||
          state.activeParticipantId !== receipt.actorId ||
          receipt.targets.some(({ targetId }) => !Object.hasOwn(state.participants, targetId))) {
        throw new Error("O registro de Área de Percepção pertence a outro turno ou encontro.");
      }
      return { state: { ...state, lastPerceptionArea: receipt }, changed: true };
    }

    case "record-elevated-area": {
      const receipt = cloneElevatedAreaReceipt(event.receipt);
      if (!state.started || state.round !== receipt.round || state.activeParticipantId !== receipt.actorId)
        throw new Error("O registro de Área pertence a outro turno.");
      return { state: { ...state, lastElevatedArea: receipt }, changed: true };
    }

    case "record-cloud-area-resolutions": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before recording Cloud area resolutions",
        );
      }
      if (!Array.isArray(event.resolutions)) {
        throw new Error("Cloud area resolutions must be a list");
      }
      const current = state.cloudAreaResolutions ?? [];
      const knownIds = new Set(current.map((resolution) => resolution.id));
      const incomingIds = new Set<string>();
      for (const resolution of event.resolutions) {
        validateCloudAreaResolutionRecord(resolution);
        if (knownIds.has(resolution.id) || incomingIds.has(resolution.id)) {
          throw new Error("Cloud resolution ids must be unique");
        }
        incomingIds.add(resolution.id);
      }
      if (event.resolutions.length === 0) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          cloudAreaResolutions: cloneCloudAreaResolutions([
            ...current,
            ...event.resolutions,
          ]),
        },
        changed: true,
      };
    }

    case "record-reaction-trigger": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before recording a reaction trigger",
        );
      }
      validateEncounterReactionTrigger(event.trigger);
      if (!hasOwnParticipant(state.participants, event.trigger.participantId)) {
        throw new Error("participant was not found");
      }
      if (
        event.trigger.sourceParticipantId !== undefined &&
        !hasOwnParticipant(
          state.participants,
          event.trigger.sourceParticipantId,
        )
      ) {
        throw new Error("reaction trigger source participant was not found");
      }

      const reactionTriggersById = cloneReactionTriggers(
        state.reactionTriggersById,
      );
      if (
        Object.prototype.hasOwnProperty.call(
          reactionTriggersById,
          event.trigger.id,
        )
      ) {
        throw new Error("reaction trigger id is already recorded");
      }
      reactionTriggersById[event.trigger.id] = { ...event.trigger };
      return {
        state: {
          ...state,
          reactionTriggersById,
        },
        changed: true,
      };
    }

    case "record-reaction-dispatches": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before recording reaction dispatches",
        );
      }
      if (!Array.isArray(event.dispatches)) {
        throw new Error("reaction dispatches must be an array");
      }
      if (event.dispatches.length === 0) {
        return { state, changed: false };
      }

      const reactionDispatchesById = cloneReactionDispatches(
        state.reactionDispatchesById,
      );
      let changed = false;

      for (const dispatch of event.dispatches) {
        validateEncounterReactionDispatch(dispatch);
        const trigger = state.reactionTriggersById?.[dispatch.triggerId];
        if (trigger === undefined) {
          throw new Error("reaction trigger was not recorded");
        }
        validateEncounterReactionTrigger(trigger);
        if (trigger.participantId !== dispatch.actorId) {
          throw new Error(
            "reaction dispatch actor does not match trigger participant",
          );
        }
        if (
          dispatch.id !==
          getEncounterReactionDispatchId(
            dispatch.triggerId,
            dispatch.actorId,
            dispatch.powerId,
            dispatch.effectId,
          )
        ) {
          throw new Error("reaction dispatch id is not canonical");
        }
        if (dispatch.status !== undefined && dispatch.status !== "pending") {
          throw new Error("new reaction dispatch must be pending");
        }
        if (dispatch.claimId !== undefined) {
          throw new Error("new reaction dispatch cannot have a claim id");
        }
        if (dispatch.execution !== undefined) {
          throw new Error("new reaction dispatch cannot have execution");
        }

        const recordedDispatch = reactionDispatchesById[dispatch.id];
        if (recordedDispatch !== undefined) {
          if ((recordedDispatch.priority ?? 0) !== (dispatch.priority ?? 0)) {
            throw new Error("reaction dispatch metadata conflicts");
          }
          continue;
        }

        reactionDispatchesById[dispatch.id] = {
          ...dispatch,
          status: "pending",
        };
        changed = true;
      }

      if (!changed) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          reactionDispatchesById,
        },
        changed: true,
      };
    }

    case "claim-reaction-dispatches": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before claiming reaction dispatches",
        );
      }
      if (!Array.isArray(event.claims)) {
        throw new Error("reaction dispatch claims must be an array");
      }
      if (event.claims.length === 0) {
        return { state, changed: false };
      }

      const reactionDispatchesById = cloneReactionDispatches(
        state.reactionDispatchesById,
      );
      let changed = false;

      for (const claim of event.claims) {
        validateEncounterReactionDispatchClaim(claim);
        const dispatch = reactionDispatchesById[claim.dispatchId];
        if (dispatch === undefined) {
          throw new Error("reaction dispatch was not found");
        }
        if (dispatch.actorId !== claim.actorId) {
          throw new Error(
            "reaction dispatch actor does not match dispatch actor",
          );
        }
        if (dispatch.status === "completed") {
          throw new Error("reaction dispatch is already completed");
        }
        if (dispatch.status === "claimed") {
          if (dispatch.claimId === claim.claimId) {
            continue;
          }
          throw new Error("reaction dispatch is already claimed");
        }

        reactionDispatchesById[claim.dispatchId] = {
          ...dispatch,
          status: "claimed",
          claimId: claim.claimId,
        };
        changed = true;
      }

      if (!changed) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          reactionDispatchesById,
        },
        changed: true,
      };
    }

    case "release-reaction-dispatches": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before releasing reaction dispatches",
        );
      }
      if (!Array.isArray(event.releases)) {
        throw new Error("reaction dispatch releases must be an array");
      }
      if (event.releases.length === 0) {
        return { state, changed: false };
      }

      const reactionDispatchesById = cloneReactionDispatches(
        state.reactionDispatchesById,
      );
      let changed = false;

      for (const release of event.releases) {
        validateEncounterReactionDispatchRelease(release);
        const dispatch = reactionDispatchesById[release.dispatchId];
        if (dispatch === undefined) {
          throw new Error("reaction dispatch was not found");
        }
        if (dispatch.status === "completed") {
          throw new Error("reaction dispatch is already completed");
        }
        if (dispatch.status === "pending") {
          continue;
        }
        if (dispatch.claimId !== release.claimId) {
          throw new Error(
            "reaction dispatch claim does not match active claim",
          );
        }

        const releasedDispatch = {
          ...dispatch,
          status: "pending" as const,
        };
        delete releasedDispatch.claimId;
        if (release.execution !== undefined) {
          releasedDispatch.execution = { ...release.execution };
        }
        reactionDispatchesById[release.dispatchId] = releasedDispatch;
        changed = true;
      }

      if (!changed) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          reactionDispatchesById,
        },
        changed: true,
      };
    }

    case "complete-reaction-dispatches": {
      if (!state.started) {
        throw new Error(
          "encounter must be started before completing reaction dispatches",
        );
      }
      if (!Array.isArray(event.dispatchIds)) {
        throw new Error("reaction dispatch ids must be an array");
      }
      if (event.dispatchIds.length === 0) {
        return { state, changed: false };
      }

      const executionsByDispatchId = new Map<
        string,
        EncounterReactionDispatchSuccessfulExecution
      >();
      if (event.executions !== undefined) {
        if (!Array.isArray(event.executions)) {
          throw new Error("reaction dispatch executions must be an array");
        }
        for (const execution of event.executions) {
          validateEncounterReactionDispatchExecution(execution);
          if (execution.outcome !== "succeeded") {
            throw new Error(
              "reaction dispatch completion execution must be succeeded",
            );
          }
          if (executionsByDispatchId.has(execution.dispatchId)) {
            throw new Error(
              "reaction dispatch completion execution is duplicated",
            );
          }
          executionsByDispatchId.set(execution.dispatchId, execution);
        }
        if (
          [...executionsByDispatchId.keys()].some(
            (dispatchId) => !event.dispatchIds.includes(dispatchId),
          )
        ) {
          throw new Error(
            "reaction dispatch completion execution is not selected",
          );
        }
      }

      const reactionDispatchesById = cloneReactionDispatches(
        state.reactionDispatchesById,
      );
      let changed = false;

      for (const dispatchId of event.dispatchIds) {
        assertNonEmpty(
          dispatchId,
          "reaction dispatch id must be a non-empty string",
        );
        const dispatch = reactionDispatchesById[dispatchId];
        if (dispatch === undefined) {
          throw new Error("reaction dispatch was not found");
        }
        if ((dispatch.status ?? "pending") === "completed") {
          continue;
        }
        if (dispatch.status !== "claimed") {
          throw new Error(
            "reaction dispatch must be claimed before completing",
          );
        }
        const execution = executionsByDispatchId.get(dispatchId);
        if (execution !== undefined) {
          if (execution.dispatchId !== dispatch.id) {
            throw new Error(
              "reaction dispatch execution id does not match dispatch",
            );
          }
          if (execution.claimId !== dispatch.claimId) {
            throw new Error(
              "reaction dispatch execution claim does not match active claim",
            );
          }
          if (execution.powerId !== dispatch.powerId) {
            throw new Error(
              "reaction dispatch execution power does not match dispatch",
            );
          }
          if (execution.effectId !== dispatch.effectId) {
            throw new Error(
              "reaction dispatch execution effect does not match dispatch",
            );
          }
        }
        const completedDispatch = {
          ...dispatch,
          status: "completed" as const,
        };
        if (execution !== undefined) {
          completedDispatch.execution = { ...execution };
        } else if (completedDispatch.execution?.outcome === "failed") {
          delete completedDispatch.execution;
        }
        reactionDispatchesById[dispatchId] = completedDispatch;
        changed = true;
      }

      if (!changed) {
        return { state, changed: false };
      }
      return {
        state: {
          ...state,
          reactionDispatchesById,
        },
        changed: true,
      };
    }

    case "advance-turn": {
      if (!state.started) {
        throw new Error("encounter must be started before advancing a turn");
      }
      assertValidInitiativeOrder(state);
      const currentActionsByParticipant = getValidActionBudgets(state);

      const activeIndex = state.initiativeOrder.indexOf(
        state.activeParticipantId ?? "",
      );
      if (activeIndex === -1) {
        throw new Error("active participant is not in initiative order");
      }

      const { id: nextParticipantId, wrapsRound } = nextReadySceneParticipant(state, activeIndex,
        state.surpriseRound ? new Set(state.surpriseRound.actingIds) : undefined);
      const nextState = cloneState(state);
      if (wrapsRound && state.surpriseRound) delete nextState.surpriseRound;
      const nextParticipant = nextState.participants[nextParticipantId];
      if (nextParticipant?.powerAttackManeuver !== undefined || nextParticipant?.defending) {
        const clearedParticipant = { ...nextParticipant };
        delete clearedParticipant.powerAttackManeuver;
        delete clearedParticipant.defending;
        nextState.participants = {
          ...nextState.participants,
          [nextParticipantId]: clearedParticipant,
        };
      }
      nextState.activeParticipantId = nextParticipantId;
      const nextActionsByParticipant = cloneActionBudgets(
        currentActionsByParticipant,
      );
      const nextRound = state.round + (wrapsRound ? 1 : 0);
      const delayedTurns = cloneDelayedTurns(state.delayedTurnsByParticipant);
      const delayedTurn = delayedTurns[nextParticipantId];
      if (delayedTurn !== undefined && delayedTurn.round < nextRound) {
        delete delayedTurns[nextParticipantId];
      }
      if (wrapsRound && state.surpriseRound) {
        for (const id of state.initiativeOrder) {
          nextActionsByParticipant[id] = canTakeInitiativeTurn(nextState, id)
            ? createActionBudget() : { standard: 0, move: 0, free: 0 };
        }
      } else {
        nextActionsByParticipant[nextParticipantId] = nextState.surpriseRound
          ? { standard: 1, move: 0, free: 1 }
          : createActionBudget();
      }
      nextState.actionsByParticipant = nextActionsByParticipant;
      nextState.round = nextRound;
      pruneSceneSummonReadiness(nextState);
      if (Object.keys(delayedTurns).length === 0) {
        delete nextState.delayedTurnsByParticipant;
      } else {
        nextState.delayedTurnsByParticipant = delayedTurns;
      }
      const activeId = state.initiativeOrder[activeIndex];
      nextState.completedTurnRoundByParticipant = { ...state.completedTurnRoundByParticipant, [activeId]: state.round };
      const feint = state.participants[activeId]?.feintManeuver;
      const afterGrab = expireUnmaintainedGrab(
        expireEncounterReady(nextState, nextParticipantId),
        activeId,
        state.round,
        session,
      );
      const afterFeint =
        feint !== undefined && state.round >= feint.expiresAfterRound
          ? consumeEncounterFeint(afterGrab, activeId)
          : afterGrab;
      const afterSetUp = pruneEncounterSetUpFeints(afterFeint, activeId, state.round);
      const aim = state.participants[activeId]?.aimManeuver;
      return {
        state:
          aim !== undefined &&
          aim.startedRound < state.round &&
          aim.maintainedRound !== state.round
            ? withoutAimParticipant(afterSetUp, activeId)
            : afterSetUp,
        changed: true,
      };
    }

    default:
      throw new Error("encounter event type is invalid");
  }
}
