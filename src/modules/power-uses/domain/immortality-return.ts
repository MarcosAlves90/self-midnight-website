import type { SessionState } from "@/modules/session-state";
import { isTerminalCondition } from "@/modules/session-state/domain/condition-implications";
import { DAMAGE_RESISTANCE_SOURCE } from "@/modules/session-state/domain/damage-recovery";

import { getHandbookTimeRankSeconds } from "./quickness-task-duration";

export type ImmortalityDue =
  | { kind: "scene-time"; timeRank: number; dueSceneSeconds: number }
  | { kind: "round-start"; dueRound: number };

export interface ImmortalityOccurrence {
  participantId: string;
  deathConditionId: string;
  powerId: string;
  due: ImmortalityDue;
  limitationPending: boolean;
}

function natural(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`Invalid ${label}`);
  return value;
}

/** Handbook p. 164. This models elapsed fictional time, not time spent
 * waiting on a network request; rank 20+ is the next round boundary. */
export function getImmortalityDue(
  effectiveRank: number, deathSceneSeconds: number, deathRound: number,
): ImmortalityDue {
  if (natural(effectiveRank, "rank") === 0) throw new RangeError("Immortality must be purchased");
  natural(deathSceneSeconds, "death time");
  if (!natural(deathRound, "death round")) throw new RangeError("A death round must be at least 1");
  if (effectiveRank >= 20) return { kind: "round-start", dueRound: natural(deathRound + 1, "due round") };
  const timeRank = 19 - effectiveRank;
  const seconds = getHandbookTimeRankSeconds(timeRank);
  if (seconds === undefined) throw new RangeError("Immortality time rank is not in the fixed-duration table");
  return { kind: "scene-time", timeRank, dueSceneSeconds: natural(deathSceneSeconds + seconds, "due time") };
}

export function isImmortalityDue(
  occurrence: ImmortalityOccurrence,
  facts: { currentDeathConditionId: string | null; sceneSeconds: number; round: number; atRoundStart: boolean },
): boolean {
  if (occurrence.limitationPending || facts.currentDeathConditionId !== occurrence.deathConditionId) return false;
  const sceneSeconds = natural(facts.sceneSeconds, "scene clock");
  const round = natural(facts.round, "current round");
  return occurrence.due.kind === "scene-time"
    ? sceneSeconds >= occurrence.due.dueSceneSeconds
    : facts.atRoundStart && round >= occurrence.due.dueRound;
}

/** Perform the canonical return only for the exact surviving death occurrence.
 * This is a trusted application helper, not a public session event. */
export function applyDueImmortality(
  session: SessionState,
  occurrence: ImmortalityOccurrence,
  clock: { sceneSeconds: number; round: number; atRoundStart: boolean },
): { session: SessionState; restored: boolean } {
  const id = occurrence.participantId;
  const participant = Object.hasOwn(session.participants, id) ? session.participants[id] : undefined;
  if (participant?.kind !== "character") return { session, restored: false };
  const terminal = participant.conditions.filter(({ conditionId }) => isTerminalCondition(conditionId));
  if (terminal.length !== 1 || !isImmortalityDue(occurrence, { ...clock, currentDeathConditionId: terminal[0].id })) {
    return { session, restored: false };
  }
  return {
    restored: true,
    session: { ...session, participants: { ...session.participants, [id]: {
      ...participant,
      conditions: participant.conditions.filter((condition) =>
        condition.id !== terminal[0].id && condition.source !== DAMAGE_RESISTANCE_SOURCE),
      temporaryModifiers: participant.temporaryModifiers.filter((modifier) => modifier.source !== DAMAGE_RESISTANCE_SOURCE),
      damage: 0,
      heroPoints: 0,
    } } },
  };
}
