import type { EncounterState } from "./types";

export interface RedirectTrick {
  tricksterId: string;
  opponentId: string;
  attemptRound: number;
  outcome: "ready" | "backfired";
}

export interface FrozenDirectAttack {
  damageRank: number;
  attackModifier: number;
  criticalThreatMinimum: 16 | 17 | 18 | 19 | 20;
  penetratingRank: number;
  incurable: boolean;
  powerId: string;
  range: { range: "close" | "ranged"; rank: number; rangeExtraRanks?: number; diminishedRangeRanks?: number };
  descriptors: readonly string[];
}

export interface RedirectAttackWindow extends FrozenDirectAttack {
  attackerId: string;
  tricksterId: string;
  round: number;
  allowedVersion: number;
}

export function getRedirectAttackWindow(encounter: EncounterState, tricksterId: string, expectedVersion: number) {
  const window = encounter.redirectAttackWindow;
  return window && encounter.started && encounter.round === window.round &&
    encounter.activeParticipantId === window.attackerId &&
    window.tricksterId === tricksterId && window.allowedVersion === expectedVersion
    ? window : undefined;
}

function current(encounter: EncounterState, trick: RedirectTrick): boolean {
  return trick.attemptRound <= encounter.round && encounter.round <= trick.attemptRound + 1 &&
    !(encounter.round > trick.attemptRound && encounter.activeParticipantId === trick.tricksterId) &&
    Object.hasOwn(encounter.participants, trick.tricksterId) &&
    Object.hasOwn(encounter.participants, trick.opponentId);
}

export function pruneRedirectTricks(encounter: EncounterState): EncounterState {
  const previous = encounter.redirectTricks;
  if (!previous) return encounter;
  const next = previous.filter((trick) => current(encounter, trick));
  if (next.length === previous.length) return encounter;
  const updated = { ...encounter };
  if (next.length > 0) updated.redirectTricks = next;
  else delete updated.redirectTricks;
  return updated;
}

export function recordRedirectTrick(
  encounter: EncounterState,
  tricksterId: string,
  opponentId: string,
  outcome: RedirectTrick["outcome"],
): EncounterState {
  return {
    ...encounter,
    redirectTricks: [
      ...(encounter.redirectTricks ?? []).filter((trick) => trick.tricksterId !== tricksterId && current(encounter, trick)),
      { tricksterId, opponentId, attemptRound: encounter.round, outcome },
    ],
  };
}

export function wasTrickedForRedirect(
  encounter: EncounterState,
  opponentId: string,
  tricksterId: string,
): boolean {
  return encounter.redirectTricks?.some((trick) =>
    trick.outcome === "ready" && trick.tricksterId === tricksterId &&
    trick.opponentId === opponentId && current(encounter, trick),
  ) ?? false;
}

export function hasRedirectTrickBackfire(
  encounter: EncounterState,
  opponentId: string,
  tricksterId: string,
): boolean {
  return encounter.redirectTricks?.some((trick) =>
    trick.outcome === "backfired" && trick.tricksterId === tricksterId &&
    trick.opponentId === opponentId && current(encounter, trick),
  ) ?? false;
}

export function consumeRedirectTrick(
  encounter: EncounterState,
  opponentId: string,
  tricksterId: string,
): EncounterState {
  if (!encounter.redirectTricks || !wasTrickedForRedirect(encounter, opponentId, tricksterId)) return encounter;
  const kept = encounter.redirectTricks.filter((trick) =>
    trick.tricksterId !== tricksterId || trick.opponentId !== opponentId || trick.outcome !== "ready",
  );
  const result = { ...encounter };
  if (kept.length > 0) result.redirectTricks = kept;
  else delete result.redirectTricks;
  return result;
}
