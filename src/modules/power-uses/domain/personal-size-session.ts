import { isSessionDevicePowerAvailable } from "../../asset-uses/domain/device-lifecycle";
import type { SessionState } from "../../session-state/domain/types";
import { clonePersonalSizeSnapshot, hasActivePersonalSizeSource, type PersonalSizeSnapshot } from "./maintained-personal-size";
import { protectionCanTakeFreeAction } from "./maintained-protection";
import { hasSuppressedActivePower, type NullifySuppression } from "./nullify-suppression-ledger";
import { resolvePersonalSizeProjection } from "./personal-size-profile";

export function setPersonalSizeSnapshot(
  session: SessionState, actorId: string, snapshot: PersonalSizeSnapshot | undefined,
): SessionState {
  const original = Object.hasOwn(session.participants, actorId) ? session.participants[actorId] : undefined;
  if (!original || original.kind !== "character") throw new Error("O tamanho exige uma ficha em combate.");
  if (!original.activePersonalSize && !snapshot) return session;
  const participant = { ...original };
  if (snapshot) participant.activePersonalSize = clonePersonalSizeSnapshot(snapshot);
  else delete participant.activePersonalSize;
  return { ...session, participants: { ...session.participants, [actorId]: participant } };
}

export function canSustainPersonalSize(
  session: SessionState, actorId: string, powerId: string, suppressions?: readonly NullifySuppression[],
): boolean {
  return isSessionDevicePowerAvailable(session, actorId, powerId) &&
    !hasSuppressedActivePower(suppressions, actorId, powerId) &&
    protectionCanTakeFreeAction(session, actorId);
}

export function getSessionPersonalSizeProjection(session?: SessionState, actorId?: string) {
  const row = session && actorId && Object.hasOwn(session.participants, actorId) ? session.participants[actorId] : undefined;
  if (!session || !actorId || row?.kind !== "character" || !row.activePersonalSize ||
      !canSustainPersonalSize(session, actorId, row.activePersonalSize.powerId)) return;
  try {
    return resolvePersonalSizeProjection({
      ...row.activePersonalSize, constructWithoutStamina: row.noStamina === true,
    });
  } catch {
    return; // Malformed legacy projection must not affect a check or alter stored traits.
  }
}

export function reconcileSessionPersonalSize(
  session: SessionState,
  options: Readonly<{
    currentRound: number;
    completedOwnTurn?: { participantId: string; round: number };
    completedTurnRounds?: Readonly<Record<string, number>>;
    suppressions?: readonly NullifySuppression[];
  }>,
): SessionState {
  let next = session;
  for (const [id, row] of Object.entries(session.participants)) {
    if (row.kind !== "character" || !row.activePersonalSize) continue;
    if (!hasActivePersonalSizeSource(row.activePersonalSize, {
      currentRound: options.currentRound,
      completedOwnRound: Math.max(options.completedTurnRounds?.[id] ?? 0,
        options.completedOwnTurn?.participantId === id ? options.completedOwnTurn.round : 0) || undefined,
      sourceReady: canSustainPersonalSize(session, id, row.activePersonalSize.powerId, options.suppressions),
    })) next = setPersonalSizeSnapshot(next, id, undefined);
  }
  return next;
}
