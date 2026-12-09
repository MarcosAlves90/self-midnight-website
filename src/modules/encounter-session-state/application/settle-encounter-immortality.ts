import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import { isTerminalCondition } from "@/modules/session-state/domain/condition-implications";
import {
  advanceImmortalityClock, reconcileImmortalityReturns, scheduleNewImmortality,
  type ImmortalitySceneClock,
} from "@/modules/power-uses/domain/immortality-scene";
import type { ImmortalityOccurrence } from "@/modules/power-uses/domain/immortality-return";
import { getEncounterImmortalitySources } from "./encounter-immortality-source";

export interface EncounterImmortalityLedger {
  clock: ImmortalitySceneClock;
  pending: readonly ImmortalityOccurrence[];
}

export type ImmortalityTimelineCommand =
  | { type: "advance-immortality-scene-clock"; expectedVersion: number; elapsedSeconds: number }
  | { type: "clear-immortality-limitation"; expectedVersion: number; participantId: string; deathConditionId: string };

export function parseImmortalityTimelineCommand(input: unknown): ImmortalityTimelineCommand {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    throw new Error("Comando de Imortalidade inválido.");
  const event = input as Record<string, unknown>;
  const { type, expectedVersion } = event;
  if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
    throw new Error("Versão do encontro inválida.");
  const additional = type === "advance-immortality-scene-clock" ? ["elapsedSeconds"] :
    type === "clear-immortality-limitation" ? ["participantId", "deathConditionId"] : [];
  const fields = ["type", "expectedVersion", ...additional];
  if (!additional.length || Object.keys(event).some((key) => !fields.includes(key)))
    throw new Error("Comando de Imortalidade inválido.");
  if (type === "advance-immortality-scene-clock") {
    const { elapsedSeconds } = event;
    if (typeof elapsedSeconds !== "number" || !Number.isSafeInteger(elapsedSeconds) || elapsedSeconds <= 0)
      throw new Error("Informe um número inteiro de segundos maior que zero.");
    return { type, expectedVersion, elapsedSeconds };
  }
  const { participantId, deathConditionId } = event;
  const validId = (value: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0 && value.length <= 1024 && !/\p{C}/u.test(value);
  if (!validId(participantId) || !validId(deathConditionId))
    throw new Error("O participante ou a ocorrência de morte é inválida.");
  return { type: "clear-immortality-limitation", expectedVersion, participantId, deathConditionId };
}

export function getImmortalityTimelineChange(event: ImmortalityTimelineCommand): ImmortalityTimelineChange {
  return event.type === "advance-immortality-scene-clock"
    ? { sceneElapsed: event.elapsedSeconds }
    : { limitationClearance: { participantId: event.participantId, deathConditionId: event.deathConditionId } };
}

export interface ImmortalityTimelineChange {
  sceneElapsed?: number;
  /** Supplied only by the existing GM authorization boundary inside its transaction. */
  limitationClearance?: { participantId: string; deathConditionId: string };
}

function findNewDeaths(previous: SessionState, next: SessionState) {
  if (previous === next) return [];
  return Object.entries(next.participants).filter(([id, participant]) =>
    participant.kind === "character" && participant.conditions.some((condition) =>
      isTerminalCondition(condition.conditionId) &&
      !previous.participants[id]?.conditions.some((item) => item.id === condition.id && isTerminalCondition(item.conditionId))));
}

/** Keep ordinary local writes synchronous at the compare-and-swap boundary. */
export function needsImmortalitySettlement(
  before: EncounterState, after: EncounterState,
  previousSession: SessionState, session: SessionState, change?: ImmortalityTimelineChange,
): boolean {
  if (change || (before.started && after.started && after.round > before.round)) return true;
  if (findNewDeaths(previousSession, session).length) return true;
  return before.immortality?.pending.some((record) => {
    const target = session.participants[record.participantId];
    const stillDead = target?.conditions.some(({ id, conditionId }) =>
      id === record.deathConditionId && isTerminalCondition(conditionId));
    return !stillDead || !after.participants[record.participantId];
  }) ?? false;
}

/** Shared transaction planning for the local and hosted repositories. Reads
 * linked sheets only for a new death or an existing, still-pending return. */
export async function settleEncounterImmortality({
  before, after, previousSession, session, loadSheet, change = {},
}: {
  before: EncounterState;
  after: EncounterState;
  previousSession: SessionState;
  session: SessionState;
  loadSheet: (participantId: string) => Promise<CharacterDocument | null>;
  change?: ImmortalityTimelineChange;
}): Promise<{ encounter: EncounterState; session: SessionState }> {
  const previous = before.immortality;
  let clock = previous?.clock ?? { sceneSeconds: 0, round: 1 };
  const roundSteps = after.started ? Math.max(0, after.round - before.round) : 0;
  if (before.started && roundSteps > 0) {
    clock = advanceImmortalityClock(clock, { kind: "round", round: clock.round + roundSteps });
  }
  if (change.sceneElapsed !== undefined) {
    clock = advanceImmortalityClock(clock, { kind: "outside-initiative", elapsedSeconds: change.sceneElapsed });
  }
  let pending = [...(previous?.pending ?? [])];
  if (change.limitationClearance) {
    const { participantId, deathConditionId } = change.limitationClearance;
    const record = pending.find((row) => row.participantId === participantId && row.deathConditionId === deathConditionId);
    if (!record?.limitationPending) throw new Error("This death has no pending Immortality limitation");
    pending = pending.map((row) => row === record ? { ...record, limitationPending: false } : row);
  }

  const newDeaths = findNewDeaths(previousSession, session);
  const ids = new Set([...pending.map((record) => record.participantId), ...newDeaths.map(([id]) => id)]);
  const sources = new Map<string, ReturnType<typeof getEncounterImmortalitySources>>();
  for (const id of ids) {
    if (!after.participants[id] ||
        !session.participants[id]?.conditions.some(({ conditionId }) => isTerminalCondition(conditionId))) continue;
    sources.set(id, getEncounterImmortalitySources(after, session, id, await loadSheet(id)));
  }
  for (const [id] of newDeaths) {
    const source = sources.get(id)?.[0];
    if (!source) continue;
    const record = scheduleNewImmortality(previousSession, session, id, source, clock);
    if (record) pending.push(record);
  }
  const restored = reconcileImmortalityReturns(session, pending, {
    ...clock, atRoundStart: before.started && roundSteps > 0,
  }, (id, powerId) => sources.get(id)?.some((source) => source.powerId === powerId) ?? false);
  if (!previous && roundSteps === 0 && change.sceneElapsed === undefined && !restored.pending.length) {
    return { encounter: after, session: restored.session };
  }
  return {
    encounter: { ...after, immortality: { clock, pending: restored.pending } },
    session: restored.session,
  };
}
