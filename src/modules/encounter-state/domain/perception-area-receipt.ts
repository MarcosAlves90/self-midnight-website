import { isValidEncounterPosition } from "./area-geometry";
import type { EncounterPosition } from "./types";
import type { PowerNullifyAreaTargetOutcome } from "../../power-uses/domain/execute-power-nullify";

interface PerceptionAreaTargetReceipt {
  targetId: string;
  couldPerceive: boolean;
  outcome: PowerNullifyAreaTargetOutcome;
  dodge?: { outcome: "dodged" | "failed"; total: number; dc: number };
}

export interface PerceptionAreaReceipt {
  actorId: string;
  round: number;
  origin: EncounterPosition;
  sense: string;
  targets: readonly PerceptionAreaTargetReceipt[];
}

const outcomes = [
  "not-selected",
  "unaffected",
  "not-nullified",
  "nullified",
  "randomized",
] as const;

export function clonePerceptionAreaReceipt(
  receipt: PerceptionAreaReceipt,
): PerceptionAreaReceipt {
  if (
    !receipt.actorId ||
    !Number.isSafeInteger(receipt.round) ||
    receipt.round < 1 ||
    !isValidEncounterPosition(receipt.origin) ||
    typeof receipt.sense !== "string" ||
    !receipt.sense.trim() ||
    !Array.isArray(receipt.targets) ||
    receipt.targets.length === 0 ||
    receipt.targets.length > 100
  ) {
    throw new Error("Registro de Área de Percepção inválido.");
  }

  const ids = new Set<string>();
  const targets = receipt.targets.map((row: PerceptionAreaTargetReceipt) => {
    if (
      !row ||
      typeof row.targetId !== "string" ||
      !row.targetId.trim() ||
      ids.has(row.targetId) ||
      row.targetId === receipt.actorId ||
      !outcomes.includes(row.outcome) ||
      typeof row.couldPerceive !== "boolean" ||
      row.couldPerceive !== (row.outcome !== "not-selected") ||
      row.couldPerceive !== Boolean(row.dodge)
    ) {
      throw new Error("Registro de alvo da Área de Percepção inválido.");
    }
    ids.add(row.targetId);
    const dodge = row.dodge;
    if (
      dodge &&
      ((dodge.outcome !== "dodged" && dodge.outcome !== "failed") ||
        !Number.isSafeInteger(dodge.total) ||
        !Number.isSafeInteger(dodge.dc) ||
        (dodge.outcome === "dodged" && row.outcome !== "unaffected"))
    )
      throw new Error("Registro de Esquiva da Área de Percepção inválido.");

    return {
      targetId: row.targetId,
      couldPerceive: row.couldPerceive,
      outcome: row.outcome,
      ...(dodge
        ? {
            dodge: { outcome: dodge.outcome, total: dodge.total, dc: dodge.dc },
          }
        : {}),
    };
  });
  return {
    actorId: receipt.actorId,
    round: receipt.round,
    origin: { ...receipt.origin },
    sense: receipt.sense,
    targets,
  };
}
