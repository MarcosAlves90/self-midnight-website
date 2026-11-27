import {
  rerollCheck,
  resolveCheck,
  type D20Roller,
} from "@/modules/check-resolution";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";

export interface LuckAdventure {
  id: string;
  seriesPowerLevel: number;
}
export interface LuckBinding {
  campaignId: string;
  adventureId: string;
  currentRollId?: string;
}
export interface LuckPool {
  startingRank: number;
  spentRounds: readonly string[];
}
export interface OpenLuckRoll {
  id: string;
  participantId: string;
  label: string;
  modifier: number;
  difficulty: number;
}
export interface LuckRoll extends OpenLuckRoll {
  ownerId: string;
  characterId: string;
  gmId: string;
  roundKey: string;
  initialD20: number;
  decision?: "keep" | "luck";
  rerolledD20?: number;
  finalD20?: number;
}
export type LuckClientRoll = Pick<
  LuckRoll,
  | "id"
  | "participantId"
  | "label"
  | "initialD20"
  | "decision"
  | "rerolledD20"
  | "finalD20"
> & {
  total: number;
  remaining: number;
  canSpend: boolean;
  outcome?: "success" | "failure";
};
export type LuckCommand =
  | {
      action: "start";
      campaignId: string;
      id: string;
      expectedAdventureId: string | null;
      seriesPowerLevel: number;
    }
  | { action: "bind"; campaignId: string; adventureId: string }
  | ({ action: "open" } & OpenLuckRoll)
  | { action: "keep" | "luck"; id: string };

export function luckRank(
  advantages: readonly AdvantageInstance[],
  seriesPowerLevel: number,
): number {
  const entries = advantages.filter((entry) => entry.advantageId === "sorte");
  if (entries.length === 0) return 0;
  const rank = entries[0].ranks;
  if (
    entries.length !== 1 ||
    !Number.isSafeInteger(rank) ||
    rank < 1 ||
    rank > Math.floor(seriesPowerLevel / 2)
  ) {
    throw new Error(
      "A graduação de Sorte da ficha excede o limite válido da série ou está duplicada.",
    );
  }
  return rank;
}

export function luckRound(encounterId: string, round: number) {
  return JSON.stringify([encounterId, round]);
}

export function remainingLuck(pool: LuckPool, currentRank: number) {
  return Math.max(
    0,
    Math.min(pool.startingRank, currentRank) - pool.spentRounds.length,
  );
}

export function matchesOpenRoll(
  previous: LuckRoll,
  input: OpenLuckRoll,
  gmId: string,
) {
  return (
    previous.gmId === gmId &&
    previous.participantId === input.participantId &&
    previous.label === input.label &&
    previous.modifier === input.modifier &&
    previous.difficulty === input.difficulty
  );
}

function check(roll: LuckRoll, d20: number) {
  return resolveCheck({
    kind: "pericia",
    d20,
    modifiers: [{ label: "Bônus do teste", value: roll.modifier }],
    target: { label: "CD", kind: "cd", value: roll.difficulty },
  });
}

export function decideLuckRoll(
  roll: LuckRoll,
  pool: LuckPool,
  input: {
    userId: string;
    roundKey: string;
    activeParticipantId: string | null;
    decision: "keep" | "luck";
    rank: number;
  },
  roller: D20Roller,
) {
  if (input.userId !== roll.ownerId)
    throw new Error("Somente o jogador titular pode decidir este teste.");
  if (roll.decision !== undefined) {
    if (roll.decision !== input.decision)
      throw new Error("Este teste já foi finalizado.");
    return { roll, pool };
  }
  if (
    roll.roundKey !== input.roundKey ||
    roll.participantId !== input.activeParticipantId
  ) {
    throw new Error("A janela para decidir este teste terminou.");
  }
  if (input.decision === "keep") {
    return {
      roll: { ...roll, decision: "keep" as const, finalD20: roll.initialD20 },
      pool,
    };
  }
  if (remainingLuck(pool, input.rank) < 1)
    throw new Error("Não há usos de Sorte nesta aventura.");
  if (pool.spentRounds.includes(input.roundKey))
    throw new Error("Sorte já foi usada nesta rodada.");
  let rerolledD20 = 0;
  const { result } = rerollCheck(
    { previous: check(roll, roll.initialD20) },
    () => {
      rerolledD20 = roller();
      if (!Number.isInteger(rerolledD20) || rerolledD20 < 1 || rerolledD20 > 20)
        throw new Error("d20 inválido.");
      return Math.max(
        roll.initialD20,
        rerolledD20 <= 10 ? rerolledD20 + 10 : rerolledD20,
      );
    },
  );
  return {
    roll: {
      ...roll,
      decision: "luck" as const,
      rerolledD20,
      finalD20: result.request.d20,
    },
    pool: { ...pool, spentRounds: [...pool.spentRounds, input.roundKey] },
  };
}

export function luckClientRoll(
  roll: LuckRoll,
  pool: LuckPool,
  currentRank: number,
): LuckClientRoll {
  const d20 = roll.finalD20 ?? roll.initialD20;
  const remaining = remainingLuck(pool, currentRank);
  return {
    id: roll.id,
    participantId: roll.participantId,
    label: roll.label,
    initialD20: roll.initialD20,
    total: d20 + roll.modifier,
    remaining,
    canSpend:
      !roll.decision &&
      remaining > 0 &&
      !pool.spentRounds.includes(roll.roundKey),
    ...(roll.decision === undefined
      ? {}
      : {
          decision: roll.decision,
          finalD20: d20,
          outcome: check(roll, d20).outcome,
        }),
    ...(roll.rerolledD20 === undefined
      ? {}
      : { rerolledD20: roll.rerolledD20 }),
  };
}

function fields(
  value: unknown,
  keys: readonly string[],
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Comando de Sorte inválido.");
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).length !== keys.length ||
    keys.some((key) => !Object.hasOwn(input, key))
  )
    throw new Error("O comando de Sorte contém campos não permitidos.");
  return input;
}
function identifier(value: unknown, max = 250) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    value.includes("/") ||
    value === "." ||
    value === ".."
  )
    throw new Error("Identificador inválido.");
  return value.trim();
}
function integer(value: unknown, min: number, max: number) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  )
    throw new Error("Número inválido.");
  return value;
}
export function parseLuckCommand(value: unknown): LuckCommand {
  const action =
    value && typeof value === "object" && "action" in value
      ? value.action
      : null;
  switch (action) {
    case "start": {
      const input = fields(value, [
        "action",
        "campaignId",
        "id",
        "expectedAdventureId",
        "seriesPowerLevel",
      ]);
      return {
        action,
        campaignId: identifier(input.campaignId),
        id: identifier(input.id, 80),
        expectedAdventureId:
          input.expectedAdventureId === null
            ? null
            : identifier(input.expectedAdventureId, 80),
        seriesPowerLevel: integer(input.seriesPowerLevel, 1, 50),
      };
    }
    case "bind": {
      const input = fields(value, ["action", "campaignId", "adventureId"]);
      return {
        action,
        campaignId: identifier(input.campaignId),
        adventureId: identifier(input.adventureId, 80),
      };
    }
    case "open": {
      const input = fields(value, [
        "action",
        "id",
        "participantId",
        "label",
        "modifier",
        "difficulty",
      ]);
      if (
        typeof input.label !== "string" ||
        !input.label.trim() ||
        input.label.length > 100
      )
        throw new Error("Informe o nome do teste.");
      return {
        action,
        id: identifier(input.id, 80),
        participantId: identifier(input.participantId),
        label: input.label.trim(),
        modifier: integer(input.modifier, -100, 100),
        difficulty: integer(input.difficulty, 0, 100),
      };
    }
    case "keep":
    case "luck": {
      const input = fields(value, ["action", "id"]);
      return { action, id: identifier(input.id, 80) };
    }
    default:
      throw new Error("Operação de Sorte desconhecida.");
  }
}
