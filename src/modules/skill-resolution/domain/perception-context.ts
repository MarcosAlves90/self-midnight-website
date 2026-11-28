import type { CheckModifier } from "../../check-resolution";

export type PerceptionContext = "hearing" | "sight";
export type SoundBarrier = "none" | "door" | "wall";
export interface PerceptionOptions {
  subtle: boolean;
  distanceFeet: number;
  barrier: SoundBarrier;
  awakening: boolean;
  visualDifficulty?: number;
}

export const defaultPerceptionOptions: PerceptionOptions = {
  subtle: true,
  distanceFeet: 0,
  barrier: "none",
  awakening: false,
};
const barrierDc = { none: 0, door: 5, wall: 15 } as const;

// Handbook pp. 123–124: the distance is a penalty to the roll; doors,
// walls and waking are changes to the difficulty of hearing.
export function buildPerceptionDifficulty(
  context: PerceptionContext,
  options = defaultPerceptionOptions,
) {
  if (
    (context !== "hearing" && context !== "sight") ||
    !Object.hasOwn(barrierDc, options.barrier) ||
    typeof options.subtle !== "boolean" ||
    typeof options.awakening !== "boolean" ||
    !Number.isFinite(options.distanceFeet) ||
    options.distanceFeet < 0 ||
    options.distanceFeet > Number.MAX_SAFE_INTEGER
  )
    throw new Error("Preencha um estímulo e uma distância válidos.");
  if (context === "sight" && (options.barrier !== "none" || options.awakening))
    throw new Error(
      "Despertar e escutar através de barreiras são opções de audição.",
    );
  const custom = options.visualDifficulty;
  if (
    custom !== undefined &&
    (context !== "sight" ||
      !options.subtle ||
      !Number.isSafeInteger(custom) ||
      custom < 5)
  )
    throw new Error(
      "Defina uma CD visual inteira, 5 ou mais para um detalhe sutil.",
    );
  let dc = options.subtle ? (context === "sight" ? (custom ?? 5) : 10) : 0;
  if (context === "hearing")
    dc += barrierDc[options.barrier] + (options.awakening ? 10 : 0);
  const distancePenalty = Math.floor(options.distanceFeet / 10);
  const modifiers: CheckModifier[] = distancePenalty
    ? [{ label: "Distância", value: -distancePenalty }]
    : [];
  return { dc, modifiers };
}

export function describePerceptionResult(
  outcome: "success" | "failure",
  degree: number,
) {
  if (outcome === "failure")
    return "O mestre decide o que o personagem percebe; o teste não confirma se havia algo ali.";
  return degree >= 3
    ? "Você percebe detalhes, se o estímulo os contiver. O mestre descreve quais."
    : "Você nota o estímulo, sem necessariamente identificar detalhes.";
}
