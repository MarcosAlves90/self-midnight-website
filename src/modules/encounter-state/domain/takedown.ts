import { isIncapacitatingCondition } from "@/modules/session-state/domain/condition-implications";
import type { SessionState } from "@/modules/session-state";
import type { EncounterPosition, EncounterState } from "./types";
import type { FrozenDirectAttack } from "./redirect-trick";
import { isValidEncounterPosition } from "./area-geometry";

export interface TakedownWindow extends FrozenDirectAttack {
  actorId: string;
  priorTargetId: string;
  priorPosition: EncounterPosition;
  ranks: 1 | 2;
  round: number;
  allowedVersion: number;
}

export interface TakedownContinuation {
  attack: FrozenDirectAttack;
  ranks: 1 | 2;
  /** An extra attack records its final result for the encounter console. */
  reportFollowUp?: true;
}

export function stageTakedownAfterDamage(
  encounter: EncounterState, before: SessionState, after: SessionState,
  source: TakedownContinuation, targetId: string, allowedVersion: number,
): EncounterState {
  const actorId = encounter.activeParticipantId;
  const position = encounter.participants[targetId]?.position;
  const wasIncapacitated = before.participants[targetId]?.conditions.some(
    ({ conditionId }) => isIncapacitatingCondition(conditionId)) ?? false;
  const nowIncapacitated = after.participants[targetId]?.conditions.some(
    ({ conditionId }) => isIncapacitatingCondition(conditionId)) ?? false;
  const isMinion = isEncounterMinion(encounter, targetId);
  const qualifies = !wasIncapacitated && nowIncapacitated && isMinion;
  const report = source.reportFollowUp && actorId ? {
    lastTakedown: { actorId, targetId, round: encounter.round, outcome: "hit" as const, incapacitated: qualifies,
      ...(!isMinion ? { nonMinionTarget: true as const } : {}) },
  } : undefined;
  if (!actorId || !qualifies || !Number.isSafeInteger(allowedVersion) ||
    !isValidEncounterPosition(position)) return report ? { ...encounter, ...report } : encounter;
  return {
    ...encounter, ...report,
    takedownWindow: { ...source.attack, actorId, priorTargetId: targetId, priorPosition: { ...position },
      round: encounter.round, allowedVersion, ranks: source.ranks },
  };
}

export interface RoundMovementLedger {
  round: number;
  milliFeetById: Readonly<Record<string, number>>;
}

export function isEncounterMinion(encounter: EncounterState, id: string): boolean {
  return Object.hasOwn(encounter.participants, id) &&
    encounter.participants[id].kind !== "object" &&
    (encounter.minionParticipantIds?.includes(id) ?? false);
}

/** Handbook p. 245: a minion can hit a non-minion, but never critically. */
export function canScoreEncounterCritical(encounter: EncounterState, attackerId: string, targetId: string): boolean {
  return !isEncounterMinion(encounter, attackerId) || isEncounterMinion(encounter, targetId);
}

/** Handbook p. 245: opting into Routine is restricted to non-minions attacking minions. */
export function canUseEncounterMinionRoutine(encounter: EncounterState, attackerId: string, targetId: string): boolean {
  return Object.hasOwn(encounter.participants, attackerId) &&
    encounter.participants[attackerId].kind !== "object" &&
    !isEncounterMinion(encounter, attackerId) && isEncounterMinion(encounter, targetId);
}

export function getTakedownWindow(encounter: EncounterState, actorId: string, version: number) {
  const window = encounter.takedownWindow;
  return window && encounter.started && encounter.round === window.round &&
    encounter.activeParticipantId === actorId && window.actorId === actorId &&
    window.allowedVersion === version
    ? window : undefined;
}

export function measureMovementMilliFeet(from: EncounterPosition, to: EncounterPosition): number {
  const rounded = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 1_000);
  return Number.isSafeInteger(rounded) ? rounded : Number.MAX_SAFE_INTEGER;
}

export function getRoundMovementMilliFeet(encounter: EncounterState, id: string): number {
  const ledger = encounter.roundMovement;
  return ledger?.round === encounter.round ? (ledger.milliFeetById[id] ?? 0) : 0;
}

/** All recorded relocations of the active token conservatively count toward
 * rank-two Takedown. Totals round up to a thousandth of a foot per segment. */
export function trackRoundMovement(previous: EncounterState, next: EncounterState): EncounterState {
  const actor = previous.activeParticipantId;
  if (!actor || !previous.started || previous.round !== next.round) return next;
  const before = previous.participants[actor]?.position;
  const after = next.participants[actor]?.position;
  if (!isValidEncounterPosition(before) || !isValidEncounterPosition(after)) return next;
  const oldMileage = getRoundMovementMilliFeet(previous, actor);
  if (getRoundMovementMilliFeet(next, actor) > oldMileage) return next;
  const movement = measureMovementMilliFeet(before, after);
  if (!movement) return next;
  const milliFeetById = next.roundMovement?.round === next.round ? next.roundMovement.milliFeetById : {};
  const total = Math.min(Number.MAX_SAFE_INTEGER, oldMileage + movement);
  return { ...next, roundMovement: { round: next.round, milliFeetById: { ...milliFeetById, [actor]: total } } };
}
