import { getAdvantageDefinition } from "../../advantages/catalog";
import { resolveOpposedCheck, type D20Roller } from "../../check-resolution";
import { applySessionEvent } from "../../session-state";
import type {
  AdjudicatedHeroPointUse,
  HeroPointAdjudication,
  HeroPointAdjudicationDecision,
  SessionState,
} from "../../session-state/domain/types";

export const adjudicatedHeroPointLabels = {
  "edit-scene": "Editar cena",
  inspiration: "Inspiração",
  "heroic-feat": "Façanha heroica",
  "instant-counter": "Contrapor instantaneamente",
} satisfies Record<AdjudicatedHeroPointUse, string>;

export function requestHeroPointUse(
  session: SessionState,
  entry: HeroPointAdjudication,
): SessionState {
  const entries = session.heroPointAdjudications ?? [];
  const existing = entries.find((item) => item.id === entry.id);
  if (existing) {
    if (
      existing.participantId !== entry.participantId ||
      existing.requestedBy !== entry.requestedBy ||
      existing.use !== entry.use ||
      existing.description !== entry.description ||
      existing.advantageId !== entry.advantageId
    ) {
      throw new Error("O identificador já foi usado em outro pedido.");
    }
    return session;
  }
  const participant = session.participants[entry.participantId];
  if (
    !participant ||
    participant.kind === "object" ||
    participant.heroPoints < 1
  ) {
    throw new Error("O personagem não tem Hero Point disponível.");
  }
  if (
    entries.filter(
      (item) => item.participantId === entry.participantId && !item.decision,
    ).length >= 5
  ) {
    throw new Error("Aguarde o mestre julgar algum pedido pendente.");
  }
  if (entry.use === "heroic-feat") validateHeroicFeat(entry.advantageId);
  return { ...session, heroPointAdjudications: [...entries, entry] };
}

function validateHeroicFeat(advantageId: string | undefined) {
  const advantage = advantageId && getAdvantageDefinition(advantageId);
  if (
    !advantage ||
    advantage.id !== advantageId ||
    advantage.category === "sorte"
  ) {
    throw new Error("Escolha uma vantagem válida que não seja de Sorte.");
  }
  return advantage;
}

export interface HeroPointDecisionInput {
  id: string;
  actor: string;
  now: string;
  approved: boolean;
  outcome: string;
  confirmed: boolean;
  turnKey: string;
  ownTurnActive: boolean;
  ownedAdvantageIds: readonly string[];
  counterRank?: number;
  incomingRank?: number;
}

export function decideHeroPointUse(
  session: SessionState,
  input: HeroPointDecisionInput,
  roll: D20Roller,
): SessionState {
  const entries = session.heroPointAdjudications ?? [];
  const entry = entries.find((candidate) => candidate.id === input.id);
  if (!entry) throw new Error("Pedido de Hero Point não encontrado.");
  if (entry.decision) {
    if (
      entry.decision.approved !== input.approved ||
      entry.decision.outcome !== input.outcome ||
      (entry.decision.counter &&
        (entry.decision.counter.counterRank !== input.counterRank ||
          entry.decision.counter.incomingRank !== input.incomingRank))
    ) {
      throw new Error("Este pedido já foi adjudicado.");
    }
    return session;
  }

  if (!input.outcome.trim())
    throw new Error("Registre o motivo ou a consequência.");
  let decision: HeroPointAdjudicationDecision = {
    approved: input.approved,
    outcome: input.outcome,
    decidedBy: input.actor,
    decidedAt: input.now,
  };
  let next = session;

  if (input.approved) {
    const participant = Object.hasOwn(session.participants, entry.participantId)
      ? session.participants[entry.participantId]
      : undefined;
    if (
      !participant ||
      participant.kind === "object" ||
      participant.heroPoints < 1
    ) {
      throw new Error("O personagem não tem Hero Point disponível.");
    }
    if (!input.confirmed)
      throw new Error("Confirme as condições para este gasto.");
    if (entry.use === "heroic-feat") {
      const advantage = validateHeroicFeat(entry.advantageId);
      if (input.ownedAdvantageIds.includes(advantage.id)) {
        throw new Error("O personagem já possui essa vantagem.");
      }
      if (
        entries.some(
          (other) =>
            other.participantId === entry.participantId &&
            other.decision?.feat?.advantageId === advantage.id &&
            other.decision.feat.turnsRemaining > 0,
        )
      ) {
        throw new Error("Esta vantagem temporária já está ativa.");
      }
      decision = {
        ...decision,
        feat: {
          advantageId: advantage.id,
          name: advantage.name,
          rank: 1,
          turnsRemaining: input.ownTurnActive ? 2 : 1,
        },
      };
    } else if (entry.use === "instant-counter") {
      if (entry.turnKey !== input.turnKey) {
        throw new Error(
          "A janela da reação passou; recuse o pedido sem cobrar o ponto.",
        );
      }
      const { counterRank, incomingRank } = input;
      if (
        counterRank === undefined ||
        incomingRank === undefined ||
        !Number.isSafeInteger(counterRank) ||
        counterRank < 1 ||
        !Number.isSafeInteger(incomingRank) ||
        incomingRank < 1 ||
        !Number.isSafeInteger(counterRank + 20) ||
        !Number.isSafeInteger(incomingRank + 20)
      ) {
        throw new Error("Informe graduações de efeitos positivas e válidas.");
      }
      const opposed = resolveOpposedCheck(
        {
          first: {
            label: "Efeito de contraposição",
            kind: "pericia",
            modifiers: [{ label: "Graduação", value: counterRank }],
          },
          second: {
            label: "Efeito recebido",
            kind: "pericia",
            modifiers: [{ label: "Graduação", value: incomingRank }],
          },
        },
        roll,
      );
      decision = {
        ...decision,
        counter: {
          counterRank,
          incomingRank,
          counterD20: opposed.first.request.d20,
          incomingD20: opposed.second.request.d20,
          counterTotal: opposed.first.total,
          incomingTotal: opposed.second.total,
          succeeded: opposed.winner === "first",
          ...(opposed.tieBreak === undefined
            ? {}
            : { tieBreakD20: opposed.tieBreak.d20 }),
        },
      };
    }
    next = applySessionEvent(session, {
      type: "spend-hero-point",
      participantId: entry.participantId,
      purpose: entry.use,
    }).state;
  }
  return {
    ...next,
    heroPointAdjudications: entries.map((item) =>
      item.id === entry.id ? { ...entry, decision } : item,
    ),
  };
}
