import type { CheckModifier } from "../../check-resolution";

export type EvidenceSceneDisturbance =
  | "undisturbed"
  | "disturbed"
  | "highly-disturbed";
export type EvidenceCollectionQuality =
  | "normal"
  | "well-collected"
  | "contaminated";

export interface EvidenceAnalysisOptions {
  daysSinceEvent: number;
  outdoors: boolean;
  disturbance: EvidenceSceneDisturbance;
  collection: EvidenceCollectionQuality;
}

export const defaultEvidenceAnalysisOptions: EvidenceAnalysisOptions = {
  daysSinceEvent: 0,
  outdoors: false,
  disturbance: "undisturbed",
  collection: "normal",
};

export function resolveEvidenceAnalysis(
  options: EvidenceAnalysisOptions = defaultEvidenceAnalysisOptions,
): { dc: number; modifiers: CheckModifier[] } {
  if (
    !Number.isSafeInteger(options.daysSinceEvent) ||
    options.daysSinceEvent < 0
  )
    throw new Error("Informe uma quantidade inteira de dias desde o evento.");
  if (typeof options.outdoors !== "boolean")
    throw new Error("Informe se a cena é ao ar livre.");

  let disturbance: number;
  switch (options.disturbance) {
    case "undisturbed":
      disturbance = 0;
      break;
    case "disturbed":
      disturbance = 2;
      break;
    case "highly-disturbed":
      disturbance = 5;
      break;
    default:
      throw new Error("Informe um estado válido para a cena.");
  }

  let modifiers: CheckModifier[];
  switch (options.collection) {
    case "normal":
      modifiers = [];
      break;
    case "well-collected":
      modifiers = [{ value: 2, label: "Evidência bem coletada" }];
      break;
    case "contaminated":
      modifiers = [{ value: -5, label: "Evidência contaminada na coleta" }];
      break;
    default:
      throw new Error("Uma evidência arruinada não pode ser analisada.");
  }
  return {
    dc:
      15 +
      2 * Math.min(options.daysSinceEvent, 5) +
      (options.outdoors ? 5 : 0) +
      disturbance,
    modifiers,
  };
}
