export const balanceSurfaces = [
  { id: "broad", label: "Largo (1 jarda ou mais)", dc: 0 },
  { id: "wide-ledge", label: "Beirada larga", dc: 5 },
  { id: "narrow-ledge", label: "Beirada estreita", dc: 10 },
  { id: "beam", label: "Viga estreita", dc: 15 },
  { id: "tightrope", label: "Corda bamba", dc: 20 },
] as const;

export type BalanceSurface = (typeof balanceSurfaces)[number]["id"];
export type BalanceDifficultyModifier = "none" | "slight" | "severe";

export interface BalanceOptions {
  surface: BalanceSurface;
  slippery: BalanceDifficultyModifier;
  uneven: BalanceDifficultyModifier;
  avoidVulnerability: boolean;
}

const circumstances = { none: 0, slight: 2, severe: 5 } as const;

export const defaultBalanceOptions: BalanceOptions = {
  surface: "narrow-ledge",
  slippery: "none",
  uneven: "none",
  avoidVulnerability: false,
};

// Handbook p. 115: decide terrain and the optional defensive cost before
// rolling. Do not automatically inflict falling damage or session conditions.
export function buildBalanceDifficulty(options = defaultBalanceOptions) {
  const surface = balanceSurfaces.find(({ id }) => id === options.surface);
  if (
    !surface ||
    !Object.hasOwn(circumstances, options.slippery) ||
    !Object.hasOwn(circumstances, options.uneven) ||
    typeof options.avoidVulnerability !== "boolean"
  )
    throw new Error("As circunstâncias do equilíbrio são inválidas.");
  const dc =
    surface.dc +
    circumstances[options.slippery] +
    circumstances[options.uneven];
  return {
    dc: dc + (options.avoidVulnerability ? 5 : 0),
    originalDc: dc,
    vulnerable: !options.avoidVulnerability,
  };
}

export function describeBalanceResult(
  outcome: "success" | "failure",
  degree: number,
) {
  if (outcome === "success")
    return "Você pode avançar à velocidade terrestre −1 graduação. O mestre aplica a posição e a condição, se houver.";
  if (degree <= -2)
    return "Você perde o equilíbrio e cai. O mestre adjudica a queda e as consequências.";
  return "A ação de movimento mantém o equilíbrio, mas você não avança.";
}
