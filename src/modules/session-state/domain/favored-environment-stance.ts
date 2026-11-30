import type { FavoredEnvironmentMode } from "../../advantages/domain/favored-environment";
import type { SessionState } from "./types";

export interface FavoredEnvironmentStance {
  round: number;
  mode: FavoredEnvironmentMode;
  present: boolean;
}

export function replaceFavoredEnvironmentStance(
  session: SessionState, participantId: string, stance: FavoredEnvironmentStance | undefined,
): SessionState {
  const actor = session.participants[participantId];
  if (!actor || actor.kind === "object") throw new Error("O participante não está na sessão.");
  const next = { ...actor };
  if (stance) next.favoredEnvironmentStance = stance;
  else delete next.favoredEnvironmentStance;
  return { ...session, participants: { ...session.participants, [participantId]: next } };
}

export function expireIncomingFavoredEnvironment(
  session: SessionState, participantId: string, round: number,
): SessionState {
  const stance = session.participants[participantId]?.favoredEnvironmentStance;
  return stance && stance.round < round
    ? replaceFavoredEnvironmentStance(session, participantId, undefined) : session;
}

export function getFavoredEnvironmentBonus(
  session: SessionState | undefined, participantId: string | undefined, mode: FavoredEnvironmentMode,
): number {
  const stance = participantId && session?.participants[participantId]?.favoredEnvironmentStance;
  return stance && stance.present === true && stance.mode === mode && Number.isSafeInteger(stance.round)
    && stance.round >= 1 ? 2 : 0;
}
