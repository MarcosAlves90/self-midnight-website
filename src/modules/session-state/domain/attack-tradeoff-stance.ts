import {
  parseAttackTradeoffChoice,
  type AttackTradeoffChoice,
} from "../../advantages/domain/attack-tradeoff";
import type { SessionState } from "./types";

export function getAttackTradeoffStance(
  session: SessionState | undefined,
  participantId: string | undefined,
): AttackTradeoffChoice | undefined {
  if (!session || participantId === undefined) return undefined;
  const stance = session.participants[participantId]?.attackTradeoffStance;
  return stance === undefined ? undefined : parseAttackTradeoffChoice(stance);
}

export function getAttackTradeoffDefenseAdjustment(
  session: SessionState | undefined,
  participantId: string | undefined,
): number {
  const stance = getAttackTradeoffStance(session, participantId);
  if (stance?.maneuver === "all-out") return -stance.amount;
  if (stance?.maneuver === "defensive") return stance.amount;
  return 0;
}

export function storeAttackTradeoffStance(
  session: SessionState,
  participantId: string,
  choice: AttackTradeoffChoice,
): SessionState {
  const actor = session.participants[participantId];
  if (!actor || actor.kind === "object")
    throw new Error("A manobra exige um combatente na sessão.");
  const parsed = parseAttackTradeoffChoice(choice);
  const current = getAttackTradeoffStance(session, participantId);
  if (current) {
    if (
      current.maneuver !== parsed.maneuver ||
      current.amount !== parsed.amount
    )
      throw new Error(
        "A manobra não pode mudar antes da próxima vez do combatente.",
      );
    return session;
  }
  return {
    ...session,
    participants: {
      ...session.participants,
      [participantId]: { ...actor, attackTradeoffStance: parsed },
    },
  };
}

export function expireIncomingAttackTradeoffStance(
  session: SessionState,
  participantId: string,
): SessionState {
  const actor = session.participants[participantId];
  if (!actor?.attackTradeoffStance) return session;
  const incoming = { ...actor };
  delete incoming.attackTradeoffStance;
  return {
    ...session,
    participants: { ...session.participants, [participantId]: incoming },
  };
}

export const ATTACK_TRADEOFF_UNSUPPORTED_PROFILE =
  "A manobra continua ativa. Este tipo de ataque não aplica seu ajuste; escolha um ataque direto ou aguarde seu próximo turno.";

export function assertNoAttackTradeoffForProfile(
  session: SessionState | undefined,
  actorId: string,
): void {
  if (getAttackTradeoffStance(session, actorId))
    throw new Error(ATTACK_TRADEOFF_UNSUPPORTED_PROFILE);
}
