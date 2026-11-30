import { expireExtendedTeleportOnIncomingTurn } from "../application/execute-character-teleport";
import { reconcileEncounterObjectEffects } from "../application/created-object-topology";
import { reconcileSessionEnhancedTraits } from "@/modules/power-uses/domain/enhanced-trait-session";
import { reconcileSessionPersonalSize } from "@/modules/power-uses/domain/personal-size-session";
import { expireIncomingFavoredEnvironment } from "../../session-state/domain/favored-environment-stance";
import { reconcileSessionMovement } from "@/modules/power-uses/domain/movement-effect-session";
import { releaseUnlinkedGrabAirRestrictions } from "./grab-suffocation-link";
import { hasEnvironmentalAirRestriction } from "@/modules/session-state/domain/air-restriction";
import { expireFortuneIncomingTurn } from "../../session-state/domain/fortune-scene";
import { expireIncomingAttackTradeoffStance } from "../../session-state/domain/attack-tradeoff-stance";
import { startExtraEffortResistanceFatigue } from "@/modules/session-state";
import { pruneEncounterConcentration } from "../application/prune-encounter-concentration";
import { listElevatedCloudReviews, validateElevatedCloudReview, type ElevatedCloudReview } from "../application/elevated-cloud-review";
import { isWithinElevatedArea } from "../application/elevated-nullify-cylinder";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { finishProtectionTurn } from "@/modules/power-uses/domain/maintained-protection";
import {
  applyEncounterEvent,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  isWithinCloudArea,
  type EncounterState,
} from "../../encounter-state";
import type { CheckModifier } from "../../check-resolution";
import {
  executeMoribundFortitudeCheck,
  type MoribundFortitudeCheckResult,
} from "../../combat-consequences";
import {
  executeAfflictionRecoverySave,
  executeProgressiveAfflictionSave,
  type AfflictionRecoverySaveRequest,
  type AfflictionRecoverySaveResult,
  type ProgressiveAfflictionSaveRequest,
  type ProgressiveAfflictionSaveResult,
} from "../../power-uses/domain/execute-power-saving-affliction";
import {
  getAfflictionRecoverySchedulesForTarget,
  type AfflictionRecoverySchedule,
  type AfflictionRecoveryScheduleState,
} from "../../power-uses/domain/affliction-recovery-schedule";
import {
  executeProgressivePowerWeaken,
  type ProgressivePowerWeakenRequest,
  type ProgressivePowerWeakenResult,
} from "../../power-uses/domain/execute-power-attack-weaken";
import {
  executeProgressiveSimultaneousPowerWeaken,
  type ProgressiveSimultaneousPowerWeakenRequest,
  type ProgressiveSimultaneousPowerWeakenResult,
} from "../../power-uses/domain/execute-progressive-simultaneous-weaken";
import {
  executeHomingPowerAttack,
  type PowerAttackUseResult,
  type PowerHomingAttackRequest,
} from "../../power-uses/domain/execute-power-attack";
import {
  executeHomingPowerAttackWithDamageResistance,
  type PowerAttackWithDamageResistanceResult,
  type PowerHomingDamageResistanceRequest,
} from "../../power-uses/domain/execute-power-attack-damage-resistance";
import {
  executeHomingMultiTargetPowerAttackWithDamageResistance,
  type PowerHomingMultiTargetDamageResistanceRequest,
  type PowerHomingMultiTargetDamageResistanceResult,
} from "../../power-uses/domain/execute-power-attack-homing-multi-target-damage";
import {
  executeHomingMultiTargetPowerAttackWithAfflictionOutcome,
  type PowerHomingMultiTargetAfflictionRequest,
  type PowerHomingMultiTargetAfflictionOutcomeResult,
  type PowerHomingMultiTargetAfflictionResult,
} from "../../power-uses/domain/execute-power-attack-homing-multi-target-affliction";
import {
  executeHomingMultiTargetPowerAttackWithWeakenOutcome,
  type PowerHomingMultiTargetWeakenRequest,
  type PowerHomingMultiTargetWeakenOutcomeResult,
  type PowerHomingMultiTargetWeakenResult,
} from "../../power-uses/domain/execute-power-attack-homing-multi-target-weaken";
import {
  executeHomingPowerAttackWithWeaken,
  type PowerAttackWithWeakenResult,
  type PowerHomingWeakenRequest,
} from "../../power-uses/domain/execute-power-attack-weaken";
import {
  executeSecondaryPowerAttackWithDamageResistance,
  type SecondaryPowerAttackWithDamageResistanceResult,
} from "../../power-uses/domain/execute-secondary-power-attack-damage-resistance";
import type { SecondaryDamageResistanceRequest } from "../../power-uses/domain/execute-power-attack-damage-resistance";
import {
  executeSecondaryPowerAttackWithAffliction,
  type SecondaryAfflictionRequest,
  type SecondaryPowerAttackWithAfflictionResult,
} from "../../power-uses/domain/execute-secondary-power-attack-affliction";
import {
  executeSecondaryPowerAttackWithWeaken,
  type SecondaryPowerAttackWithWeakenResult,
  type SecondaryWeakenRequest,
} from "../../power-uses/domain/execute-secondary-power-attack-weaken";
import {
  consumeSecondaryEffectSchedules,
  type SecondaryEffectSchedule,
  type SecondaryEffectScheduleState,
} from "../../power-uses/domain/secondary-effect-schedule";
import {
  consumeHomingAttackSchedules,
  createHomingAttackSchedule,
  type HomingAttackSchedule,
  type HomingAttackScheduleState,
} from "../../power-uses/domain/homing-attack-schedule";
import {
  createHomingMultiTargetDamageSchedule,
  type HomingMultiTargetDamageSchedule,
  type HomingMultiTargetDamageScheduleState,
} from "../../power-uses/domain/homing-multi-target-damage-schedule";
import {
  createHomingMultiTargetAfflictionSchedule,
  type HomingMultiTargetAfflictionSchedule as PersistedHomingMultiTargetAfflictionSchedule,
  type HomingMultiTargetAfflictionScheduleState,
} from "../../power-uses/domain/homing-multi-target-affliction-schedule";
import {
  createHomingMultiTargetWeakenSchedule,
  type HomingMultiTargetWeakenSchedule as PersistedHomingMultiTargetWeakenSchedule,
  type HomingMultiTargetWeakenScheduleState,
} from "../../power-uses/domain/homing-multi-target-weaken-schedule";
import {
  consumeHomingMultiTargetSchedules,
  createHomingMultiTargetScheduleState,
  splitHomingMultiTargetScheduleState,
  validateHomingMultiTargetScheduleState,
  type HomingMultiTargetScheduleEntry,
  type HomingMultiTargetScheduleState,
} from "../../power-uses/domain/homing-multi-target-schedule";
import {
  consumeProgressiveAfflictionSchedules,
  createProgressiveAfflictionSchedule,
  type ProgressiveAfflictionSchedule,
  type ProgressiveAfflictionScheduleState,
} from "../../power-uses/domain/progressive-affliction-schedule";
import {
  consumeProgressivePowerWeakenSchedules,
  createProgressivePowerWeakenScheduleForNextTurn,
  type ProgressivePowerWeakenSchedule,
  type ProgressivePowerWeakenScheduleState,
} from "../../power-uses/domain/progressive-weaken-schedule";
import {
  consumeProgressiveSimultaneousWeakenSchedules,
  createProgressiveSimultaneousWeakenScheduleForNextTurn,
  type ProgressiveSimultaneousWeakenSchedule,
  type ProgressiveSimultaneousWeakenScheduleState,
} from "../../power-uses/domain/progressive-simultaneous-weaken-schedule";
import {
  advanceSessionTurnDurations,
  advanceSessionDurations,
  advanceRegeneration,
  applySessionEvent,
  type RegenerationAdvanceResult,
  getSessionParticipantKind,
  type SessionState,
} from "../../session-state";
import {
  consumeCloudAreaSchedules,
  consumeCloudAreaSchedulesForTurn,
  createCloudAreaResolutionRecord,
  createCloudAreaScheduleState,
  createExpiredCloudAreaResolutionRecord,
  validateCloudAreaScheduleState,
  type CloudAreaResolutionRecord,
  type CloudAreaSchedule,
  type CloudAreaScheduleState,
} from "../../power-uses/domain/cloud-area-schedule";
import {
  executePowerNullifyAreaLinger,
  type PowerNullifyAreaUseRequest,
} from "../../power-uses/domain/execute-power-nullify";

export interface HomingMultiTargetDamageResistanceSchedule {
  request: PowerHomingMultiTargetDamageResistanceRequest;
  targetId: string;
  groupId?: string;
}

export interface HomingMultiTargetAfflictionSchedule {
  request: PowerHomingMultiTargetAfflictionRequest;
  targetId: string;
  groupId?: string;
}

export interface HomingMultiTargetWeakenSchedule {
  request: PowerHomingMultiTargetWeakenRequest;
  targetId: string;
  groupId?: string;
}

interface HomingMultiTargetRetryRequestShape {
  uses: readonly unknown[];
  attemptsRemaining: number;
  nextTurnKey: string;
}

interface HomingMultiTargetRetryEntry<
  Request extends HomingMultiTargetRetryRequestShape,
> {
  request: Request;
  targetId: string;
  id?: string;
  occurrenceId?: string;
  groupId?: string;
}

interface HomingScheduleIdentity {
  id?: string;
  occurrenceId?: string;
  groupId?: string;
}

interface HomingMultiTargetUseDetails {
  actorId: string;
  powerId: string;
  effectId: string;
  targetId: string;
}

function groupHomingMultiTargetRetryEntries<
  Request extends HomingMultiTargetRetryRequestShape,
>(
  entries: readonly HomingMultiTargetRetryEntry<Request>[],
  getUseDetails: (entry: unknown) => HomingMultiTargetUseDetails,
): HomingMultiTargetRetryEntry<Request>[][] {
  const groups = new Map<string, HomingMultiTargetRetryEntry<Request>[]>();
  for (const entry of entries) {
    const details = entry.request.uses.map(getUseDetails);
    const first = details[0];
    if (first === undefined) {
      throw new Error("homing multi-target retry request requires uses");
    }
    const groupKey = JSON.stringify({
      actorId: first.actorId,
      powerId: first.powerId,
      effectId: first.effectId,
      targetIds: details.map(({ targetId }) => targetId).sort(),
      nextTurnKey: entry.request.nextTurnKey,
      groupId: entry.groupId ?? null,
    });
    const group = groups.get(groupKey);
    if (group === undefined) {
      groups.set(groupKey, [entry]);
    } else {
      group.push(entry);
    }
  }
  return [...groups.values()];
}

function processHomingMultiTargetRetryGroups<
  Request extends HomingMultiTargetRetryRequestShape,
  Result extends object,
>(
  entries: readonly HomingMultiTargetRetryEntry<Request>[],
  getUseDetails: (entry: unknown) => HomingMultiTargetUseDetails,
  execute: (entry: HomingMultiTargetRetryEntry<Request>) => Result,
  getHoming: (result: Result) => Request | undefined,
  enqueue: (
    request: Request,
    identitiesByTarget: ReadonlyMap<string, HomingScheduleIdentity>,
  ) => void,
  collect: (result: Result) => void,
): void {
  for (const group of groupHomingMultiTargetRetryEntries(
    entries,
    getUseDetails,
  )) {
    const scheduled = group[0];
    if (scheduled === undefined) continue;
    const result = execute(scheduled);
    collect(result);
    const homing = getHoming(result);
    if (homing !== undefined) {
      enqueue(
        homing,
        new Map(
          group.map(({ targetId, id, occurrenceId, groupId }) => [
            targetId,
            { id, occurrenceId, groupId },
          ]),
        ),
      );
    }
  }
}

export interface AdvanceEncounterTurnOptions {
  recoverPendingExtraEffortFatigue?: boolean;
  moribundFortitude?: Readonly<Record<string, readonly CheckModifier[]>>;
  rollMoribundFortitude?: (participantId: string) => number;
  progressiveAfflictionSaves?: Readonly<
    Record<string, readonly ProgressiveAfflictionSaveRequest[]>
  >;
  rollProgressiveAffliction?: (
    request: ProgressiveAfflictionSaveRequest,
  ) => number;
  progressiveWeakenSaves?: Readonly<
    Record<string, readonly ProgressivePowerWeakenRequest[]>
  >;
  rollProgressiveWeaken?: (request: ProgressivePowerWeakenRequest) => number;
  progressiveSimultaneousWeakenSaves?: Readonly<
    Record<string, readonly ProgressiveSimultaneousPowerWeakenRequest[]>
  >;
  rollProgressiveSimultaneousWeaken?: (
    request: ProgressiveSimultaneousPowerWeakenRequest,
  ) => number;
  afflictionRecoverySaves?: Readonly<
    Record<string, readonly AfflictionRecoverySaveRequest[]>
  >;
  rollAfflictionRecovery?: (request: AfflictionRecoverySaveRequest) => number;
  secondaryDamageResistances?: Readonly<
    Record<string, readonly SecondaryDamageResistanceRequest[]>
  >;
  rollSecondaryDamageResistance?: (
    request: SecondaryDamageResistanceRequest,
  ) => number;
  secondaryAfflictionResistances?: Readonly<
    Record<string, readonly SecondaryAfflictionRequest[]>
  >;
  rollSecondaryAffliction?: (request: SecondaryAfflictionRequest) => number;
  secondaryWeakenResistances?: Readonly<
    Record<string, readonly SecondaryWeakenRequest[]>
  >;
  rollSecondaryWeaken?: (request: SecondaryWeakenRequest) => number;
  secondaryEffectSchedule?: SecondaryEffectScheduleState;
  secondaryEffectSchedules?: readonly SecondaryEffectSchedule[];
  homingAttackSchedule?: HomingAttackScheduleState;
  homingAttackSchedules?: readonly HomingAttackSchedule[];
  homingMultiTargetDamageSchedule?: HomingMultiTargetDamageScheduleState;
  homingMultiTargetDamageSchedules?: readonly HomingMultiTargetDamageSchedule[];
  homingMultiTargetAfflictionSchedule?: HomingMultiTargetAfflictionScheduleState;
  homingMultiTargetAfflictionSchedules?: readonly PersistedHomingMultiTargetAfflictionSchedule[];
  homingMultiTargetWeakenSchedule?: HomingMultiTargetWeakenScheduleState;
  homingMultiTargetWeakenSchedules?: readonly PersistedHomingMultiTargetWeakenSchedule[];
  homingMultiTargetSchedule?: HomingMultiTargetScheduleState;
  homingMultiTargetSchedules?: readonly HomingMultiTargetScheduleEntry[];
  progressiveAfflictionSchedule?: ProgressiveAfflictionScheduleState;
  progressiveAfflictionSchedules?: readonly ProgressiveAfflictionSchedule[];
  progressiveWeakenSchedule?: ProgressivePowerWeakenScheduleState;
  progressiveWeakenSchedules?: readonly ProgressivePowerWeakenSchedule[];
  progressiveSimultaneousWeakenSchedule?: ProgressiveSimultaneousWeakenScheduleState;
  progressiveSimultaneousWeakenSchedules?: readonly ProgressiveSimultaneousWeakenSchedule[];
  cloudAreaSchedule?: CloudAreaScheduleState;
  cloudReview?: ElevatedCloudReview;
  cloudAreaSchedules?: readonly CloudAreaSchedule[];
  rollCloudArea?: (schedule: CloudAreaSchedule) => number;
  homingPowerAttacks?: Readonly<
    Record<string, readonly PowerHomingAttackRequest[]>
  >;
  rollHomingPowerAttack?: (request: PowerHomingAttackRequest) => number;
  homingDamageResistances?: Readonly<
    Record<string, readonly PowerHomingDamageResistanceRequest[]>
  >;
  rollHomingDamageResistance?: (
    request: PowerHomingDamageResistanceRequest,
  ) => number;
  homingMultiTargetDamageResistances?: Readonly<
    Record<string, readonly HomingMultiTargetDamageResistanceSchedule[]>
  >;
  rollHomingMultiTargetDamageResistance?: (
    request: PowerHomingMultiTargetDamageResistanceRequest,
    targetId: string,
  ) => number;
  homingMultiTargetAfflictions?: Readonly<
    Record<string, readonly HomingMultiTargetAfflictionSchedule[]>
  >;
  rollHomingMultiTargetAffliction?: (
    request: PowerHomingMultiTargetAfflictionRequest,
    targetId: string,
  ) => number;
  homingMultiTargetWeakens?: Readonly<
    Record<string, readonly HomingMultiTargetWeakenSchedule[]>
  >;
  rollHomingMultiTargetWeaken?: (
    request: PowerHomingMultiTargetWeakenRequest,
    targetId: string,
  ) => number;
  homingWeakens?: Readonly<Record<string, readonly PowerHomingWeakenRequest[]>>;
  rollHomingWeaken?: (request: PowerHomingWeakenRequest) => number;
}

export interface AdvanceEncounterTurnResult {
  encounter: EncounterState;
  session: SessionState;
  activeParticipantId: string;
  fatigueApplied: number;
  extraEffortFatigueRecovered: number;
  roundAdvanced: boolean;
  regeneration: readonly RegenerationAdvanceResult[];
  moribundFortitude: readonly MoribundFortitudeCheckResult[];
  progressiveAfflictionSaves: readonly ProgressiveAfflictionSaveResult[];
  progressiveWeakenSaves: readonly ProgressivePowerWeakenResult[];
  progressiveSimultaneousWeakenSaves: readonly ProgressiveSimultaneousPowerWeakenResult[];
  afflictionRecoverySaves: readonly AfflictionRecoverySaveResult[];
  afflictionRecoverySchedule: AfflictionRecoveryScheduleState;
  secondaryDamageResistances: readonly SecondaryPowerAttackWithDamageResistanceResult[];
  secondaryAfflictionResistances: readonly SecondaryPowerAttackWithAfflictionResult[];
  secondaryWeakenResistances: readonly SecondaryPowerAttackWithWeakenResult[];
  secondaryEffectSchedule: SecondaryEffectScheduleState;
  homingAttackSchedule: HomingAttackScheduleState;
  homingMultiTargetDamageSchedule: HomingMultiTargetDamageScheduleState;
  homingMultiTargetAfflictionSchedule: HomingMultiTargetAfflictionScheduleState;
  homingMultiTargetWeakenSchedule: HomingMultiTargetWeakenScheduleState;
  homingMultiTargetSchedule: HomingMultiTargetScheduleState;
  progressiveAfflictionSchedule: ProgressiveAfflictionScheduleState;
  progressiveWeakenSchedule: ProgressivePowerWeakenScheduleState;
  progressiveSimultaneousWeakenSchedule: ProgressiveSimultaneousWeakenScheduleState;
  cloudAreaSchedule: CloudAreaScheduleState;
  cloudAreaResolutions: readonly CloudAreaResolutionRecord[];
  homingPowerAttacks: readonly PowerAttackUseResult[];
  homingDamageResistances: readonly PowerAttackWithDamageResistanceResult[];
  homingMultiTargetDamageResistances: readonly PowerHomingMultiTargetDamageResistanceResult[];
  homingMultiTargetAfflictions: readonly PowerHomingMultiTargetAfflictionResult[];
  homingMultiTargetAfflictionOutcomes: readonly PowerHomingMultiTargetAfflictionOutcomeResult[];
  homingMultiTargetWeakens: readonly PowerHomingMultiTargetWeakenResult[];
  homingMultiTargetWeakenOutcomes: readonly PowerHomingMultiTargetWeakenOutcomeResult[];
  homingWeakens: readonly PowerAttackWithWeakenResult[];
}

function getPendingFatigue(
  session: SessionState,
  participantId: string,
): number {
  return session.participants[participantId]?.extraEffort.pendingFatigue ?? 0;
}

function settleIncomingExtraEffortFatigue(
  session: SessionState,
  activeParticipantId: string,
  recoverPendingExtraEffortFatigue = false,
) {
  let nextSession = session;
  let fatigueApplied = 0;
  let extraEffortFatigueRecovered = 0;
  const normalFatigue = getPendingFatigue(nextSession, activeParticipantId);
  const newDeferred = nextSession.participants[activeParticipantId]?.extraEffort
    .deferredResistance?.some((entry) => !entry.due) === true;
  const incoming = nextSession.participants[activeParticipantId];
  const optedIn = incoming?.extraEffort.useHeroPointForFatigue === true;
  if (optedIn) {
    nextSession = applySessionEvent(nextSession, {
      type: "set-extra-effort-fatigue-recovery", participantId: activeParticipantId, enabled: false,
    }).state;
  }
  let recoverDeferred = false;
  const requestedRecovery = recoverPendingExtraEffortFatigue ||
    (optedIn && incoming.heroPoints > 0);
  if (requestedRecovery && (normalFatigue > 0 || newDeferred)) {
    nextSession = applySessionEvent(nextSession, {
      type: "spend-hero-point",
      participantId: activeParticipantId,
      purpose: "recovery",
    }).state;
    if (normalFatigue > 0) {
      nextSession = applySessionEvent(nextSession, {
        type: "cancel-extra-effort-fatigue",
        participantId: activeParticipantId,
      }).state;
      extraEffortFatigueRecovered = 1;
    } else {
      recoverDeferred = true;
    }
  }

  const pendingFatigue = getPendingFatigue(nextSession, activeParticipantId);
  if (pendingFatigue > 0) {
    nextSession = applySessionEvent(nextSession, {
      type: "apply-extra-effort-fatigue",
      participantId: activeParticipantId,
    }).state;
    fatigueApplied = pendingFatigue;
  }

  const deferred = startExtraEffortResistanceFatigue(nextSession, activeParticipantId, recoverDeferred);
  nextSession = deferred.state;
  fatigueApplied += deferred.applied;
  extraEffortFatigueRecovered += deferred.recovered;

  return { session: nextSession, fatigueApplied, extraEffortFatigueRecovered };
}

export function settleEncounterAfterDelay(
  next: EncounterState,
  session: SessionState | undefined,
): SessionState | undefined {
  if (!session || !next.activeParticipantId) return session;
  const restored = settleIncomingExtraEffortFatigue(
    expireFortuneIncomingTurn(
      expireIncomingFavoredEnvironment(
        expireIncomingAttackTradeoffStance(session, next.activeParticipantId), next.activeParticipantId, next.round,
      ), next.activeParticipantId,
    ),
    next.activeParticipantId,
  ).session;
  // Delay starts the incoming turn but does not complete the outgoing turn in
  // the same round. Only a genuinely crossed deadline lapses that power.
  const matured = reconcileSessionPersonalSize(reconcileSessionMovement(expireExtendedTeleportOnIncomingTurn(restored, next.activeParticipantId), {
    startingParticipantId: next.activeParticipantId,
    currentRound: next.round,
    suppressions: next.nullifySuppressions,
  }), { currentRound: next.round, suppressions: next.nullifySuppressions });
  return reconcileSessionEnhancedTraits(matured, { currentRound: next.round, suppressions: next.nullifySuppressions });
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateOptions(
  encounter: EncounterState,
  session: SessionState,
  options: AdvanceEncounterTurnOptions | undefined,
): void {
  if (options === undefined) return;
  if (typeof options !== "object" || options === null) {
    throw new Error("advance encounter turn options must be an object");
  }
  if (
    options.recoverPendingExtraEffortFatigue !== undefined &&
    typeof options.recoverPendingExtraEffortFatigue !== "boolean"
  ) {
    throw new Error("pending extra effort recovery option must be boolean");
  }
  if (
    options.moribundFortitude !== undefined &&
    (typeof options.moribundFortitude !== "object" ||
      options.moribundFortitude === null ||
      Array.isArray(options.moribundFortitude))
  ) {
    throw new Error("moribund fortitude schedule must be an object");
  }
  if (
    options.rollMoribundFortitude !== undefined &&
    typeof options.rollMoribundFortitude !== "function"
  ) {
    throw new Error("moribund fortitude roller must be a function");
  }
  if (
    options.progressiveAfflictionSaves !== undefined &&
    (typeof options.progressiveAfflictionSaves !== "object" ||
      options.progressiveAfflictionSaves === null ||
      Array.isArray(options.progressiveAfflictionSaves))
  ) {
    throw new Error("progressive affliction schedule must be an object");
  }
  if (
    options.rollProgressiveAffliction !== undefined &&
    typeof options.rollProgressiveAffliction !== "function"
  ) {
    throw new Error("progressive affliction roller must be a function");
  }
  if (
    options.progressiveWeakenSaves !== undefined &&
    (typeof options.progressiveWeakenSaves !== "object" ||
      options.progressiveWeakenSaves === null ||
      Array.isArray(options.progressiveWeakenSaves))
  ) {
    throw new Error("progressive weaken schedule must be an object");
  }
  if (
    options.rollProgressiveWeaken !== undefined &&
    typeof options.rollProgressiveWeaken !== "function"
  ) {
    throw new Error("progressive weaken roller must be a function");
  }
  if (
    options.progressiveSimultaneousWeakenSaves !== undefined &&
    (typeof options.progressiveSimultaneousWeakenSaves !== "object" ||
      options.progressiveSimultaneousWeakenSaves === null ||
      Array.isArray(options.progressiveSimultaneousWeakenSaves))
  ) {
    throw new Error(
      "progressive simultaneous weaken schedule must be an object",
    );
  }
  if (
    options.rollProgressiveSimultaneousWeaken !== undefined &&
    typeof options.rollProgressiveSimultaneousWeaken !== "function"
  ) {
    throw new Error(
      "progressive simultaneous weaken roller must be a function",
    );
  }
  if (
    options.afflictionRecoverySaves !== undefined &&
    (typeof options.afflictionRecoverySaves !== "object" ||
      options.afflictionRecoverySaves === null ||
      Array.isArray(options.afflictionRecoverySaves))
  ) {
    throw new Error("affliction recovery schedule must be an object");
  }
  if (
    options.rollAfflictionRecovery !== undefined &&
    typeof options.rollAfflictionRecovery !== "function"
  ) {
    throw new Error("affliction recovery roller must be a function");
  }
  if (
    options.secondaryDamageResistances !== undefined &&
    (typeof options.secondaryDamageResistances !== "object" ||
      options.secondaryDamageResistances === null ||
      Array.isArray(options.secondaryDamageResistances))
  ) {
    throw new Error("secondary damage resistance schedule must be an object");
  }
  if (
    options.rollSecondaryDamageResistance !== undefined &&
    typeof options.rollSecondaryDamageResistance !== "function"
  ) {
    throw new Error("secondary damage resistance roller must be a function");
  }
  if (
    options.secondaryWeakenResistances !== undefined &&
    (typeof options.secondaryWeakenResistances !== "object" ||
      options.secondaryWeakenResistances === null ||
      Array.isArray(options.secondaryWeakenResistances))
  ) {
    throw new Error("secondary weaken resistance schedule must be an object");
  }
  if (
    options.rollSecondaryWeaken !== undefined &&
    typeof options.rollSecondaryWeaken !== "function"
  ) {
    throw new Error("secondary weaken roller must be a function");
  }
  if (
    options.homingPowerAttacks !== undefined &&
    (typeof options.homingPowerAttacks !== "object" ||
      options.homingPowerAttacks === null ||
      Array.isArray(options.homingPowerAttacks))
  ) {
    throw new Error("homing attack schedule must be an object");
  }
  if (
    options.homingAttackSchedule !== undefined &&
    (typeof options.homingAttackSchedule !== "object" ||
      options.homingAttackSchedule === null ||
      Array.isArray(options.homingAttackSchedule))
  ) {
    throw new Error("persisted Homing attack schedule must be an object");
  }
  if (
    options.homingAttackSchedules !== undefined &&
    !Array.isArray(options.homingAttackSchedules)
  ) {
    throw new Error("persisted Homing attack schedules must be a list");
  }
  if (
    options.homingMultiTargetDamageSchedule !== undefined &&
    (typeof options.homingMultiTargetDamageSchedule !== "object" ||
      options.homingMultiTargetDamageSchedule === null ||
      Array.isArray(options.homingMultiTargetDamageSchedule))
  ) {
    throw new Error(
      "persisted Homing multi-target damage schedule must be an object",
    );
  }
  if (
    options.homingMultiTargetDamageSchedules !== undefined &&
    !Array.isArray(options.homingMultiTargetDamageSchedules)
  ) {
    throw new Error(
      "persisted Homing multi-target damage schedules must be a list",
    );
  }
  if (
    options.homingMultiTargetAfflictionSchedule !== undefined &&
    (typeof options.homingMultiTargetAfflictionSchedule !== "object" ||
      options.homingMultiTargetAfflictionSchedule === null ||
      Array.isArray(options.homingMultiTargetAfflictionSchedule))
  ) {
    throw new Error(
      "persisted Homing multi-target affliction schedule must be an object",
    );
  }
  if (
    options.homingMultiTargetAfflictionSchedules !== undefined &&
    !Array.isArray(options.homingMultiTargetAfflictionSchedules)
  ) {
    throw new Error(
      "persisted Homing multi-target affliction schedules must be a list",
    );
  }
  if (
    options.homingMultiTargetWeakenSchedule !== undefined &&
    (typeof options.homingMultiTargetWeakenSchedule !== "object" ||
      options.homingMultiTargetWeakenSchedule === null ||
      Array.isArray(options.homingMultiTargetWeakenSchedule))
  ) {
    throw new Error(
      "persisted Homing multi-target weaken schedule must be an object",
    );
  }
  if (
    options.homingMultiTargetWeakenSchedules !== undefined &&
    !Array.isArray(options.homingMultiTargetWeakenSchedules)
  ) {
    throw new Error(
      "persisted Homing multi-target weaken schedules must be a list",
    );
  }
  if (options.homingMultiTargetSchedule !== undefined) {
    validateHomingMultiTargetScheduleState(options.homingMultiTargetSchedule);
  }
  if (options.homingMultiTargetSchedules !== undefined) {
    if (!Array.isArray(options.homingMultiTargetSchedules)) {
      throw new Error("persisted Homing multi-target schedules must be a list");
    }
    validateHomingMultiTargetScheduleState({
      version: 1,
      pending: options.homingMultiTargetSchedules,
    });
  }
  if (
    options.rollHomingPowerAttack !== undefined &&
    typeof options.rollHomingPowerAttack !== "function"
  ) {
    throw new Error("homing attack roller must be a function");
  }

  if (
    options.homingDamageResistances !== undefined &&
    (typeof options.homingDamageResistances !== "object" ||
      options.homingDamageResistances === null ||
      Array.isArray(options.homingDamageResistances))
  ) {
    throw new Error("homing damage resistance schedule must be an object");
  }
  if (
    options.rollHomingDamageResistance !== undefined &&
    typeof options.rollHomingDamageResistance !== "function"
  ) {
    throw new Error("homing damage resistance roller must be a function");
  }
  if (
    options.homingMultiTargetDamageResistances !== undefined &&
    (typeof options.homingMultiTargetDamageResistances !== "object" ||
      options.homingMultiTargetDamageResistances === null ||
      Array.isArray(options.homingMultiTargetDamageResistances))
  ) {
    throw new Error(
      "homing multi-target damage resistance schedule must be an object",
    );
  }
  if (
    options.rollHomingMultiTargetDamageResistance !== undefined &&
    typeof options.rollHomingMultiTargetDamageResistance !== "function"
  ) {
    throw new Error(
      "homing multi-target damage resistance roller must be a function",
    );
  }
  if (
    options.homingMultiTargetAfflictions !== undefined &&
    (typeof options.homingMultiTargetAfflictions !== "object" ||
      options.homingMultiTargetAfflictions === null ||
      Array.isArray(options.homingMultiTargetAfflictions))
  ) {
    throw new Error(
      "homing multi-target affliction schedule must be an object",
    );
  }
  if (
    options.rollHomingMultiTargetAffliction !== undefined &&
    typeof options.rollHomingMultiTargetAffliction !== "function"
  ) {
    throw new Error("homing multi-target affliction roller must be a function");
  }
  if (
    options.homingMultiTargetWeakens !== undefined &&
    (typeof options.homingMultiTargetWeakens !== "object" ||
      options.homingMultiTargetWeakens === null ||
      Array.isArray(options.homingMultiTargetWeakens))
  ) {
    throw new Error("homing multi-target weaken schedule must be an object");
  }
  if (
    options.rollHomingMultiTargetWeaken !== undefined &&
    typeof options.rollHomingMultiTargetWeaken !== "function"
  ) {
    throw new Error("homing multi-target weaken roller must be a function");
  }
  if (options.cloudAreaSchedule !== undefined) {
    validateCloudAreaScheduleState(options.cloudAreaSchedule);
  }
  if (options.cloudAreaSchedules !== undefined) {
    if (!Array.isArray(options.cloudAreaSchedules)) {
      throw new Error("persisted Cloud area schedules must be a list");
    }
    createCloudAreaScheduleState(options.cloudAreaSchedules);
  }
  if (
    options.rollCloudArea !== undefined &&
    typeof options.rollCloudArea !== "function"
  ) {
    throw new Error("Cloud area roller must be a function");
  }

  for (const [participantId, modifiers] of Object.entries(
    options.moribundFortitude ?? {},
  )) {
    assertNonEmpty(participantId, "scheduled participant id must not be empty");
    if (!Array.isArray(modifiers)) {
      throw new Error("moribund fortitude modifiers must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error("scheduled participant must exist in encounter");
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error("scheduled participant must exist in session");
    }
    if (
      !session.participants[participantId].conditions.some(
        (condition) => condition.conditionId === "moribundo",
      )
    ) {
      throw new Error("scheduled participant must have moribundo condition");
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.progressiveAfflictionSaves ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "progressive scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("progressive affliction requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "progressive scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "progressive scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error("progressive affliction request must be an object");
      }
      if (request.targetId !== participantId) {
        throw new Error(
          "progressive schedule target must match participant key",
        );
      }
      assertNonEmpty(
        request.actorId,
        "progressive affliction actor id must not be empty",
      );
      assertNonEmpty(
        request.targetId,
        "progressive affliction target id must not be empty",
      );
      assertNonEmpty(
        request.effectId,
        "progressive affliction effect id must not be empty",
      );
      assertNonEmpty(
        request.conditionInstanceIdPrefix,
        "progressive affliction condition instance id prefix must not be empty",
      );
      if (!Array.isArray(request.modifiers)) {
        throw new Error("progressive affliction modifiers must be a list");
      }
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.secondaryDamageResistances ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "secondary damage resistance scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("secondary damage resistance requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "secondary damage resistance scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "secondary damage resistance scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error(
          "secondary damage resistance request must be an object",
        );
      }
      if (request.use.actorId !== participantId) {
        throw new Error(
          "secondary damage resistance schedule actor must match participant key",
        );
      }
      if (!Object.prototype.hasOwnProperty.call(request, "initialTurnKey")) {
        throw new Error(
          "secondary damage resistance initial turn key must be provided",
        );
      }
      assertNonEmpty(
        request.initialTurnKey,
        "secondary damage resistance initial turn key must not be empty",
      );
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.secondaryAfflictionResistances ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "secondary affliction scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("secondary affliction requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "secondary affliction scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "secondary affliction scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error("secondary affliction request must be an object");
      }
      if (request.use.actorId !== participantId) {
        throw new Error(
          "secondary affliction schedule actor must match participant key",
        );
      }
      if (!Object.prototype.hasOwnProperty.call(request, "initialTurnKey")) {
        throw new Error(
          "secondary affliction initial turn key must be provided",
        );
      }
      assertNonEmpty(
        request.initialTurnKey,
        "secondary affliction initial turn key must not be empty",
      );
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.secondaryWeakenResistances ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "secondary weaken scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("secondary weaken requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "secondary weaken scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "secondary weaken scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error("secondary weaken request must be an object");
      }
      if (request.use.actorId !== participantId) {
        throw new Error(
          "secondary weaken schedule actor must match participant key",
        );
      }
      if (!Object.prototype.hasOwnProperty.call(request, "initialTurnKey")) {
        throw new Error("secondary weaken initial turn key must be provided");
      }
      assertNonEmpty(
        request.initialTurnKey,
        "secondary weaken initial turn key must not be empty",
      );
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.homingPowerAttacks ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "homing scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("homing attack requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error("homing scheduled participant must exist in encounter");
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error("homing scheduled participant must exist in session");
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error("homing attack request must be an object");
      }
      if (
        typeof request.use !== "object" ||
        request.use === null ||
        request.use.actorId !== participantId
      ) {
        throw new Error(
          "homing attack schedule actor must match participant key",
        );
      }
      assertNonEmpty(
        request.nextTurnKey,
        "homing scheduled next turn key must not be empty",
      );
      if (
        !Number.isInteger(request.attemptsRemaining) ||
        request.attemptsRemaining <= 0
      ) {
        throw new Error(
          "homing scheduled attempts remaining must be a positive integer",
        );
      }
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.homingDamageResistances ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "homing damage resistance scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("homing damage resistance requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "homing damage resistance scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "homing damage resistance scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (
        typeof request !== "object" ||
        request === null ||
        typeof request.use !== "object" ||
        request.use === null ||
        typeof request.use.use !== "object" ||
        request.use.use === null
      ) {
        throw new Error("homing damage resistance request must be an object");
      }
      if (request.use.use.actorId !== participantId) {
        throw new Error(
          "homing damage resistance schedule actor must match participant key",
        );
      }
      assertNonEmpty(
        request.nextTurnKey,
        "homing damage resistance scheduled next turn key must not be empty",
      );
      if (
        !Number.isInteger(request.attemptsRemaining) ||
        request.attemptsRemaining <= 0
      ) {
        throw new Error(
          "homing damage resistance scheduled attempts remaining must be a positive integer",
        );
      }
    }
  }

  for (const [participantId, schedules] of Object.entries(
    options.homingMultiTargetDamageResistances ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "homing multi-target damage scheduled participant id must not be empty",
    );
    if (!Array.isArray(schedules)) {
      throw new Error("homing multi-target damage schedules must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "homing multi-target damage scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "homing multi-target damage scheduled participant must exist in session",
      );
    }
    for (const schedule of schedules) {
      if (
        typeof schedule !== "object" ||
        schedule === null ||
        typeof schedule.request !== "object" ||
        schedule.request === null
      ) {
        throw new Error(
          "homing multi-target damage schedule entry must be an object",
        );
      }
      const request =
        schedule.request as PowerHomingMultiTargetDamageResistanceRequest;
      if (!Array.isArray(request.uses) || request.uses.length === 0) {
        throw new Error(
          "homing multi-target damage schedule requires pending uses",
        );
      }
      if (request.uses[0].use.use.actorId !== participantId) {
        throw new Error(
          "homing multi-target damage schedule actor must match participant key",
        );
      }
      assertNonEmpty(
        schedule.targetId,
        "homing multi-target damage schedule target id must not be empty",
      );
      if (
        !request.uses.some(({ use }) => use.use.targetId === schedule.targetId)
      ) {
        throw new Error(
          "homing multi-target damage schedule target must be pending",
        );
      }
      assertNonEmpty(
        request.nextTurnKey,
        "homing multi-target damage scheduled next turn key must not be empty",
      );
      if (
        !Number.isInteger(request.attemptsRemaining) ||
        request.attemptsRemaining <= 0
      ) {
        throw new Error(
          "homing multi-target damage scheduled attempts remaining must be a positive integer",
        );
      }
    }
  }

  for (const [participantId, schedules] of Object.entries(
    options.homingMultiTargetAfflictions ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "homing multi-target affliction scheduled participant id must not be empty",
    );
    if (!Array.isArray(schedules)) {
      throw new Error(
        "homing multi-target affliction schedules must be a list",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "homing multi-target affliction scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "homing multi-target affliction scheduled participant must exist in session",
      );
    }
    for (const schedule of schedules) {
      if (
        typeof schedule !== "object" ||
        schedule === null ||
        typeof schedule.request !== "object" ||
        schedule.request === null
      ) {
        throw new Error(
          "homing multi-target affliction schedule entry must be an object",
        );
      }
      const request =
        schedule.request as PowerHomingMultiTargetAfflictionRequest;
      if (!Array.isArray(request.uses) || request.uses.length === 0) {
        throw new Error(
          "homing multi-target affliction schedule requires pending uses",
        );
      }
      if (request.uses[0].use.use.actorId !== participantId) {
        throw new Error(
          "homing multi-target affliction schedule actor must match participant key",
        );
      }
      assertNonEmpty(
        schedule.targetId,
        "homing multi-target affliction schedule target id must not be empty",
      );
      if (
        !request.uses.some(({ use }) => use.use.targetId === schedule.targetId)
      ) {
        throw new Error(
          "homing multi-target affliction schedule target must be pending",
        );
      }
      assertNonEmpty(
        request.nextTurnKey,
        "homing multi-target affliction scheduled next turn key must not be empty",
      );
      if (
        !Number.isInteger(request.attemptsRemaining) ||
        request.attemptsRemaining <= 0
      ) {
        throw new Error(
          "homing multi-target affliction scheduled attempts remaining must be a positive integer",
        );
      }
    }
  }

  for (const [participantId, schedules] of Object.entries(
    options.homingMultiTargetWeakens ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "homing multi-target weaken scheduled participant id must not be empty",
    );
    if (!Array.isArray(schedules)) {
      throw new Error("homing multi-target weaken schedules must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "homing multi-target weaken scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "homing multi-target weaken scheduled participant must exist in session",
      );
    }
    for (const schedule of schedules) {
      if (
        typeof schedule !== "object" ||
        schedule === null ||
        typeof schedule.request !== "object" ||
        schedule.request === null
      ) {
        throw new Error(
          "homing multi-target weaken schedule entry must be an object",
        );
      }
      const request = schedule.request as PowerHomingMultiTargetWeakenRequest;
      if (!Array.isArray(request.uses) || request.uses.length === 0) {
        throw new Error(
          "homing multi-target weaken schedule requires pending uses",
        );
      }
      if (request.uses[0].use.use.actorId !== participantId) {
        throw new Error(
          "homing multi-target weaken schedule actor must match participant key",
        );
      }
      assertNonEmpty(
        schedule.targetId,
        "homing multi-target weaken schedule target id must not be empty",
      );
      if (
        !request.uses.some(({ use }) => use.use.targetId === schedule.targetId)
      ) {
        throw new Error(
          "homing multi-target weaken schedule target must be pending",
        );
      }
      assertNonEmpty(
        request.nextTurnKey,
        "homing multi-target weaken scheduled next turn key must not be empty",
      );
      if (
        !Number.isInteger(request.attemptsRemaining) ||
        request.attemptsRemaining <= 0
      ) {
        throw new Error(
          "homing multi-target weaken scheduled attempts remaining must be a positive integer",
        );
      }
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.homingWeakens ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "homing weaken scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("homing weaken requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "homing weaken scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "homing weaken scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (
        typeof request !== "object" ||
        request === null ||
        typeof request.use !== "object" ||
        request.use === null ||
        typeof request.use.use !== "object" ||
        request.use.use === null
      ) {
        throw new Error("homing weaken request must be an object");
      }
      if (request.use.use.actorId !== participantId) {
        throw new Error(
          "homing weaken schedule actor must match participant key",
        );
      }
      assertNonEmpty(
        request.nextTurnKey,
        "homing weaken scheduled next turn key must not be empty",
      );
      if (
        !Number.isInteger(request.attemptsRemaining) ||
        request.attemptsRemaining <= 0
      ) {
        throw new Error(
          "homing weaken scheduled attempts remaining must be a positive integer",
        );
      }
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.progressiveWeakenSaves ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "progressive weaken scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("progressive weaken requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "progressive weaken scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "progressive weaken scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error("progressive weaken request must be an object");
      }
      if (request.targetId !== participantId) {
        throw new Error(
          "progressive weaken schedule target must match participant key",
        );
      }
      assertNonEmpty(
        request.actorId,
        "progressive weaken actor id must not be empty",
      );
      assertNonEmpty(
        request.targetId,
        "progressive weaken target id must not be empty",
      );
      assertNonEmpty(
        request.effectId,
        "progressive weaken effect id must not be empty",
      );
      assertNonEmpty(
        request.traitId,
        "progressive weaken trait id must not be empty",
      );
      if (!Array.isArray(request.resistanceModifiers)) {
        throw new Error(
          "progressive weaken resistance modifiers must be a list",
        );
      }
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.progressiveSimultaneousWeakenSaves ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "progressive simultaneous weaken scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error(
        "progressive simultaneous weaken requests must be a list",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "progressive simultaneous weaken scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "progressive simultaneous weaken scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error(
          "progressive simultaneous weaken request must be an object",
        );
      }
      if (request.targetId !== participantId) {
        throw new Error(
          "progressive simultaneous weaken schedule target must match participant key",
        );
      }
      assertNonEmpty(
        request.actorId,
        "progressive simultaneous weaken actor id must not be empty",
      );
      assertNonEmpty(
        request.targetId,
        "progressive simultaneous weaken target id must not be empty",
      );
      assertNonEmpty(
        request.effectId,
        "progressive simultaneous weaken effect id must not be empty",
      );
      if (!Array.isArray(request.traitIds)) {
        throw new Error(
          "progressive simultaneous weaken trait ids must be a list",
        );
      }
      if (!Array.isArray(request.resistanceModifiers)) {
        throw new Error(
          "progressive simultaneous weaken resistance modifiers must be a list",
        );
      }
    }
  }

  for (const [participantId, requests] of Object.entries(
    options.afflictionRecoverySaves ?? {},
  )) {
    assertNonEmpty(
      participantId,
      "affliction recovery scheduled participant id must not be empty",
    );
    if (!Array.isArray(requests)) {
      throw new Error("affliction recovery requests must be a list");
    }
    if (
      !Object.prototype.hasOwnProperty.call(
        encounter.participants,
        participantId,
      )
    ) {
      throw new Error(
        "affliction recovery scheduled participant must exist in encounter",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(session.participants, participantId)
    ) {
      throw new Error(
        "affliction recovery scheduled participant must exist in session",
      );
    }
    for (const request of requests) {
      if (typeof request !== "object" || request === null) {
        throw new Error("affliction recovery request must be an object");
      }
      if (request.targetId !== participantId) {
        throw new Error(
          "affliction recovery schedule target must match participant key",
        );
      }
      assertNonEmpty(
        request.actorId,
        "affliction recovery actor id must not be empty",
      );
      assertNonEmpty(
        request.targetId,
        "affliction recovery target id must not be empty",
      );
      assertNonEmpty(
        request.effectId,
        "affliction recovery effect id must not be empty",
      );
      if (!Array.isArray(request.modifiers)) {
        throw new Error("affliction recovery modifiers must be a list");
      }
    }
  }
}

function hasRecoverableAfflictionCondition(
  session: SessionState,
  schedule: AfflictionRecoverySchedule,
): boolean {
  const source = `power:${schedule.request.power.id}:effect:${schedule.request.effectId}`;
  const conditions =
    session.participants[schedule.request.targetId]?.conditions.filter(
      (condition) => condition.source === source,
    ) ?? [];
  if (conditions.length === 0) return false;
  return conditions.every((condition) => (condition.stage ?? 1) < 3);
}

function createCloudAreaLingerRequest(
  schedule: CloudAreaSchedule,
  session: SessionState,
  selectedTargetIds: readonly string[],
): PowerNullifyAreaUseRequest | null {
  const targetEffect = schedule.target.targetEffect;
  if (targetEffect?.targetCharacter === undefined) return null;

  return {
    power: schedule.power,
    actorId: schedule.actorId,
    targets: [
      {
        targetId: schedule.target.targetId,
        targetEffect: {
          ...targetEffect,
          targetCharacter: {
            ...targetEffect.targetCharacter,
            participantId: schedule.target.targetId,
            session,
          },
        },
      },
    ],
    rule: {
      effectId: schedule.effectId,
      actionType: "standard",
    },
    selectionMode: "geometry",
    selectedTargetIds,
  };
}

export function advanceEncounterRoundDurations(
  previous: EncounterState,
  next: EncounterState,
  session: SessionState,
): { session: SessionState; regeneration: RegenerationAdvanceResult[] } {
  const regeneration: RegenerationAdvanceResult[] = [];
  if (next.round <= previous.round) return { session, regeneration };
  let advanced = advanceSessionDurations(session);
  for (const participantId of Object.keys(advanced.participants)) {
    const result = advanceRegeneration(advanced, participantId);
    advanced = result.state;
    if (result.changed) regeneration.push(result);
  }
  return { session: advanced, regeneration };
}

export function settleRoundMoribundFortitude(
  previousEncounter: EncounterState,
  nextEncounter: EncounterState,
  previousSession: SessionState,
  nextSession: SessionState,
  scheduled: Readonly<Record<string, readonly CheckModifier[]>> | undefined,
  roll?: (participantId: string) => number,
  automaticStabilization?: ReadonlySet<string>,
): {
  session: SessionState;
  checks: MoribundFortitudeCheckResult[];
} {
  const checks: MoribundFortitudeCheckResult[] = [];
  let session = nextSession;
  if (nextEncounter.round <= previousEncounter.round) {
    return { session, checks };
  }
  for (const participantId of nextEncounter.initiativeOrder) {
    const stabilize = automaticStabilization?.has(participantId) === true && !hasEnvironmentalAirRestriction(session, participantId);
    const modifiers = scheduled && Object.hasOwn(scheduled, participantId)
      ? scheduled[participantId]
      : undefined;
    if (!stabilize && modifiers === undefined) continue;
    const previous = previousSession.participants[participantId]?.conditions.find(
      (condition) => condition.conditionId === "moribundo",
    );
    const current = session.participants[participantId]?.conditions.find(
      (condition) => condition.conditionId === "moribundo",
    );
    // Expired, cured and newly applied conditions are not the scheduled source.
    if (!previous || !current || previous.id !== current.id) continue;
    if (stabilize) {
      session = applySessionEvent(session, {
        type: "remove-condition",
        participantId,
        conditionInstanceId: current.id,
      }).state;
      continue;
    }
    if (modifiers === undefined) continue;
    const result = executeMoribundFortitudeCheck(
      session,
      { participantId, modifiers },
      roll === undefined ? undefined : () => roll(participantId),
    );
    session = result.session;
    checks.push(result);
  }
  return { session, checks };
}

export function advanceEncounterTurn(
  encounter: EncounterState,
  session: SessionState,
  options?: AdvanceEncounterTurnOptions,
): AdvanceEncounterTurnResult {
  assertEncounterMutationAllowed(encounter);
  validateOptions(encounter, session, options);

  let encounterWithSchedule = encounter;
  if (options?.homingMultiTargetSchedule !== undefined) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-homing-multi-target-schedule",
      schedule: options.homingMultiTargetSchedule,
    }).state;
  }
  const newHomingMultiTargetSchedules =
    options?.homingMultiTargetSchedules ?? [];
  if (newHomingMultiTargetSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-homing-multi-target-schedules",
      schedules: newHomingMultiTargetSchedules,
    }).state;
  }
  if (
    encounterWithSchedule.homingMultiTargetDamageSchedule === undefined &&
    options?.homingMultiTargetDamageSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-homing-multi-target-damage-schedule",
      schedule: options.homingMultiTargetDamageSchedule,
    }).state;
  }
  const newHomingMultiTargetDamageSchedules =
    options?.homingMultiTargetDamageSchedules ?? [];
  if (newHomingMultiTargetDamageSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-homing-multi-target-damage-schedules",
      schedules: newHomingMultiTargetDamageSchedules,
    }).state;
  }
  if (
    encounterWithSchedule.homingMultiTargetAfflictionSchedule === undefined &&
    options?.homingMultiTargetAfflictionSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-homing-multi-target-affliction-schedule",
      schedule: options.homingMultiTargetAfflictionSchedule,
    }).state;
  }
  const newHomingMultiTargetAfflictionSchedules =
    options?.homingMultiTargetAfflictionSchedules ?? [];
  if (newHomingMultiTargetAfflictionSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-homing-multi-target-affliction-schedules",
      schedules: newHomingMultiTargetAfflictionSchedules,
    }).state;
  }
  if (
    encounterWithSchedule.homingMultiTargetWeakenSchedule === undefined &&
    options?.homingMultiTargetWeakenSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-homing-multi-target-weaken-schedule",
      schedule: options.homingMultiTargetWeakenSchedule,
    }).state;
  }
  const newHomingMultiTargetWeakenSchedules =
    options?.homingMultiTargetWeakenSchedules ?? [];
  if (newHomingMultiTargetWeakenSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-homing-multi-target-weaken-schedules",
      schedules: newHomingMultiTargetWeakenSchedules,
    }).state;
  }

  if (
    encounterWithSchedule.homingAttackSchedule === undefined &&
    options?.homingAttackSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-homing-attack-schedule",
      schedule: options.homingAttackSchedule,
    }).state;
  }
  const newHomingAttackSchedules = options?.homingAttackSchedules ?? [];
  if (newHomingAttackSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-homing-attack-schedules",
      schedules: newHomingAttackSchedules,
    }).state;
  }

  if (
    encounterWithSchedule.secondaryEffectSchedule === undefined &&
    options?.secondaryEffectSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-secondary-effect-schedule",
      schedule: options.secondaryEffectSchedule,
    }).state;
  }
  const newSecondaryEffectSchedules = options?.secondaryEffectSchedules ?? [];
  if (newSecondaryEffectSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-secondary-effect-schedules",
      schedules: newSecondaryEffectSchedules,
    }).state;
  }

  if (
    encounterWithSchedule.progressiveAfflictionSchedule === undefined &&
    options?.progressiveAfflictionSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-progressive-affliction-schedule",
      schedule: options.progressiveAfflictionSchedule,
    }).state;
  }
  const newProgressiveAfflictionSchedules =
    options?.progressiveAfflictionSchedules ?? [];
  if (newProgressiveAfflictionSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-progressive-affliction-schedules",
      schedules: newProgressiveAfflictionSchedules,
    }).state;
  }

  if (
    encounterWithSchedule.progressiveWeakenSchedule === undefined &&
    options?.progressiveWeakenSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-progressive-weaken-schedule",
      schedule: options.progressiveWeakenSchedule,
    }).state;
  }
  const newProgressiveWeakenSchedules =
    options?.progressiveWeakenSchedules ?? [];
  if (newProgressiveWeakenSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-progressive-weaken-schedules",
      schedules: newProgressiveWeakenSchedules,
    }).state;
  }

  if (
    encounterWithSchedule.progressiveSimultaneousWeakenSchedule === undefined &&
    options?.progressiveSimultaneousWeakenSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-progressive-simultaneous-weaken-schedule",
      schedule: options.progressiveSimultaneousWeakenSchedule,
    }).state;
  }
  const newProgressiveSimultaneousWeakenSchedules =
    options?.progressiveSimultaneousWeakenSchedules ?? [];
  if (newProgressiveSimultaneousWeakenSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-progressive-simultaneous-weaken-schedules",
      schedules: newProgressiveSimultaneousWeakenSchedules,
    }).state;
  }

  if (
    encounterWithSchedule.cloudAreaSchedule === undefined &&
    options?.cloudAreaSchedule !== undefined
  ) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "replace-cloud-area-schedule",
      schedule: options.cloudAreaSchedule,
    }).state;
  }
  const newCloudAreaSchedules = options?.cloudAreaSchedules ?? [];
  if (newCloudAreaSchedules.length > 0) {
    encounterWithSchedule = applyEncounterEvent(encounterWithSchedule, {
      type: "enqueue-cloud-area-schedules",
      schedules: newCloudAreaSchedules,
    }).state;
  }

  const queuedSecondaryEffectSchedule =
    encounterWithSchedule.secondaryEffectSchedule ?? { pending: [] };
  const queuedHomingAttackSchedule =
    encounterWithSchedule.homingAttackSchedule ?? { pending: [] };
  const queuedHomingMultiTargetDamageSchedule =
    encounterWithSchedule.homingMultiTargetDamageSchedule ?? { pending: [] };
  const queuedHomingMultiTargetAfflictionSchedule =
    encounterWithSchedule.homingMultiTargetAfflictionSchedule ?? {
      pending: [],
    };
  const queuedHomingMultiTargetWeakenSchedule =
    encounterWithSchedule.homingMultiTargetWeakenSchedule ?? {
      pending: [],
    };
  const queuedAfflictionRecoverySchedule =
    encounterWithSchedule.afflictionRecoverySchedule ?? { pending: [] };
  const queuedProgressiveAfflictionSchedule =
    encounterWithSchedule.progressiveAfflictionSchedule ?? { pending: [] };
  const queuedProgressiveWeakenSchedule =
    encounterWithSchedule.progressiveWeakenSchedule ?? { pending: [] };
  const queuedProgressiveSimultaneousWeakenSchedule =
    encounterWithSchedule.progressiveSimultaneousWeakenSchedule ?? {
      pending: [],
    };
  const queuedCloudAreaSchedule =
    encounterWithSchedule.cloudAreaSchedule ?? createCloudAreaScheduleState();
  const encounterTransition = applyEncounterEvent(
    encounterWithSchedule,
    { type: "advance-turn" },
    session,
  );
  let nextEncounter = pruneEncounterConcentration(
    encounterTransition.state,
    encounter,
  );
  const activeParticipantId = nextEncounter.activeParticipantId;

  if (activeParticipantId === null) {
    throw new Error("encounter turn must have an active participant");
  }

  const cloudAreaTurnKey = `${nextEncounter.round}:${activeParticipantId}`;
  const availableCloudTargetIds = new Set(
    Object.keys(nextEncounter.participants).filter(
      (participantId) => session.participants[participantId] !== undefined,
    ),
  );
  const cloudAreaConsumption = consumeCloudAreaSchedulesForTurn(
    queuedCloudAreaSchedule,
    cloudAreaTurnKey,
    nextEncounter.round,
    availableCloudTargetIds,
  );
  const elevatedCloudRows = validateElevatedCloudReview(
    listElevatedCloudReviews(nextEncounter, cloudAreaConsumption.due),
    options?.cloudReview,
  );
  let cloudAreaSchedule = cloudAreaConsumption.state;
  if (cloudAreaConsumption.due.length > 0) {
    const cloudAreaDueTurnKeys = new Set(
      cloudAreaConsumption.due.map((schedule) => schedule.dueTurnKey),
    );
    for (const dueTurnKey of cloudAreaDueTurnKeys) {
      nextEncounter = applyEncounterEvent(nextEncounter, {
        type: "consume-cloud-area-schedules",
        dueTurnKey,
      }).state;
    }
  }

  const homingAttackTurnKey = `${nextEncounter.round}:${activeParticipantId}`;
  const homingAttackConsumption = consumeHomingAttackSchedules(
    queuedHomingAttackSchedule,
    homingAttackTurnKey,
  );
  let homingAttackSchedule = homingAttackConsumption.state;
  if (homingAttackConsumption.due.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "consume-homing-attack-schedules",
      dueTurnKey: homingAttackTurnKey,
    }).state;
  }
  const queuedHomingMultiTargetSchedule = createHomingMultiTargetScheduleState({
    damage: queuedHomingMultiTargetDamageSchedule,
    affliction: queuedHomingMultiTargetAfflictionSchedule,
    weaken: queuedHomingMultiTargetWeakenSchedule,
  });
  const homingMultiTargetScheduleConsumption =
    consumeHomingMultiTargetSchedules(
      queuedHomingMultiTargetSchedule,
      homingAttackTurnKey,
    );
  let homingMultiTargetSchedule = homingMultiTargetScheduleConsumption.state;
  const remainingHomingMultiTargetSchedules =
    splitHomingMultiTargetScheduleState(
      homingMultiTargetScheduleConsumption.state,
    );
  const dueHomingMultiTargetSchedules = splitHomingMultiTargetScheduleState({
    version: 1,
    pending: homingMultiTargetScheduleConsumption.due,
  });
  if (homingMultiTargetScheduleConsumption.due.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "consume-homing-multi-target-schedules",
      dueTurnKey: homingAttackTurnKey,
    }).state;
  }
  let homingMultiTargetDamageSchedule =
    remainingHomingMultiTargetSchedules.damage;
  let homingMultiTargetAfflictionSchedule =
    remainingHomingMultiTargetSchedules.affliction;
  let homingMultiTargetWeakenSchedule =
    remainingHomingMultiTargetSchedules.weaken;

  const endingParticipantId = encounter.activeParticipantId;
  const secondaryEffectConsumption =
    endingParticipantId === null
      ? { due: [], state: queuedSecondaryEffectSchedule }
      : consumeSecondaryEffectSchedules(
          queuedSecondaryEffectSchedule,
          `${encounter.round}:${endingParticipantId}`,
        );
  let secondaryEffectSchedule = secondaryEffectConsumption.state;
  if (secondaryEffectConsumption.due.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "consume-secondary-effect-schedules",
      dueTurnKey: `${encounter.round}:${endingParticipantId}`,
    }).state;
  }
  const progressiveAfflictionTurnKey = `${nextEncounter.round}:${activeParticipantId}`;
  const progressiveAfflictionConsumption =
    consumeProgressiveAfflictionSchedules(
      queuedProgressiveAfflictionSchedule,
      progressiveAfflictionTurnKey,
    );
  let progressiveAfflictionSchedule = progressiveAfflictionConsumption.state;
  if (progressiveAfflictionConsumption.due.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "consume-progressive-affliction-schedules",
      dueTurnKey: progressiveAfflictionTurnKey,
    }).state;
  }
  const progressiveWeakenTurnKey =
    endingParticipantId === null
      ? null
      : `${encounter.round}:${endingParticipantId}`;
  const progressiveWeakenConsumption =
    progressiveWeakenTurnKey === null
      ? { due: [], state: queuedProgressiveWeakenSchedule }
      : consumeProgressivePowerWeakenSchedules(
          queuedProgressiveWeakenSchedule,
          progressiveWeakenTurnKey,
        );
  let progressiveWeakenSchedule = progressiveWeakenConsumption.state;
  if (progressiveWeakenConsumption.due.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "consume-progressive-weaken-schedules",
      dueTurnKey: progressiveWeakenTurnKey as string,
    }).state;
  }
  const progressiveSimultaneousWeakenTurnKey = progressiveWeakenTurnKey;
  const progressiveSimultaneousWeakenConsumption =
    progressiveSimultaneousWeakenTurnKey === null
      ? { due: [], state: queuedProgressiveSimultaneousWeakenSchedule }
      : consumeProgressiveSimultaneousWeakenSchedules(
          queuedProgressiveSimultaneousWeakenSchedule,
          progressiveSimultaneousWeakenTurnKey,
        );
  let progressiveSimultaneousWeakenSchedule =
    progressiveSimultaneousWeakenConsumption.state;
  if (progressiveSimultaneousWeakenConsumption.due.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "consume-progressive-simultaneous-weaken-schedules",
      dueTurnKey: progressiveSimultaneousWeakenTurnKey as string,
    }).state;
  }
  let nextSession =
    endingParticipantId === null
      ? session
      : advanceSessionTurnDurations(
          finishProtectionTurn(session, endingParticipantId, encounter.round),
          endingParticipantId,
        );
  nextSession = expireFortuneIncomingTurn(
    expireIncomingFavoredEnvironment(
      expireIncomingAttackTradeoffStance(nextSession, activeParticipantId), activeParticipantId, nextEncounter.round,
    ), activeParticipantId,
  );
  nextSession = expireExtendedTeleportOnIncomingTurn(nextSession, activeParticipantId);
  const fatigue = settleIncomingExtraEffortFatigue(
    nextSession, activeParticipantId, options?.recoverPendingExtraEffortFatigue,
  );
  nextSession = reconcileSessionMovement(fatigue.session, {
    ...(endingParticipantId === null ? {} : { completedOwnTurn: { participantId: endingParticipantId, round: encounter.round } }),
    startingParticipantId: activeParticipantId,
    currentRound: nextEncounter.round,
    suppressions: nextEncounter.nullifySuppressions,
  });
  const { fatigueApplied, extraEffortFatigueRecovered } = fatigue;

  const roundAdvanced = nextEncounter.round > encounter.round;
  const roundDurations = advanceEncounterRoundDurations(
    encounter, nextEncounter, nextSession,
  );
  nextSession = roundDurations.session;
  const { regeneration } = roundDurations;

  const cloudAreaResolutions: CloudAreaResolutionRecord[] = [];
  for (const schedule of cloudAreaConsumption.due) {
    const actorParticipant = nextEncounter.participants[schedule.actorId];
    const targetParticipant =
      nextEncounter.participants[schedule.target.targetId];
    const actorSessionParticipant = nextSession.participants[schedule.actorId];
    const targetSessionParticipant =
      nextSession.participants[schedule.target.targetId];
    const targetEffect = schedule.target.targetEffect;

    if (
      actorParticipant === undefined ||
      targetParticipant === undefined ||
      actorSessionParticipant === undefined ||
      targetSessionParticipant === undefined ||
      actorParticipant.characterId === undefined ||
      targetParticipant.characterId === undefined ||
      getSessionParticipantKind(nextSession, schedule.actorId) !==
        "character" ||
      getSessionParticipantKind(nextSession, schedule.target.targetId) !==
        "character" ||
      targetEffect?.targetCharacter === undefined
    ) {
      cloudAreaResolutions.push(
        createExpiredCloudAreaResolutionRecord(schedule, cloudAreaTurnKey),
      );
      continue;
    }

    const targetPosition = targetParticipant.position;
    if (!isValidEncounterPosition(targetPosition)) {
      cloudAreaResolutions.push(
        createExpiredCloudAreaResolutionRecord(schedule, cloudAreaTurnKey),
      );
      continue;
    }

    const confirmation = elevatedCloudRows.get(schedule.id);
    const selected = schedule.elevation
      ? confirmation !== undefined && !confirmation.solidBarrier && isWithinElevatedArea(
          "cloud", schedule.origin, schedule.elevation.originZ, targetPosition,
          confirmation.targetZ, schedule.radiusFeet, schedule.elevation.groundSurface,
        )
      : isWithinCloudArea(schedule.origin, targetPosition, schedule.radiusFeet) &&
      !isLineOfEffectBlocked(
        schedule.origin,
        targetPosition,
        nextEncounter.lineOfEffectBlockers,
      );
    const request = createCloudAreaLingerRequest(
      schedule,
      nextSession,
      selected ? [schedule.target.targetId] : [],
    );
    if (request === null) {
      cloudAreaResolutions.push(
        createExpiredCloudAreaResolutionRecord(schedule, cloudAreaTurnKey),
      );
      continue;
    }

    const result = executePowerNullifyAreaLinger(
      nextEncounter,
      request,
      schedule.powerCheck,
      options?.rollCloudArea === undefined
        ? undefined
        : () => options.rollCloudArea?.(schedule) ?? 1,
      nextSession,
    );
    nextEncounter = result.encounter;
    const targetResult = result.targets[0];
    if (targetResult === undefined) {
      throw new Error("Cloud linger resolution must return its target result");
    }
    const record = createCloudAreaResolutionRecord(schedule, cloudAreaTurnKey, targetResult);
    cloudAreaResolutions.push(
      schedule.elevation && confirmation
        ? { ...record, elevation: { ...schedule.elevation, targetZ: confirmation.targetZ, solidBarrier: confirmation.solidBarrier } }
        : record,
    );
  }
  if (cloudAreaResolutions.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "record-cloud-area-resolutions",
      resolutions: cloudAreaResolutions,
    }).state;
  }

  const homingPowerAttacks: PowerAttackUseResult[] = [];
  const rollHomingPowerAttack = options?.rollHomingPowerAttack;
  const enqueueHomingRetry = (
    request: PowerHomingAttackRequest,
    id?: string,
    occurrenceId?: string,
  ): void => {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-homing-attack-schedules",
      schedules: [createHomingAttackSchedule(request, id, occurrenceId)],
    }).state;
    homingAttackSchedule = nextEncounter.homingAttackSchedule ?? {
      pending: [],
    };
  };
  const executeHomingRetry = (
    request: PowerHomingAttackRequest,
    id?: string,
    occurrenceId?: string,
  ): PowerAttackUseResult => {
    const result = executeHomingPowerAttack(
      nextEncounter,
      request,
      rollHomingPowerAttack === undefined
        ? undefined
        : () => rollHomingPowerAttack(request),
      nextSession,
    );
    nextEncounter = result.execution.encounter;
    if (result.homing !== undefined) {
      enqueueHomingRetry(result.homing, id, occurrenceId);
    }
    return result;
  };
  for (const scheduled of homingAttackConsumption.due) {
    homingPowerAttacks.push(
      executeHomingRetry(
        scheduled.request,
        scheduled.id,
        scheduled.occurrenceId,
      ),
    );
  }
  for (const request of options?.homingPowerAttacks?.[activeParticipantId] ??
    []) {
    homingPowerAttacks.push(executeHomingRetry(request));
  }

  const homingDamageResistances: PowerAttackWithDamageResistanceResult[] = [];
  const rollHomingDamageResistance = options?.rollHomingDamageResistance;
  for (const request of options?.homingDamageResistances?.[
    activeParticipantId
  ] ?? []) {
    const result = executeHomingPowerAttackWithDamageResistance(
      nextEncounter,
      nextSession,
      request,
      rollHomingDamageResistance === undefined
        ? undefined
        : () => rollHomingDamageResistance(request),
    );
    nextEncounter = result.encounter;
    nextSession = result.session;
    homingDamageResistances.push(result);
  }

  const homingMultiTargetDamageResistances: PowerHomingMultiTargetDamageResistanceResult[] =
    [];
  const rollHomingMultiTargetDamageResistance =
    options?.rollHomingMultiTargetDamageResistance;
  const enqueueHomingMultiTargetDamageRetries = (
    request: PowerHomingMultiTargetDamageResistanceRequest,
    identitiesByTarget: ReadonlyMap<string, HomingScheduleIdentity>,
  ): void => {
    const schedules = request.uses.map((entry) => {
      const targetId = entry.use.use.targetId;
      const identity = identitiesByTarget.get(targetId);
      return createHomingMultiTargetDamageSchedule(
        request,
        targetId,
        identity?.id,
        identity?.occurrenceId,
        identity?.groupId,
      );
    });
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-homing-multi-target-schedules",
      schedules: schedules.map((schedule) => ({ kind: "damage", schedule })),
    }).state;
    homingMultiTargetDamageSchedule =
      nextEncounter.homingMultiTargetDamageSchedule ?? { pending: [] };
  };
  const executeHomingMultiTargetDamageRetry = (
    request: PowerHomingMultiTargetDamageResistanceRequest,
    targetId: string,
    id?: string,
  ): PowerHomingMultiTargetDamageResistanceResult => {
    const result = executeHomingMultiTargetPowerAttackWithDamageResistance(
      nextEncounter,
      nextSession,
      request,
      targetId,
      rollHomingMultiTargetDamageResistance === undefined
        ? undefined
        : () => rollHomingMultiTargetDamageResistance(request, targetId),
    );
    nextEncounter = result.encounter;
    nextSession = result.session;
    return result;
  };
  const damageRetryEntries: HomingMultiTargetRetryEntry<PowerHomingMultiTargetDamageResistanceRequest>[] =
    [
      ...dueHomingMultiTargetSchedules.damage.pending.map(
        ({ request, targetId, id, occurrenceId, groupId }) => ({
          request,
          targetId,
          id,
          occurrenceId,
          groupId,
        }),
      ),
      ...(
        options?.homingMultiTargetDamageResistances?.[activeParticipantId] ?? []
      ).map(({ request, targetId, groupId }) => ({
        request,
        targetId,
        groupId,
      })),
    ];
  processHomingMultiTargetRetryGroups(
    damageRetryEntries,
    (entry) => {
      const use = (
        entry as PowerHomingMultiTargetDamageResistanceRequest["uses"][number]
      ).use.use;
      return {
        actorId: use.actorId,
        powerId: use.power.id,
        effectId: use.rule.effectId,
        targetId: use.targetId,
      };
    },
    (entry) =>
      executeHomingMultiTargetDamageRetry(entry.request, entry.targetId),
    (result) => result.homing,
    enqueueHomingMultiTargetDamageRetries,
    (result) => homingMultiTargetDamageResistances.push(result),
  );

  const homingMultiTargetAfflictions: PowerHomingMultiTargetAfflictionResult[] =
    [];
  const homingMultiTargetAfflictionOutcomes: PowerHomingMultiTargetAfflictionOutcomeResult[] =
    [];
  const rollHomingMultiTargetAffliction =
    options?.rollHomingMultiTargetAffliction;
  const enqueueHomingMultiTargetAfflictionRetries = (
    request: PowerHomingMultiTargetAfflictionRequest,
    identitiesByTarget: ReadonlyMap<string, HomingScheduleIdentity>,
  ): void => {
    const schedules = request.uses.map((entry) => {
      const targetId = entry.use.use.targetId;
      const identity = identitiesByTarget.get(targetId);
      return createHomingMultiTargetAfflictionSchedule(
        request,
        targetId,
        identity?.id,
        identity?.occurrenceId,
        identity?.groupId,
      );
    });
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-homing-multi-target-schedules",
      schedules: schedules.map((schedule) => ({
        kind: "affliction",
        schedule,
      })),
    }).state;
    homingMultiTargetAfflictionSchedule =
      nextEncounter.homingMultiTargetAfflictionSchedule ?? { pending: [] };
  };
  const executeHomingMultiTargetAfflictionRetry = (
    request: PowerHomingMultiTargetAfflictionRequest,
    targetId: string,
    id?: string,
  ): PowerHomingMultiTargetAfflictionOutcomeResult => {
    const result = executeHomingMultiTargetPowerAttackWithAfflictionOutcome(
      nextEncounter,
      nextSession,
      request,
      targetId,
      rollHomingMultiTargetAffliction === undefined
        ? undefined
        : () => rollHomingMultiTargetAffliction(request, targetId),
    );
    nextEncounter =
      result.kind === "resolved" ? result.use.encounter : result.encounter;
    nextSession =
      result.kind === "resolved" ? result.use.session : result.session;
    return result;
  };
  const afflictionRetryEntries: HomingMultiTargetRetryEntry<PowerHomingMultiTargetAfflictionRequest>[] =
    [
      ...dueHomingMultiTargetSchedules.affliction.pending.map(
        ({ request, targetId, id, occurrenceId, groupId }) => ({
          request,
          targetId,
          id,
          occurrenceId,
          groupId,
        }),
      ),
      ...(
        options?.homingMultiTargetAfflictions?.[activeParticipantId] ?? []
      ).map(({ request, targetId, groupId }) => ({
        request,
        targetId,
        groupId,
      })),
    ];
  processHomingMultiTargetRetryGroups(
    afflictionRetryEntries,
    (entry) => {
      const use = (
        entry as PowerHomingMultiTargetAfflictionRequest["uses"][number]
      ).use.use;
      return {
        actorId: use.actorId,
        powerId: use.power.id,
        effectId: use.rule.effectId,
        targetId: use.targetId,
      };
    },
    (entry) =>
      executeHomingMultiTargetAfflictionRetry(entry.request, entry.targetId),
    (result) =>
      result.kind === "resolved" ? result.use.homing : result.homing,
    enqueueHomingMultiTargetAfflictionRetries,
    (result) => {
      homingMultiTargetAfflictionOutcomes.push(result);
      if (result.kind === "resolved") {
        homingMultiTargetAfflictions.push(result.use);
      }
    },
  );

  const homingMultiTargetWeakens: PowerHomingMultiTargetWeakenResult[] = [];
  const homingMultiTargetWeakenOutcomes: PowerHomingMultiTargetWeakenOutcomeResult[] =
    [];
  const rollHomingMultiTargetWeaken = options?.rollHomingMultiTargetWeaken;
  const enqueueHomingMultiTargetWeakenRetries = (
    request: PowerHomingMultiTargetWeakenRequest,
    identitiesByTarget: ReadonlyMap<string, HomingScheduleIdentity>,
  ): void => {
    const schedules = request.uses.map((entry) => {
      const targetId = entry.use.use.targetId;
      const identity = identitiesByTarget.get(targetId);
      return createHomingMultiTargetWeakenSchedule(
        request,
        targetId,
        identity?.id,
        identity?.occurrenceId,
        identity?.groupId,
      );
    });
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-homing-multi-target-schedules",
      schedules: schedules.map((schedule) => ({ kind: "weaken", schedule })),
    }).state;
    homingMultiTargetWeakenSchedule =
      nextEncounter.homingMultiTargetWeakenSchedule ?? { pending: [] };
  };
  const executeHomingMultiTargetWeakenRetry = (
    request: PowerHomingMultiTargetWeakenRequest,
    targetId: string,
    id?: string,
  ): PowerHomingMultiTargetWeakenOutcomeResult => {
    const result = executeHomingMultiTargetPowerAttackWithWeakenOutcome(
      nextEncounter,
      nextSession,
      request,
      targetId,
      rollHomingMultiTargetWeaken === undefined
        ? undefined
        : () => rollHomingMultiTargetWeaken(request, targetId),
    );
    nextEncounter =
      result.kind === "resolved"
        ? result.use.encounter
        : result.attack.execution.encounter;
    nextSession =
      result.kind === "resolved" ? result.use.session : result.session;
    return result;
  };
  const weakenRetryEntries: HomingMultiTargetRetryEntry<PowerHomingMultiTargetWeakenRequest>[] =
    [
      ...dueHomingMultiTargetSchedules.weaken.pending.map(
        ({ request, targetId, id, occurrenceId, groupId }) => ({
          request,
          targetId,
          id,
          occurrenceId,
          groupId,
        }),
      ),
      ...(options?.homingMultiTargetWeakens?.[activeParticipantId] ?? []).map(
        ({ request, targetId, groupId }) => ({
          request,
          targetId,
          groupId,
        }),
      ),
    ];
  processHomingMultiTargetRetryGroups(
    weakenRetryEntries,
    (entry) => {
      const use = (entry as PowerHomingMultiTargetWeakenRequest["uses"][number])
        .use.use;
      return {
        actorId: use.actorId,
        powerId: use.power.id,
        effectId: use.rule.effectId,
        targetId: use.targetId,
      };
    },
    (entry) =>
      executeHomingMultiTargetWeakenRetry(entry.request, entry.targetId),
    (result) =>
      result.kind === "resolved" ? result.use.homing : result.homing,
    enqueueHomingMultiTargetWeakenRetries,
    (result) => {
      homingMultiTargetWeakenOutcomes.push(result);
      if (result.kind === "resolved") {
        homingMultiTargetWeakens.push(result.use);
      }
    },
  );

  homingMultiTargetSchedule = createHomingMultiTargetScheduleState({
    damage: homingMultiTargetDamageSchedule,
    affliction: homingMultiTargetAfflictionSchedule,
    weaken: homingMultiTargetWeakenSchedule,
  });

  const homingWeakens: PowerAttackWithWeakenResult[] = [];
  const rollHomingWeaken = options?.rollHomingWeaken;
  for (const request of options?.homingWeakens?.[activeParticipantId] ?? []) {
    const result = executeHomingPowerAttackWithWeaken(
      nextEncounter,
      nextSession,
      request,
      rollHomingWeaken === undefined
        ? undefined
        : () => rollHomingWeaken(request),
    );
    nextEncounter = result.attack.execution.encounter;
    nextSession = result.session;
    homingWeakens.push(result);
  }

  const afflictionRecoverySaves: AfflictionRecoverySaveResult[] = [];
  let afflictionRecoverySchedule = queuedAfflictionRecoverySchedule;
  if (endingParticipantId !== null) {
    const rollAfflictionRecovery = options?.rollAfflictionRecovery;
    const completedScheduleIds: string[] = [];
    const persistedRecoveries = getAfflictionRecoverySchedulesForTarget(
      afflictionRecoverySchedule,
      endingParticipantId,
    );
    for (const schedule of persistedRecoveries) {
      if (!hasRecoverableAfflictionCondition(nextSession, schedule)) {
        completedScheduleIds.push(schedule.id);
        continue;
      }
      const result = executeAfflictionRecoverySave(
        nextSession,
        schedule.request,
        rollAfflictionRecovery === undefined
          ? undefined
          : () => rollAfflictionRecovery(schedule.request),
      );
      nextSession = result.session;
      afflictionRecoverySaves.push(result);
      if (result.status === "ended") {
        completedScheduleIds.push(schedule.id);
      }
    }
    if (completedScheduleIds.length > 0) {
      nextEncounter = applyEncounterEvent(nextEncounter, {
        type: "remove-affliction-recovery-schedules",
        scheduleIds: completedScheduleIds,
      }).state;
      afflictionRecoverySchedule = nextEncounter.afflictionRecoverySchedule ?? {
        pending: [],
      };
    }

    for (const request of options?.afflictionRecoverySaves?.[
      endingParticipantId
    ] ?? []) {
      const result = executeAfflictionRecoverySave(
        nextSession,
        request,
        rollAfflictionRecovery === undefined
          ? undefined
          : () => rollAfflictionRecovery(request),
      );
      nextSession = result.session;
      afflictionRecoverySaves.push(result);
    }
  }

  const secondaryDamageResistances: SecondaryPowerAttackWithDamageResistanceResult[] =
    [];
  if (endingParticipantId !== null) {
    const rollSecondaryDamageResistance =
      options?.rollSecondaryDamageResistance;
    for (const request of options?.secondaryDamageResistances?.[
      endingParticipantId
    ] ?? []) {
      const result = executeSecondaryPowerAttackWithDamageResistance(
        nextEncounter,
        nextSession,
        request,
        rollSecondaryDamageResistance === undefined
          ? undefined
          : () => rollSecondaryDamageResistance(request),
      );
      nextSession = result.session;
      secondaryDamageResistances.push(result);
    }
  }

  const secondaryAfflictionResistances: SecondaryPowerAttackWithAfflictionResult[] =
    [];
  if (endingParticipantId !== null) {
    const rollSecondaryAffliction = options?.rollSecondaryAffliction;
    for (const request of options?.secondaryAfflictionResistances?.[
      endingParticipantId
    ] ?? []) {
      const result = executeSecondaryPowerAttackWithAffliction(
        nextSession,
        request,
        rollSecondaryAffliction === undefined
          ? undefined
          : () => rollSecondaryAffliction(request),
      );
      nextSession = result.session;
      secondaryAfflictionResistances.push(result);
    }
  }

  const secondaryWeakenResistances: SecondaryPowerAttackWithWeakenResult[] = [];
  if (endingParticipantId !== null) {
    const rollSecondaryWeaken = options?.rollSecondaryWeaken;
    for (const request of options?.secondaryWeakenResistances?.[
      endingParticipantId
    ] ?? []) {
      const result = executeSecondaryPowerAttackWithWeaken(
        nextSession,
        request,
        rollSecondaryWeaken === undefined
          ? undefined
          : () => rollSecondaryWeaken(request),
      );
      nextSession = result.session;
      secondaryWeakenResistances.push(result);
    }
  }

  for (const scheduled of secondaryEffectConsumption.due) {
    switch (scheduled.kind) {
      case "damage": {
        const rollSecondaryDamageResistance =
          options?.rollSecondaryDamageResistance;
        const result = executeSecondaryPowerAttackWithDamageResistance(
          nextEncounter,
          nextSession,
          scheduled.request,
          rollSecondaryDamageResistance === undefined
            ? undefined
            : () => rollSecondaryDamageResistance(scheduled.request),
        );
        nextSession = result.session;
        secondaryDamageResistances.push(result);
        break;
      }
      case "affliction": {
        const rollSecondaryAffliction = options?.rollSecondaryAffliction;
        const result = executeSecondaryPowerAttackWithAffliction(
          nextSession,
          scheduled.request,
          rollSecondaryAffliction === undefined
            ? undefined
            : () => rollSecondaryAffliction(scheduled.request),
        );
        nextSession = result.session;
        secondaryAfflictionResistances.push(result);
        break;
      }
      case "weaken": {
        const rollSecondaryWeaken = options?.rollSecondaryWeaken;
        const result = executeSecondaryPowerAttackWithWeaken(
          nextSession,
          scheduled.request,
          rollSecondaryWeaken === undefined
            ? undefined
            : () => rollSecondaryWeaken(scheduled.request),
        );
        nextSession = result.session;
        secondaryWeakenResistances.push(result);
        break;
      }
    }
  }

  const progressiveAfflictionSaves: ProgressiveAfflictionSaveResult[] = [];
  const rollProgressiveAffliction = options?.rollProgressiveAffliction;
  const requeuedProgressiveAfflictionSchedules: ProgressiveAfflictionSchedule[] =
    [];
  for (const scheduled of progressiveAfflictionConsumption.due) {
    const result = executeProgressiveAfflictionSave(
      nextSession,
      scheduled.request,
      rollProgressiveAffliction === undefined
        ? undefined
        : () => rollProgressiveAffliction(scheduled.request),
    );
    nextSession = result.session;
    progressiveAfflictionSaves.push(result);
    if (
      result.status !== "ended" &&
      result.stage !== null &&
      result.stage.failureDegree < 3
    ) {
      requeuedProgressiveAfflictionSchedules.push(
        createProgressiveAfflictionSchedule(
          result.request,
          scheduled.dueTurnKey,
        ),
      );
    }
  }
  for (const request of options?.progressiveAfflictionSaves?.[
    activeParticipantId
  ] ?? []) {
    const result = executeProgressiveAfflictionSave(
      nextSession,
      request,
      rollProgressiveAffliction === undefined
        ? undefined
        : () => rollProgressiveAffliction(request),
    );
    nextSession = result.session;
    progressiveAfflictionSaves.push(result);
  }
  if (requeuedProgressiveAfflictionSchedules.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-progressive-affliction-schedules",
      schedules: requeuedProgressiveAfflictionSchedules,
    }).state;
    progressiveAfflictionSchedule =
      nextEncounter.progressiveAfflictionSchedule ?? { pending: [] };
  }

  const progressiveWeakenSaves: ProgressivePowerWeakenResult[] = [];
  const requeuedProgressiveWeakenSchedules: ProgressivePowerWeakenSchedule[] =
    [];
  if (endingParticipantId !== null) {
    const rollProgressiveWeaken = options?.rollProgressiveWeaken;
    for (const scheduled of progressiveWeakenConsumption.due) {
      const result = executeProgressivePowerWeaken(
        nextSession,
        scheduled.request,
        rollProgressiveWeaken === undefined
          ? undefined
          : () => rollProgressiveWeaken(scheduled.request),
      );
      nextSession = result.session;
      progressiveWeakenSaves.push(result);
      if (
        result.status !== "ended" &&
        result.weakenedTrait.progressive === true
      ) {
        requeuedProgressiveWeakenSchedules.push(
          createProgressivePowerWeakenScheduleForNextTurn(
            result.request,
            scheduled.dueTurnKey,
          ),
        );
      }
    }
    for (const request of options?.progressiveWeakenSaves?.[
      endingParticipantId
    ] ?? []) {
      const result = executeProgressivePowerWeaken(
        nextSession,
        request,
        rollProgressiveWeaken === undefined
          ? undefined
          : () => rollProgressiveWeaken(request),
      );
      nextSession = result.session;
      progressiveWeakenSaves.push(result);
    }
  }
  if (requeuedProgressiveWeakenSchedules.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-progressive-weaken-schedules",
      schedules: requeuedProgressiveWeakenSchedules,
    }).state;
    progressiveWeakenSchedule = nextEncounter.progressiveWeakenSchedule ?? {
      pending: [],
    };
  }

  const progressiveSimultaneousWeakenSaves: ProgressiveSimultaneousPowerWeakenResult[] =
    [];
  const requeuedProgressiveSimultaneousWeakenSchedules: ProgressiveSimultaneousWeakenSchedule[] =
    [];
  if (endingParticipantId !== null) {
    const rollProgressiveSimultaneousWeaken =
      options?.rollProgressiveSimultaneousWeaken;
    for (const scheduled of progressiveSimultaneousWeakenConsumption.due) {
      const result = executeProgressiveSimultaneousPowerWeaken(
        nextSession,
        scheduled.request,
        rollProgressiveSimultaneousWeaken === undefined
          ? undefined
          : () => rollProgressiveSimultaneousWeaken(scheduled.request),
      );
      nextSession = result.session;
      progressiveSimultaneousWeakenSaves.push(result);
      if (result.status !== "ended") {
        requeuedProgressiveSimultaneousWeakenSchedules.push(
          createProgressiveSimultaneousWeakenScheduleForNextTurn(
            result.request,
            scheduled.dueTurnKey,
          ),
        );
      }
    }
    for (const request of options?.progressiveSimultaneousWeakenSaves?.[
      endingParticipantId
    ] ?? []) {
      const result = executeProgressiveSimultaneousPowerWeaken(
        nextSession,
        request,
        rollProgressiveSimultaneousWeaken === undefined
          ? undefined
          : () => rollProgressiveSimultaneousWeaken(request),
      );
      nextSession = result.session;
      progressiveSimultaneousWeakenSaves.push(result);
    }
  }
  if (requeuedProgressiveSimultaneousWeakenSchedules.length > 0) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-progressive-simultaneous-weaken-schedules",
      schedules: requeuedProgressiveSimultaneousWeakenSchedules,
    }).state;
    progressiveSimultaneousWeakenSchedule =
      nextEncounter.progressiveSimultaneousWeakenSchedule ?? { pending: [] };
  }

  nextSession = releaseUnlinkedGrabAirRestrictions(nextEncounter, nextSession);

  const roundFortitude = settleRoundMoribundFortitude(
    encounter,
    nextEncounter,
    session,
    nextSession,
    options?.moribundFortitude,
    options?.rollMoribundFortitude,
  );
  const personalTiming = {
    currentRound: nextEncounter.round,
    completedOwnTurn: endingParticipantId === null ? undefined : { participantId: endingParticipantId, round: encounter.round },
    suppressions: nextEncounter.nullifySuppressions,
  };
  nextSession = reconcileSessionEnhancedTraits(reconcileSessionPersonalSize(roundFortitude.session, personalTiming), personalTiming);
  ({ encounter: nextEncounter, session: nextSession } = reconcileEncounterObjectEffects(
    nextEncounter, nextSession,
    endingParticipantId === null ? undefined : { participantId: endingParticipantId, round: encounter.round },
  ));

  return {
    encounter: nextEncounter,
    session: nextSession,
    activeParticipantId,
    fatigueApplied,
    extraEffortFatigueRecovered,
    roundAdvanced,
    regeneration,
    moribundFortitude: roundFortitude.checks,
    progressiveAfflictionSaves,
    progressiveWeakenSaves,
    progressiveSimultaneousWeakenSaves,
    afflictionRecoverySaves,
    afflictionRecoverySchedule,
    secondaryDamageResistances,
    secondaryAfflictionResistances,
    secondaryWeakenResistances,
    secondaryEffectSchedule,
    homingAttackSchedule,
    homingMultiTargetDamageSchedule,
    homingMultiTargetAfflictionSchedule,
    homingMultiTargetWeakenSchedule,
    homingMultiTargetSchedule,
    progressiveAfflictionSchedule,
    progressiveWeakenSchedule,
    progressiveSimultaneousWeakenSchedule,
    cloudAreaSchedule,
    cloudAreaResolutions,
    homingPowerAttacks,
    homingDamageResistances,
    homingMultiTargetDamageResistances,
    homingMultiTargetAfflictions,
    homingMultiTargetAfflictionOutcomes,
    homingMultiTargetWeakens,
    homingMultiTargetWeakenOutcomes,
    homingWeakens,
  };
}
