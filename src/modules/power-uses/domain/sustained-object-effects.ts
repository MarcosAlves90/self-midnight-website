import type { InanimateObjectMaterial } from "@/modules/session-state/domain/types";
import { INANIMATE_OBJECT_MATERIALS } from "@/modules/session-state/domain/inanimate-object";

interface SustainedObjectEffectBase {
  actorId: string;
  powerId: string;
  objectId: string;
  maintainedRound: number;
}

export type SustainedObjectEffect = SustainedObjectEffectBase & (
  | { kind: "created"; volumeRank: number; effectToughness: number }
  | { kind: "transformed"; originalMaterial: InanimateObjectMaterial; material: InanimateObjectMaterial }
);

function assertRound(round: number) {
  if (!Number.isSafeInteger(round) || round < 1) throw new Error("Rodada de manutenção inválida.");
}

function assertEffect(effect: SustainedObjectEffect) {
  if ([effect.actorId, effect.powerId, effect.objectId].some((id) => typeof id !== "string" || !id.trim()))
    throw new Error("O efeito de objeto precisa de autor, fonte e alvo.");
  assertRound(effect.maintainedRound);
  if (effect.kind === "created") {
    if (!Number.isSafeInteger(effect.effectToughness) || effect.effectToughness < 1 ||
      !Number.isSafeInteger(effect.volumeRank) || effect.volumeRank > effect.effectToughness)
      throw new Error("Volume ou Resistência de Criar inválidos.");
  } else if (effect.kind !== "transformed" ||
    !INANIMATE_OBJECT_MATERIALS.includes(effect.originalMaterial) ||
    !INANIMATE_OBJECT_MATERIALS.includes(effect.material) || effect.originalMaterial === effect.material) {
    throw new Error("Transformação requer dois materiais distintos e permitidos.");
  }
}

/** The initial standard action covers upkeep in that same round. */
export function addSustainedObjectEffect(
  effects: readonly SustainedObjectEffect[], effect: SustainedObjectEffect,
): readonly SustainedObjectEffect[] {
  assertEffect(effect);
  if (effects.some(({ objectId }) => objectId === effect.objectId))
    throw new Error("O objeto já tem um efeito sustentado; não empilhe projeções.");
  return [...effects, { ...effect }];
}

export function maintainSustainedObjectEffect(
  effects: readonly SustainedObjectEffect[], actorId: string, objectId: string, round: number,
  sourceReady: (effect: SustainedObjectEffect) => boolean,
): readonly SustainedObjectEffect[] {
  assertRound(round);
  const target = effects.find((effect) => effect.actorId === actorId && effect.objectId === objectId);
  if (!target || !sourceReady(target)) throw new Error("O autor ou a fonte sustentada não está disponível.");
  if (target.maintainedRound === round) return effects;
  if (target.maintainedRound > round || round > target.maintainedRound + 1)
    throw new Error("O efeito já expirou ou a rodada mudou.");
  return effects.map((effect) => effect === target ? { ...effect, maintainedRound: round } : effect);
}

export function reconcileSustainedObjectEffects(
  effects: readonly SustainedObjectEffect[],
  facts: Readonly<{
    round: number;
    completedOwnTurn?: { participantId: string; round: number };
    sourceReady: (effect: SustainedObjectEffect) => boolean;
  }>,
): { active: readonly SustainedObjectEffect[]; expired: readonly SustainedObjectEffect[] } {
  assertRound(facts.round);
  if (facts.completedOwnTurn) assertRound(facts.completedOwnTurn.round);
  const expired = effects.filter((effect) =>
    !facts.sourceReady(effect) || facts.round > effect.maintainedRound + 1 ||
    (facts.completedOwnTurn?.participantId === effect.actorId &&
      facts.completedOwnTurn.round > effect.maintainedRound));
  return { active: expired.length ? effects.filter((effect) => !expired.includes(effect)) : effects, expired };
}
