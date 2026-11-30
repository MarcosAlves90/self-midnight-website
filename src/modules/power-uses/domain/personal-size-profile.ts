import { getEffectiveCharacterSizeRank, isCharacterSizeRank } from "../../encounter-state/domain/character-size";

export type PersonalSizeEffect = "crescimento" | "encolhimento";

export interface PersonalSizeProjection {
  sizeRank: number;
  strength: number;
  stamina: number;
  directToughness: number;
  mass: number;
  speed: number;
  intimidation: number;
  stealth: number;
  dodge: number;
  parry: number;
}

/** Handbook pp.162 and 180. Deltas are encounter-only, never new purchased traits. */
export function resolvePersonalSizeProjection(
  input: Readonly<{
    effect: PersonalSizeEffect;
    rank: number;
    normalSizeRank?: number;
    constructWithoutStamina?: boolean;
  }>,
): PersonalSizeProjection {
  const { effect, rank, constructWithoutStamina } = input;
  if (!Number.isSafeInteger(rank) || rank < 1 || (effect !== "crescimento" && effect !== "encolhimento"))
    throw new Error("Selecione um efeito de tamanho e uma graduação válidos.");
  const normal = getEffectiveCharacterSizeRank(input.normalSizeRank);
  const steps = Math.floor(rank / 4);
  const sizeRank = normal + (effect === "crescimento" ? steps : -steps);
  if (!isCharacterSizeRank(sizeRank))
    throw new Error("O tamanho projetado está fora dos limites representados neste mapa.");

  if (effect === "crescimento") {
    const penalty = Math.ceil(rank / 2);
    return {
      sizeRank, strength: rank, stamina: constructWithoutStamina ? 0 : rank,
      directToughness: constructWithoutStamina ? rank : 0,
      mass: rank, speed: Math.floor(rank / 8),
      intimidation: Math.floor(rank / 2), stealth: -rank, dodge: -penalty, parry: -penalty,
    };
  }
  const defense = Math.floor(rank / 2);
  // Shrinking p.180 does not give a numerical mass adjustment. The map must
  // not silently derive it from visual token size.
  return {
    sizeRank, strength: 0 - steps, stamina: 0, directToughness: 0, mass: 0, speed: 0 - Math.floor(steps / 2),
    intimidation: 0 - defense, stealth: rank, dodge: defense, parry: defense,
  };
}

/** Handbook p.25: check the effective pairs rather than independently clipping individual traits. */
export function assertPersonalDefenseProjectionFitsPowerLevel(
  powerLevel: number,
  defenses: Readonly<{ dodge: number; parry: number; fortitude: number; will: number; toughness: number }>,
): void {
  if (!Number.isSafeInteger(powerLevel) || powerLevel < 1 || !Number.isSafeInteger(powerLevel * 2) ||
    Object.values(defenses).some((defense) => !Number.isSafeInteger(defense)))
    throw new Error("A ficha não fornece valores confiáveis para os limites de NP.");
  const cap = powerLevel * 2;
  if (defenses.dodge + defenses.toughness > cap ||
      defenses.parry + defenses.toughness > cap ||
      defenses.fortitude + defenses.will > cap)
    throw new Error("O efeito excede um par de defesas permitido pelo Nível de Poder.");
}
