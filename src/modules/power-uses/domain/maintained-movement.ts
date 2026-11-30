import { countModifierApplications, getPowerEffectProfile, type Power } from "../../powers";
import { INCREASED_DURATION_MODIFIER_ID } from "./attack-concentration-profile";

const MODES = { velocidade: "ground", voo: "flight", escavacao: "burrow", natacao: "swim", alongamento: "reach", movimento: "water-walk" } as const;
type MaintainedMovementEffectId = keyof typeof MODES;
export type MaintainedMovementMode = (typeof MODES)[MaintainedMovementEffectId];
const isMovementEffect = (id: string | undefined): id is MaintainedMovementEffectId =>
  id !== undefined && Object.hasOwn(MODES, id);
export type MovementEffectDuration = "sustentado" | "continuo" | "permanente";
export type MovementEffectOperation = "activate" | "maintain" | "end";

export interface MaintainedMovement {
  powerId: string;
  effectId: MaintainedMovementEffectId;
  duration: MovementEffectDuration;
  mode: MaintainedMovementMode;
  label: string;
  rank: number;
  status: "inactive" | "active" | "interrupted" | "lapsed";
  maintainedRound?: number;
}

const MOVEMENT_MODIFIERS = new Set([INCREASED_DURATION_MODIFIER_ID, "permanente"]);

/** Personal planar movement profiles. Deluxe pp. 147, 151, 161, 180, 183, 193, 200. */
export function createMaintainedMovementOptions(powers: readonly Power[]): readonly MaintainedMovement[] {
  return powers.flatMap((power): MaintainedMovement[] => {
    const effectId = power.effects[0]?.id;
    if (!isMovementEffect(effectId) || power.effects.length !== 1 ||
      power.alternatives?.length || power.primaryArrangementName !== undefined ||
      power.modifiers.some((modifier) => !MOVEMENT_MODIFIERS.has(modifier.modifierId))) return [];
    let profile;
    try {
      profile = getPowerEffectProfile(power, effectId);
    } catch {
      return [];
    }
    if (profile.effect.duration !== "sustentado" || profile.range !== "pessoal" ||
      !Number.isSafeInteger(profile.rank) || profile.rank < 1) return [];
    if (effectId === "movimento") {
      const options = power.effectOptions?.movimento;
      const selections = options?.selections;
      // Basic Water-Walking only: do not infer a Movement option from a title
      // or silently grant other variants bought on the same power.
      if (power.modifiers.length ||
        Object.keys(power.effectOptions ?? {}).some((id) => id !== effectId) ||
        Object.keys(options ?? {}).some((key) => key !== "rank" && key !== "selections") ||
        !selections || typeof selections !== "object" || Array.isArray(selections) ||
        Object.keys(selections).length !== 1 || !Object.hasOwn(selections, "andar-agua") ||
        (profile.rank !== 1 && profile.rank !== 2) || (selections as Record<string, unknown>)["andar-agua"] !== profile.rank) return [];
    }
    const increase = countModifierApplications(power.modifiers, effectId, INCREASED_DURATION_MODIFIER_ID);
    const permanent = countModifierApplications(power.modifiers, effectId, "permanente");
    if (effectId === "alongamento" && (power.modifiers.length || Object.entries(power.effectOptions ?? {})
      .some(([id, options]) => id !== effectId || Object.keys(options ?? {}).some((key) => key !== "rank")))) return [];
    if (increase > 1 || permanent > 1 || (permanent && !increase)) return [];
    const duration = permanent ? "permanente" : increase ? "continuo" : "sustentado";
    if ((profile.duration !== "sustentado" && profile.duration !== duration) ||
      (profile.action !== "livre" && !(duration === "permanente" && profile.action === "nenhuma"))) return [];
    return [{
      powerId: power.id, effectId, duration, rank: profile.rank, label: power.name || profile.effect.name,
      mode: MODES[effectId], status: permanent ? "active" : "inactive",
    }];
  });
}

export function isPermanentMovementPower(power: Power, effectId: string): boolean {
  if (!isMovementEffect(effectId)) return false;
  return countModifierApplications(power.modifiers, effectId, INCREASED_DURATION_MODIFIER_ID) === 1 &&
    countModifierApplications(power.modifiers, effectId, "permanente") === 1 &&
    getPowerEffectProfile(power, effectId).effect.duration === "sustentado";
}

function clearMovementRound(
  effect: MaintainedMovement,
  status: MaintainedMovement["status"],
): MaintainedMovement {
  const next = { ...effect, status };
  delete next.maintainedRound;
  return next;
}

export function applyMovementEffectOperation(
  effect: MaintainedMovement,
  operation: MovementEffectOperation,
  round: number,
  canAct: boolean,
  sourceAvailable: boolean,
): MaintainedMovement {
  if (effect.duration === "permanente")
    throw new Error("Este poder é permanente e não tem comando de ativação ou desligamento.");
  if (!canAct) throw new Error("O participante não pode executar a ação livre.");
  if (!sourceAvailable) throw new Error("A fonte deste poder de movimento está indisponível.");
  if (operation === "end") {
    if (effect.status !== "active") throw new Error("O poder de movimento não está ativo.");
    return clearMovementRound(effect, "inactive");
  }
  if (operation === "maintain") {
    if (effect.duration !== "sustentado" || effect.status !== "active")
      throw new Error("Apenas um poder de movimento sustentado ativo precisa de manutenção.");
    if (effect.maintainedRound === round) return effect;
  } else if (effect.status === "active") {
    throw new Error("O poder de movimento já está ativo.");
  }
  return effect.duration === "sustentado"
    ? { ...effect, status: "active", maintainedRound: round }
    : clearMovementRound(effect, "active");
}

/** Losing a source ends a toggled effect; passive recovery does not reactivate an ended toggle. */
export function reconcileMovementEffect(
  effect: MaintainedMovement,
  options: Readonly<{ sourceAvailable: boolean; canSustain: boolean; completedOwnRound?: number; currentRound?: number; startingOwnTurn?: boolean }>,
): MaintainedMovement {
  if (effect.status === "active" &&
    (!options.sourceAvailable || (effect.duration === "sustentado" && !options.canSustain))) {
    return clearMovementRound(effect, "interrupted");
  }
  if (effect.duration === "permanente" && effect.status === "interrupted" &&
    options.sourceAvailable && options.startingOwnTurn) {
    return clearMovementRound(effect, "active");
  }
  if (effect.duration === "sustentado" && effect.status === "active" &&
    ((options.completedOwnRound !== undefined && effect.maintainedRound !== options.completedOwnRound) ||
      (options.currentRound !== undefined && effect.maintainedRound !== undefined &&
        options.currentRound > effect.maintainedRound + 1))) {
    return clearMovementRound(effect, "lapsed");
  }
  return effect;
}

export function interruptMaintainedMovement(effect: MaintainedMovement): MaintainedMovement {
  return effect.status === "active" ? clearMovementRound(effect, "interrupted") : effect;
}
