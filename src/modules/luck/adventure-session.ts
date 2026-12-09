import { decideLuckRoll, type LuckPool, type LuckRoll, type OpenLuckRoll } from "./luck";
import type { D20Roller } from "@/modules/check-resolution";

export interface AdventureLuckSession {
  id: string;
  gmId: string;
  seriesPowerLevel: number;
  round: number;
  revision: number;
  activeEncounterId: string;
  pools: Readonly<Record<string, LuckPool>>;
}

export interface AdventureLuckRoll extends LuckRoll {
  adventureId: string;
  encounterId: string;
}

function id(value: string) {
  if (!value || value.length > 250 || value.trim() !== value || value.includes("/") || value === "." || value === "..")
    throw new Error("Adventure identifier is invalid");
  return value;
}

export function startAdventureLuckSession(input: {
  id: string; gmId: string; encounterId: string; seriesPowerLevel: number;
}): AdventureLuckSession {
  if (!Number.isSafeInteger(input.seriesPowerLevel) || input.seriesPowerLevel < 1)
    throw new Error("Series power level is invalid");
  return {
    id: id(input.id), gmId: id(input.gmId), seriesPowerLevel: input.seriesPowerLevel,
    round: 1, revision: 1, activeEncounterId: id(input.encounterId), pools: {},
  };
}

export function adventureLuckRound(session: AdventureLuckSession): string {
  return JSON.stringify([session.id, session.round]);
}

function compareRevision(session: AdventureLuckSession, revision: number) {
  if (session.revision !== revision || !Number.isSafeInteger(session.revision + 1))
    throw new Error("The adventure changed; reload before recording a decision");
}

/** Event adapter must independently verify authority over both encounter IDs.
 * Merely selecting a different map does not reset the adventure or the round. */
export function transitionAdventureLuck(
  session: AdventureLuckSession,
  input: { gmId: string; revision: number; verifiedEncounterId: string; advanceRound?: true },
): AdventureLuckSession {
  if (input.gmId !== session.gmId) throw new Error("Only the adventure GM can change its clock");
  compareRevision(session, input.revision);
  const encounter = id(input.verifiedEncounterId);
  if (!input.advanceRound && encounter === session.activeEncounterId) return session;
  const round = session.round + (input.advanceRound ? 1 : 0);
  if (!Number.isSafeInteger(round)) throw new RangeError("Adventure round is invalid");
  return { ...session, activeEncounterId: encounter, round, revision: session.revision + 1 };
}

/** Called with the verified owner and authoritative resolved check inputs.
 * Store an open receipt before any irreversible effects are applied. */
export function openAdventureLuckRoll(
  session: AdventureLuckSession,
  input: OpenLuckRoll & { revision: number; encounterId: string; ownerId: string; characterId: string; initialD20: number },
): AdventureLuckRoll {
  compareRevision(session, input.revision);
  if (session.activeEncounterId !== input.encounterId) throw new Error("This map is not active");
  if (!input.label.trim() || input.label.length > 120 ||
      !Number.isSafeInteger(input.modifier) || !Number.isSafeInteger(input.difficulty) ||
      !Number.isSafeInteger(input.initialD20) || input.initialD20 < 1 || input.initialD20 > 20) {
    throw new Error("This roll is invalid");
  }
  return {
    id: id(input.id), participantId: id(input.participantId), ownerId: id(input.ownerId),
    characterId: id(input.characterId), label: input.label, modifier: input.modifier,
    difficulty: input.difficulty, initialD20: input.initialD20, gmId: session.gmId,
    adventureId: session.id, encounterId: session.activeEncounterId, roundKey: adventureLuckRound(session),
  };
}

export function decideAdventureLuck(
  session: AdventureLuckSession,
  roll: AdventureLuckRoll,
  input: {
    revision: number; encounterId: string; userId: string;
    activeParticipantId: string | null; decision: "keep" | "luck"; currentRank: number;
  },
  roller: D20Roller,
) {
  if (roll.gmId !== session.gmId || roll.adventureId !== session.id || roll.encounterId !== input.encounterId || (roll.decision === undefined &&
      session.activeEncounterId !== input.encounterId))
    throw new Error("This roll does not belong to the active adventure map");
  if (!Number.isSafeInteger(input.currentRank) || input.currentRank < 0 ||
      input.currentRank > Math.floor(session.seriesPowerLevel / 2)) throw new Error("Luck rank is invalid");
  const key = JSON.stringify([id(roll.ownerId), id(roll.characterId)]);
  const pool = Object.hasOwn(session.pools, key)
    ? session.pools[key]
    : { startingRank: input.currentRank, spentRounds: [] };
  if (roll.decision === undefined) compareRevision(session, input.revision);
  const result = decideLuckRoll(roll, pool, {
    userId: input.userId,
    roundKey: adventureLuckRound(session),
    activeParticipantId: input.activeParticipantId,
    decision: input.decision,
    rank: input.currentRank,
  }, roller);
  if (result.roll === roll) return { roll, session };
  const finished: AdventureLuckRoll = { ...roll, ...result.roll };
  return { roll: finished, session: {
    ...session, revision: session.revision + 1, pools: { ...session.pools, [key]: result.pool },
  } };
}
