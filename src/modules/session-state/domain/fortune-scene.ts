import type { CheckModifier } from "@/modules/check-resolution";
import type { SessionState } from "./types";

export interface FortuneScene {
  beginnersLuck?: readonly { participantId: string; skillId: string }[];
  inspirations?: readonly {
    actorId: string;
    allyIds: readonly string[];
    rank: number;
    active: boolean;
  }[];
}

export function getBeginnersLuckSceneRanks(
  session: SessionState | undefined, participantId: string | undefined, skillId: string,
): 0 | 5 {
  return session?.fortuneScene?.beginnersLuck?.some((entry) =>
    entry.participantId === participantId && entry.skillId === skillId,
  ) ? 5 : 0;
}

export function getInspirationModifier(
  session: SessionState, participantId: string,
): CheckModifier[] {
  const rank = (session.fortuneScene?.inspirations ?? [])
    .filter((entry) => entry.active && entry.allyIds.includes(participantId))
    .reduce((highest, entry) => Math.max(highest, entry.rank), 0);
  return rank > 0 ? [{ label: "Inspiração", value: rank }] : [];
}

export function expireFortuneIncomingTurn(
  session: SessionState, participantId: string,
): SessionState {
  const history = session.fortuneScene?.inspirations;
  if (!history?.some((entry) => entry.active && entry.actorId === participantId)) return session;
  return { ...session, fortuneScene: {
    ...session.fortuneScene,
    inspirations: history.map((entry) => entry.actorId === participantId ? { ...entry, active: false } : entry),
  } };
}

export function clearFortuneScene(session: SessionState): SessionState {
  if (session.fortuneScene === undefined) return session;
  const result = { ...session };
  delete result.fortuneScene;
  return result;
}
