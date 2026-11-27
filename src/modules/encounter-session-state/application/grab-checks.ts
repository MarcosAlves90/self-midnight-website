import { resolveCheck } from "@/modules/check-resolution";

export type GrabDegree = 0 | 1 | 2;

// Deluxe Hero's Handbook pp. 247–248. The application computes bonuses from
// sheets and the session; this module never reads them from the UI payload.
export function resolveGrabResistance({
  grabRank,
  strength,
  dodge,
  priorDegree = 0,
  roll,
}: {
  grabRank: number;
  strength: number;
  dodge: number;
  priorDegree?: GrabDegree;
  roll: number;
}) {
  const usesStrength = strength >= dodge;
  const check = resolveCheck({
    kind: "salvamento",
    label: "Resistir a Agarrar",
    d20: roll,
    modifiers: [
      {
        label: usesStrength ? "Força" : "Esquiva",
        value: usesStrength ? strength : dodge,
      },
    ],
    target: { kind: "cd", label: "CD de Agarrar", value: 10 + grabRank },
  });
  // An unsuccessful attempt to improve an existing hold releases it.
  const degree: GrabDegree =
    check.outcome === "success" ? 0 : priorDegree - check.degree >= 2 ? 2 : 1;
  return {
    check,
    degree,
    resistance: usesStrength ? ("strength" as const) : ("dodge" as const),
    condition:
      degree === 0
        ? null
        : degree === 1
          ? ("restrained" as const)
          : ("bound" as const),
  };
}

export function resolveGrabEscape({
  grabRank,
  skill,
  skillBonus,
  roll,
}: {
  grabRank: number;
  skill: "athletics" | "acrobatics";
  skillBonus: number;
  roll: number;
}) {
  const check = resolveCheck({
    kind: "pericia",
    label: "Escapar",
    d20: roll,
    modifiers: [
      {
        label: skill === "athletics" ? "Atletismo" : "Acrobacia",
        value: skillBonus,
      },
    ],
    target: { kind: "cd", label: "Rotina do agarrão", value: 10 + grabRank },
  });
  return { check, escaped: check.outcome === "success" };
}
