/** Fictional tabletop hazards: Deluxe Hero's Handbook, printed p. 238. */
export type TemperatureIntensity = "uncomfortable" | "intense" | "extreme";
const temperatureIntervalSeconds: Record<TemperatureIntensity, number> = {
  uncomfortable: 3600,
  intense: 600,
  extreme: 60,
};

export function getTemperatureExposureInterval(intensity: TemperatureIntensity): number {
  if (!Object.hasOwn(temperatureIntervalSeconds, intensity)) throw new Error("Intensidade ambiental inválida.");
  return temperatureIntervalSeconds[intensity];
}

function boundedInteger(value: number, minimum: number, maximum: number, message: string): number {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Error(message);
  return value;
}

/** Only the standard fall, not an environmental surface, collision or power stunt. */
export function getStandardFallDamageRank(distanceRank: number): number {
  const rank = boundedInteger(distanceRank, -100, 100, "Graduação de distância inválida.");
  return Math.max(0, Math.min(16, 4 + 2 * rank));
}

export function getTemperatureExposureDifficulty(previousChecks: number): number {
  return 10 + boundedInteger(previousChecks, 0, Number.MAX_SAFE_INTEGER - 10, "Contagem de exposição inválida.");
}

export function getSuffocationBreathRounds(staminaRank: number): number {
  return Math.max(0, 10 + 2 * boundedInteger(staminaRank, -5, 100, "Graduação de Vigor não suportada."));
}

export function getSuffocationDifficulty(previousSuccesses: number): number {
  return 10 + boundedInteger(previousSuccesses, 0, Number.MAX_SAFE_INTEGER - 10, "Contagem de fôlego inválida.");
}

export type SuffocationRound =
  | { kind: "holding-breath"; roundsRemaining: number }
  | { kind: "fortitude"; difficulty: number }
  | { kind: "dying" };

/** The caller supplies elapsed encounter rounds from its persisted clock, not from the client. */
export function classifySuffocationRound(input: {
  elapsedRounds: number;
  breathRounds: number;
  priorSuccesses: number;
  failedAtRound?: number;
}): SuffocationRound {
  const elapsed = boundedInteger(input.elapsedRounds, 0, Number.MAX_SAFE_INTEGER, "Rodada de exposição inválida.");
  const breath = boundedInteger(input.breathRounds, 0, 210, "Reserva de fôlego inválida.");
  const successes = boundedInteger(input.priorSuccesses, 0, Math.max(0, elapsed - breath), "Contagem de fôlego incompatível com a rodada.");
  if (input.failedAtRound !== undefined) {
    const failed = boundedInteger(input.failedAtRound, breath + 1, elapsed, "Falha de fôlego fora da exposição.");
    if (elapsed > failed) return { kind: "dying" };
    throw new Error("A consequência desta rodada já foi resolvida.");
  }
  if (elapsed <= breath) return { kind: "holding-breath", roundsRemaining: breath - elapsed };
  return { kind: "fortitude", difficulty: getSuffocationDifficulty(successes) };
}
