import type { EnvironmentHazardProfile } from "./environment-hazard-command";
import {
  classifySuffocationRound,
  getStandardFallDamageRank,
  getTemperatureExposureDifficulty,
  getTemperatureExposureInterval,
} from "./environment-hazard-rules";

type ExposureIdentity = {
  id: string;
  sourceId: string;
  sourceLabel?: string;
  grabHolderId?: string;
  participantId: string;
  startRound: number;
  immunityReason?: string;
  status: "active" | "ended";
};
export type HazardExposure = ExposureIdentity & (
  | { profile: Extract<EnvironmentHazardProfile, { kind: "fall" }>; progress: { kind: "fall" } }
  | { profile: Extract<EnvironmentHazardProfile, { kind: "poison-damage" }>; progress: { kind: "poison-damage" } }
  | { profile: Extract<EnvironmentHazardProfile, { kind: "temperature" }>; progress: { kind: "temperature"; resolvedPeriods: number } }
  | { profile: Extract<EnvironmentHazardProfile, { kind: "suffocation" }>; progress: {
    kind: "suffocation"; breathRounds: number; priorSuccesses: number; lastElapsedRound: number; failedAtRound?: number; dyingApplied?: true;
  } }
);

export type HazardDueStep =
  | { kind: "fall"; damageRank: number }
  | { kind: "poison-damage"; difficulty: number }
  | { kind: "temperature"; difficulty: number; period: number }
  | { kind: "breath"; elapsedRounds: number; difficulty: number }
  | { kind: "dying"; elapsedRounds: number };

export function getDueHazardStep(
  exposure: HazardExposure,
  now: { round: number; elapsedSeconds?: number },
): HazardDueStep {
  if (exposure.status !== "active") throw new Error("A exposição está encerrada.");
  if (!Number.isSafeInteger(now.round) || now.round < exposure.startRound) {
    throw new Error("A rodada da exposição não é válida.");
  }
  if (exposure.profile.kind !== "temperature" && now.elapsedSeconds !== undefined) {
    throw new Error("Informe tempo de cena apenas para calor ou frio.");
  }
  if (exposure.profile.kind === "poison-damage") {
    return { kind: "poison-damage", difficulty: 15 + exposure.profile.rank };
  }
  if (exposure.profile.kind === "fall") {
    return { kind: "fall", damageRank: getStandardFallDamageRank(exposure.profile.distanceRank) };
  }
  if (exposure.profile.kind === "temperature" && exposure.progress.kind === "temperature") {
    const elapsed = now.elapsedSeconds;
    if (typeof elapsed !== "number" || !Number.isSafeInteger(elapsed) || elapsed < 0) {
      throw new Error("Informe o tempo de cena desde o início da exposição.");
    }
    const period = exposure.progress.resolvedPeriods + 1;
    if (Math.floor(elapsed / getTemperatureExposureInterval(exposure.profile.intensity)) < period) {
      throw new Error("O próximo período de exposição ainda não terminou.");
    }
    return { kind: "temperature", difficulty: getTemperatureExposureDifficulty(period - 1), period };
  }
  if (exposure.progress.kind === "suffocation") {
    if (exposure.progress.dyingApplied) throw new Error("A exposição só pode ser encerrada quando o alvo voltar a respirar.");
    const elapsed = now.round - exposure.startRound;
    const progress = exposure.progress;
    const due = progress.failedAtRound !== undefined
      ? progress.failedAtRound + 1
      : Math.max(progress.breathRounds + 1, progress.lastElapsedRound + 1);
    if (elapsed < due) {
      if (elapsed <= progress.breathRounds) throw new Error("A reserva de fôlego ainda não terminou.");
      throw new Error("Esta rodada já foi processada.");
    }
    const step = classifySuffocationRound({ elapsedRounds: due, ...progress });
    if (step.kind === "holding-breath") throw new Error("A reserva de fôlego ainda não terminou.");
    return step.kind === "dying"
      ? { kind: "dying", elapsedRounds: due }
      : { kind: "breath", elapsedRounds: due, difficulty: step.difficulty };
  }
  throw new Error("Progresso da exposição incompatível.");
}

export function recordHazardStep(exposure: HazardExposure, step: HazardDueStep, passed?: boolean): HazardExposure {
  if ((step.kind === "fall" && exposure.progress.kind === "fall") ||
    (step.kind === "poison-damage" && exposure.progress.kind === "poison-damage"))
    return { ...exposure, status: "ended" };
  if (step.kind === "temperature" && exposure.profile.kind === "temperature" && exposure.progress.kind === "temperature")
    return { ...exposure, profile: exposure.profile, progress: { kind: "temperature", resolvedPeriods: step.period } };
  if (exposure.profile.kind === "suffocation" && exposure.progress.kind === "suffocation") {
    if (step.kind === "breath" && typeof passed === "boolean") {
      return { ...exposure, profile: exposure.profile, progress: {
        ...exposure.progress, lastElapsedRound: step.elapsedRounds,
        ...(passed ? { priorSuccesses: exposure.progress.priorSuccesses + 1 } : { failedAtRound: step.elapsedRounds }),
      } };
    }
    if (step.kind === "dying") {
      return { ...exposure, profile: exposure.profile, progress: {
        ...exposure.progress, lastElapsedRound: step.elapsedRounds, dyingApplied: true,
      } };
    }
  }
  throw new Error("Consequência não corresponde ao perfil ambiental.");
}
