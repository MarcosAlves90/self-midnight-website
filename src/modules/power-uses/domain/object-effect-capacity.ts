import type { InanimateObjectMaterial } from "@/modules/session-state/domain/types";

export interface DiscreteObjectMeasurement {
  massRank: number;
  /** True for targets picked from the scene's inanimate object participants, not carried gear. */
  unattended: boolean;
}

export interface ExactTransformPair {
  from: InanimateObjectMaterial;
  to: InanimateObjectMaterial;
}

function assertEffectRank(rank: number) {
  if (!Number.isSafeInteger(rank) || rank < 1)
    throw new Error("A graduação do efeito é inválida.");
}

function assertUnattendedObject(object: DiscreteObjectMeasurement) {
  if (!object.unattended || !Number.isSafeInteger(object.massRank))
    throw new Error("O objeto precisa ser inanimado, desassistido e ter massa confirmada.");
}

/** Deluxe pp.154–155. Plain Create uses its own Toughness, not a material-table guess. */
export function getCreatedObjectCapacity(rank: number, volumeRank: number) {
  assertEffectRank(rank);
  if (!Number.isSafeInteger(volumeRank) || volumeRank > rank)
    throw new Error("O volume ultrapassa a graduação de Criar ou não está confirmado.");
  return { volumeRank, massRank: volumeRank, toughness: rank };
}

/** Deluxe pp.171–172. Only plain manipulation, not attacks, grabbing or +1 effort. */
export function assertBasicMoveObjectCapacity(rank: number, object: DiscreteObjectMeasurement) {
  assertEffectRank(rank);
  assertUnattendedObject(object);
  if (object.massRank > rank) throw new Error("A massa ultrapassa a Força efetiva de Mover Objeto.");
}

/** Deluxe p.184. Exact 2-point pairing and the unrestricted 5-point variant. */
export function assertBasicTransformCapacity(
  rank: number,
  costPerRank: 2 | 3 | 4 | 5,
  object: DiscreteObjectMeasurement & { material: InanimateObjectMaterial },
  targetMaterial: InanimateObjectMaterial,
  approvedPair?: ExactTransformPair,
) {
  assertEffectRank(rank);
  assertUnattendedObject(object);
  if (object.massRank > rank - 6) throw new Error("A massa ultrapassa a capacidade de Transformação.");
  if (targetMaterial === object.material) throw new Error("Escolha um material diferente.");
  if (costPerRank === 5) return;
  if (costPerRank === 2 && approvedPair?.from === object.material && approvedPair.to === targetMaterial) return;
  throw new Error("O par de materiais não pertence a um perfil confirmado de Transformação.");
}
