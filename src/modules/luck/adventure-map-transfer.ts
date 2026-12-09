import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";

import { transitionAdventureLuck, type AdventureLuckSession } from "./adventure-session";

export type AdventureHeroPointBank = Readonly<Record<string, number>>;

export interface AdventureMapSnapshot {
  gmId: string;
  status: "active" | "ended";
  version: number;
  encounter: EncounterState;
  session: SessionState;
}

function linkedRoster(map: AdventureMapSnapshot) {
  const seen = new Set<string>();
  return Object.values(map.encounter.participants).flatMap((token) => {
    if (token.kind === "object" || !token.characterId ||
        !Object.hasOwn(map.session.participants, token.id)) return [];
    const actor = map.session.participants[token.id];
    if (actor.kind !== "character") return [];
    const owner = getEncounterParticipantUserId(token);
    if (!owner || !token.characterId.trim()) throw new Error("The map contains an invalid linked character");
    const key = JSON.stringify([owner, token.characterId]);
    if (seen.has(key)) throw new Error("A linked sheet cannot appear twice in an adventure map");
    seen.add(key);
    return [{ id: token.id, key, actor }];
  });
}

export function initializeAdventureHeroPoints(map: AdventureMapSnapshot) {
  const bank: Record<string, number> = {};
  const participants = { ...map.session.participants };
  for (const row of linkedRoster(map)) {
    bank[row.key] = 1;
    participants[row.id] = { ...row.actor, heroPoints: 1 };
  }
  return { bank, session: { ...map.session, participants } };
}

function validBalance(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("The Hero Point balance is invalid");
  return value;
}

function startingBalance(bank: AdventureHeroPointBank, key: string): number {
  return Object.hasOwn(bank, key) ? validBalance(bank[key]) : 1;
}

/** Restore only newly enrolled linked characters; existing actors have the live balances. */
export function restoreAdventureEnrollment(
  map: AdventureMapSnapshot,
  previousParticipants: EncounterState["participants"],
  bank: AdventureHeroPointBank,
): SessionState {
  const participants = { ...map.session.participants };
  for (const row of linkedRoster(map)) {
    if (!Object.hasOwn(previousParticipants, row.id))
      participants[row.id] = { ...row.actor, heroPoints: startingBalance(bank, row.key) };
  }
  return { ...map.session, participants };
}

/** Transfer in one storage transaction, after checking both exact encounter
 * versions and treating the departing map as the only live balance source.
 * The caller must reject writes to previously linked, non-active adventure maps
 * and persist any unsettled check before allowing the map to switch. */
export function transferAdventureMap({
  adventure, previous, target, revision, gmId, bank, hasOpenRoll,
  expectedPreviousVersion, expectedTargetVersion,
}: {
  adventure: AdventureLuckSession;
  previous: AdventureMapSnapshot;
  target: AdventureMapSnapshot;
  revision: number;
  gmId: string;
  bank: AdventureHeroPointBank;
  hasOpenRoll: boolean;
  expectedPreviousVersion: number;
  expectedTargetVersion: number;
}) {
  if (gmId !== adventure.gmId || previous.gmId !== gmId || target.gmId !== gmId)
    throw new Error("Only the adventure GM can change maps");
  if (previous.encounter.id !== adventure.activeEncounterId || target.status !== "active" ||
      previous.version !== expectedPreviousVersion || target.version !== expectedTargetVersion)
    throw new Error("The active or target map changed");
  if (hasOpenRoll) throw new Error("Finish the open check before changing maps");
  const nextAdventure = transitionAdventureLuck(adventure, {
    gmId, revision, verifiedEncounterId: target.encounter.id,
  });
  if (nextAdventure === adventure) return { adventure, bank, targetSession: target.session };
  const nextBank = { ...bank };
  for (const row of linkedRoster(previous)) nextBank[row.key] = validBalance(row.actor.heroPoints);
  const participants = { ...target.session.participants };
  for (const row of linkedRoster(target)) {
    // A character starts at one only on first joining this adventure, not
    // when returning later with an explicitly saved zero.
    const balance = startingBalance(nextBank, row.key);
    nextBank[row.key] = balance;
    participants[row.id] = { ...row.actor, heroPoints: balance };
  }
  return {
    adventure: nextAdventure, bank: nextBank, targetSession: { ...target.session, participants },
  };
}
