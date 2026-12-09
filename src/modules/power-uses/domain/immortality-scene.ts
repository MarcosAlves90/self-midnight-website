import type { SessionState } from "@/modules/session-state";
import { isTerminalCondition } from "@/modules/session-state/domain/condition-implications";

import {
  applyDueImmortality,
  getImmortalityDue,
  type ImmortalityOccurrence,
} from "./immortality-return";

export interface ImmortalitySceneClock {
  sceneSeconds: number;
  round: number;
}

interface VerifiedImmortalitySource {
  powerId: string;
  effectiveRank: number;
  available: boolean;
  limited: boolean;
}

function checkedNatural(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Invalid fictional clock");
  return value;
}

function getDeathId(session: SessionState, participantId: string): string | null {
  const participant = Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId] : undefined;
  if (participant?.kind !== "character") return null;
  const terminal = participant.conditions.filter(({ conditionId }) => isTerminalCondition(conditionId));
  return terminal.length === 1 ? terminal[0].id : null;
}

/** A retry reporting the same round adds no time. Explicit scene advancement
 * is a separate trusted operation and includes time outside initiative. */
export function advanceImmortalityClock(
  clock: ImmortalitySceneClock,
  advance: { kind: "round"; round: number } | { kind: "outside-initiative"; elapsedSeconds: number },
): ImmortalitySceneClock {
  const round = checkedNatural(clock.round);
  if (round === 0) throw new RangeError("Initiative rounds start at one");
  const seconds = checkedNatural(clock.sceneSeconds);
  if (advance.kind === "outside-initiative") {
    return { sceneSeconds: checkedNatural(seconds + checkedNatural(advance.elapsedSeconds)), round };
  }
  const next = checkedNatural(advance.round);
  if (next < round) throw new RangeError("The scene clock cannot go backwards");
  return next === round
    ? clock
    : { sceneSeconds: checkedNatural(seconds + (next - round) * 6), round: next };
}

/** Caller supplies a power source projected from a verified sheet and the
 * authoritative scene state. Reopening older scenes must not invent deaths. */
export function scheduleNewImmortality(
  previous: SessionState,
  current: SessionState,
  participantId: string,
  source: VerifiedImmortalitySource | null,
  clock: ImmortalitySceneClock,
): ImmortalityOccurrence | null {
  const death = getDeathId(current, participantId);
  if (death === null || death === getDeathId(previous, participantId)) return null;
  if (!source?.available || !source.powerId.trim() ||
      !Number.isSafeInteger(source.effectiveRank) || source.effectiveRank <= 0) return null;
  return {
    participantId,
    deathConditionId: death,
    powerId: source.powerId,
    due: getImmortalityDue(source.effectiveRank, clock.sceneSeconds, clock.round),
    limitationPending: source.limited,
  };
}

/** Durably retain only unresolved records for the exact current death. Apply
 * against the accumulating session, so duplicate records cannot return twice. */
export function reconcileImmortalityReturns(
  session: SessionState,
  occurrences: readonly ImmortalityOccurrence[],
  clock: ImmortalitySceneClock & { atRoundStart: boolean },
  isSourceAvailable: (participantId: string, powerId: string) => boolean,
): { session: SessionState; pending: ImmortalityOccurrence[]; returned: string[] } {
  const pending: ImmortalityOccurrence[] = [];
  const returned: string[] = [];
  for (const record of occurrences) {
    if (getDeathId(session, record.participantId) !== record.deathConditionId) continue;
    if (!isSourceAvailable(record.participantId, record.powerId)) {
      pending.push(record);
      continue;
    }
    const result = applyDueImmortality(session, record, clock);
    if (result.restored) {
      session = result.session;
      returned.push(record.participantId);
    } else {
      pending.push(record);
    }
  }
  return { session, pending, returned };
}
