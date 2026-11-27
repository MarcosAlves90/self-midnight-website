import { resolveCheck } from "@/modules/check-resolution";
import {
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";

export function assertGrabMovementPath(
  encounter: EncounterState,
  from: EncounterPosition | null | undefined,
  to: EncounterPosition,
  maxFeet: number,
) {
  if (!isValidEncounterPosition(from) || !isValidEncounterPosition(to))
    throw new Error("A movimentação exige posições válidas no mapa.");
  const dx = BigInt(to.x) - BigInt(from.x);
  const dy = BigInt(to.y) - BigInt(from.y);
  const squared = dx * dx + dy * dy;
  if (squared === BigInt(0) || squared > BigInt(maxFeet) ** BigInt(2))
    throw new Error(`Escolha um destino de até ${maxFeet} pés.`);
  if (isLineOfEffectBlocked(from, to, encounter.lineOfEffectBlockers))
    throw new Error("Um obstáculo bloqueia o deslocamento.");
  return { dx: Number(dx), dy: Number(dy) };
}

export function resolveGrabDragResistance({
  holderStrength,
  targetStrength,
  roll,
}: {
  holderStrength: number;
  targetStrength: number;
  roll: number;
}) {
  const check = resolveCheck({
    kind: "salvamento",
    d20: roll,
    modifiers: [{ label: "Força do alvo", value: targetStrength }],
    target: {
      kind: "cd",
      label: "Força de quem está segurando",
      value: holderStrength + 10,
    },
  });
  return { check, resists: check.outcome === "success" };
}
