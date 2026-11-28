import type { CheckModifier } from "../../check-resolution";

export const climbSurfaces = [
  { id: "ladder", label: "Escada", dc: 0 },
  { id: "knotted-rope", label: "Corda com nós", dc: 5 },
  { id: "rope", label: "Corda", dc: 10 },
  { id: "uneven", label: "Superfície irregular", dc: 15 },
  { id: "rough", label: "Parede áspera", dc: 20 },
] as const;
export type ClimbSurface = (typeof climbSurfaces)[number]["id"];
export type TraversalMode = "climb" | "swim" | "jump";
export const jumpKinds = [
  { id: "running-long", label: "Horizontal com corrida", factor: 1 },
  { id: "standing-long", label: "Horizontal sem corrida", factor: 2 },
  { id: "running-vertical", label: "Vertical com corrida", factor: 5 },
  { id: "standing-vertical", label: "Vertical sem corrida", factor: 10 },
] as const;
export type JumpKind = (typeof jumpKinds)[number]["id"];
export interface TraversalOptions {
  surface: ClimbSurface;
  bracing: "none" | "corner" | "opposite";
  shortClimb: boolean;
  slippery: "none" | "slight" | "severe";
  avoidVulnerability: boolean;
  withoutTools: boolean;
  water: "calm" | "rough" | "storm";
  rescue: boolean;
  extraSpeed: 0 | 1 | 2;
  jumpKind: JumpKind;
  jumpFeet: number;
}
export const defaultTraversalOptions: TraversalOptions = {
  surface: "rope",
  bracing: "none",
  shortClimb: false,
  slippery: "none",
  avoidVulnerability: false,
  withoutTools: false,
  water: "calm",
  rescue: false,
  extraSpeed: 0,
  jumpKind: "running-long",
  jumpFeet: 10,
};
const bracing = { none: 0, corner: -5, opposite: -10 } as const;
const slippery = { none: 0, slight: 2, severe: 5 } as const;
const water = { calm: 0, rough: 5, storm: 10 } as const;

// Handbook pp. 116–117. Both start at land speed –2 ranks;
// additional speed may never exceed the character's land speed.
export function buildTraversalDifficulty(
  mode: TraversalMode,
  options = defaultTraversalOptions,
) {
  if (mode === "jump") {
    const kind = jumpKinds.find(({ id }) => id === options.jumpKind);
    const dc = Math.ceil(options.jumpFeet * (kind?.factor ?? NaN));
    if (
      !kind ||
      !Number.isFinite(options.jumpFeet) ||
      options.jumpFeet <= 0 ||
      !Number.isSafeInteger(dc)
    )
      throw new Error("Informe a distância positiva e o tipo de salto.");
    return { dc, modifiers: [] as CheckModifier[] };
  }
  if (![0, 1, 2].includes(options.extraSpeed))
    throw new Error("A velocidade só pode aumentar em até duas graduações.");
  const modifiers: CheckModifier[] = [];
  const speedAdjustment = options.extraSpeed - 2;
  if (mode === "swim") {
    if (!Object.hasOwn(water, options.water))
      throw new Error("Informe a condição da água.");
    return {
      dc:
        10 +
        water[options.water] +
        (options.rescue ? 5 : 0) +
        5 * options.extraSpeed,
      modifiers,
      speedAdjustment,
    };
  }
  const surface = climbSurfaces.find(({ id }) => id === options.surface);
  if (
    mode !== "climb" ||
    !surface ||
    !Object.hasOwn(bracing, options.bracing) ||
    !Object.hasOwn(slippery, options.slippery)
  )
    throw new Error(
      "Informe uma superfície e circunstâncias de escalada válidas.",
    );
  const dc =
    surface.dc +
    bracing[options.bracing] +
    (options.shortClimb ? -5 : 0) +
    slippery[options.slippery] +
    5 * options.extraSpeed +
    (options.avoidVulnerability ? 5 : 0);
  if (options.withoutTools)
    modifiers.push({ label: "Sem ferramentas exigidas", value: -5 });
  return { dc, modifiers, speedAdjustment };
}
