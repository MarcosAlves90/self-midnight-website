/** Tabletop rules: Deluxe Hero’s Handbook, printed pp. 211–212. The caller supplies
 * an audited power-point cost, not a catalog price or a player's free-form total. */
export type InventionMethod = "inventor" | "artifice" | "ritualista";
export type InventionStep = "design" | "execute" | "jury-rig";

export interface InventionWorkPlan {
  method: InventionMethod;
  step: InventionStep;
  checkSkill: "technology" | "expertise-magic";
  difficulty: number;
  work: { unit: "seconds" | "rounds"; amount: number };
  circumstancePenalty: number;
  heroPointCost: 0 | 1;
  routineAllowed: boolean;
  checkVisibility: "gm" | "normal";
  useOnSuccess: "design-only" | "one-scene";
}

export function createInventionWorkPlan(input: Readonly<{
  method: InventionMethod;
  step: InventionStep;
  auditedPowerPointCost: number;
  timeRankReduction?: number;
}>): InventionWorkPlan {
  const { method, step, auditedPowerPointCost: cost, timeRankReduction = 0 } = input;
  if (method !== "inventor" && method !== "artifice" && method !== "ritualista")
    throw new Error("Escolha Inventor, Artífice ou Ritualista.");
  if (step !== "design" && step !== "execute" && step !== "jury-rig")
    throw new Error("A etapa de criação não é válida.");
  if (!Number.isSafeInteger(cost) || cost < 1 || !Number.isSafeInteger(cost * 14_400 + 15))
    throw new Error("O custo auditado em pontos de poder não é válido.");
  if (!Number.isSafeInteger(timeRankReduction) || timeRankReduction < 0 ||
    (step === "jury-rig" && timeRankReduction > 0))
    throw new Error("Esta etapa não permite a redução de tempo informada.");
  const ritual = method === "ritualista";
  const rushed = step === "jury-rig";
  const design = step === "design";
  const secondsPerPoint = design ? (ritual ? 14_400 : 3_600) : (ritual ? 600 : 14_400);
  const adjusted = Math.ceil(secondsPerPoint * cost / 2 ** timeRankReduction);
  if (!rushed && (adjusted < 1 || secondsPerPoint * cost / 2 ** timeRankReduction < 1))
    throw new Error("A redução ultrapassa a escala de tempo suportada.");
  return {
    method, step,
    checkSkill: method === "inventor" ? "technology" : "expertise-magic",
    difficulty: cost + (rushed ? 15 : 10),
    work: rushed ? { unit: "rounds", amount: cost } : { unit: "seconds", amount: adjusted },
    circumstancePenalty: timeRankReduction === 0 ? 0 : -5 * timeRankReduction,
    heroPointCost: rushed ? 1 : 0,
    routineAllowed: !rushed,
    checkVisibility: design ? "gm" : "normal",
    useOnSuccess: design ? "design-only" : "one-scene",
  };
}
