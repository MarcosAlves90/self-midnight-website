import type { UltimateEffortFocus } from "@/modules/advantages/domain/fortune-advantage-profile";
import type { CheckModifier } from "@/modules/check-resolution";
import type { SessionState } from "./types";

export interface FortuneScene {
  extraordinaryDamageBonus?: readonly { actorId: string; round: number; count: number }[];
  ultimateAim?: readonly { actorId: string; round: number }[];
  lastUltimateCheck?: { actorId: string; focus: UltimateEffortFocus; total: number; difficulty: number; outcome: "success" | "failure" };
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
  const scene = session.fortuneScene;
  if (!scene) return session;
  const inspireChanged = scene.inspirations?.some((entry) => entry.active && entry.actorId === participantId);
  const aimChanged = scene.ultimateAim?.some(({ actorId }) => actorId === participantId);
  const extraChanged = scene.extraordinaryDamageBonus?.some(({ actorId }) => actorId === participantId);
  if (!inspireChanged && !aimChanged && !extraChanged) return session;
  return { ...session, fortuneScene: {
    ...scene,
    ...(inspireChanged ? {
      inspirations: scene.inspirations!.map((entry) => entry.actorId === participantId ? { ...entry, active: false } : entry),
    } : {}),
    ...(extraChanged ? { extraordinaryDamageBonus: scene.extraordinaryDamageBonus!.filter(({ actorId }) => actorId !== participantId) } : {}),
    ...(aimChanged ? { ultimateAim: scene.ultimateAim!.filter(({ actorId }) => actorId !== participantId) } : {}),
  } };
}

export function clearFortuneScene(session: SessionState): SessionState {
  if (session.fortuneScene === undefined) return session;
  const result = { ...session };
  delete result.fortuneScene;
  return result;
}
