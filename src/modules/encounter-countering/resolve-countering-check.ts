import {
  resolveOpposedCheck,
  type D20Roller,
} from "@/modules/check-resolution";
import type { CounteringRecord } from "./countering-types";

interface CounteringCheckSide {
  label: string;
  rank: number;
}

export function resolveCounteringCheck(
  counter: CounteringCheckSide,
  opposing: CounteringCheckSide,
  roller: D20Roller,
): NonNullable<CounteringRecord["result"]> {
  const makeSide = ({ label, rank }: CounteringCheckSide) => {
    if (
      !Number.isSafeInteger(rank) ||
      rank < 1 ||
      !Number.isSafeInteger(rank + 20)
    ) {
      throw new Error("A contraposição exige graduações positivas.");
    }
    return {
      kind: "pericia" as const,
      label,
      modifiers: [{ label: "Graduação do efeito", value: rank }],
    };
  };
  const roll = resolveOpposedCheck(
    { first: makeSide(counter), second: makeSide(opposing) },
    roller,
  );
  return {
    outcome: roll.winner === "first" ? "countered" : "failed",
    firstD20: roll.first.request.d20,
    secondD20: roll.second.request.d20,
    firstTotal: roll.first.total,
    secondTotal: roll.second.total,
    ...(roll.tieBreak ? { tieBreakD20: roll.tieBreak.d20 } : {}),
  };
}
