import { getEnvironmentSpeedReduction } from "./execute-scene-environment";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import { movementEffectSourceAvailable } from "@/modules/power-uses/domain/movement-effect-session";
import type { CharacterDocument } from "@/lib/types/character";
import { getPowerEffectProfile } from "@/modules/powers";
import {
  applyEncounterEvent,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  projectEncounterGrabMovement,
  findEncounterGrabHold,
} from "@/modules/encounter-state/domain/grab-maneuver";
import {
  isParalyzedCondition,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";

export type ChargeMovementMode = "ground" | "flight";

// Deluxe Hero's Handbook, p. 11: printed distance ranks 0–30.
const feetByRank = [
  30, 60, 120, 250, 500, 900, 1800, 2640,
  ...[1, 2, 4, 8, 16, 30, 60, 120, 250, 500, 1000, 2000, 4000,
    8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000,
    2000000, 4000000].map((miles) => miles * 5280),
];

type MovementContext = Readonly<{
  session: SessionState;
  participantId: string;
  suppressions?: EncounterState["nullifySuppressions"];
}>;

export function listChargeMovementModes(
  character: Pick<CharacterDocument, "powers" | "assets">,
  context?: MovementContext,
) {
  const options: { mode: ChargeMovementMode; rank: number; label: string }[] = [
    { mode: "ground", rank: 0, label: "A pé" },
  ];
  const sizeSpeed = getSessionPersonalSizeProjection(context?.session, context?.participantId)?.speed ?? 0;
  const applySizeSpeed = () => options.map((option) => option.mode === "ground" && sizeSpeed !== 0
    ? { ...option, rank: option.rank + sizeSpeed } : option);
  const stored = context?.session.participants[context.participantId]?.movementEffects;
  if (context && stored !== undefined) {
    for (const effect of stored) {
      if ((effect.mode !== "ground" && effect.mode !== "flight") || effect.status !== "active" ||
        !movementEffectSourceAvailable(context.session, context.participantId, effect.powerId, context.suppressions)) continue;
      try {
        getCombatMovementFeet(effect.rank);
      } catch {
        continue;
      }
      const existing = options.find(({ mode }) => mode === effect.mode);
      if (!existing) options.push({ mode: effect.mode, rank: effect.rank, label: "Voo" });
      else if (effect.rank > existing.rank) existing.rank = effect.rank;
    }
    return applySizeSpeed();
  }

  // Old encounters did not track a start/stop state; preserve the prior observed capability.
  for (const power of character.powers) {
    const effectId = power.effects[0]?.id;
    const mode =
      effectId === "voo"
        ? "flight"
        : effectId === "velocidade"
          ? "ground"
          : undefined;
    if (
      !mode ||
      !effectId ||
      power.effects.length !== 1 ||
      power.modifiers.length !== 0 ||
      power.alternatives?.length ||
      power.primaryArrangementName !== undefined ||
      character.assets?.some((asset) =>
        asset.linkedPowerIds?.includes(power.id),
      )
    )
      continue;
    const effectOptions = power.effectOptions;
    if (
      effectOptions &&
      (Object.keys(effectOptions).some((key) => key !== effectId) ||
        Object.keys(effectOptions[effectId] ?? {}).some(
          (key) => key !== "rank",
        ))
    )
      continue;
    try {
      const effect = getPowerEffectProfile(power, effectId);
      if (
        effect.action !== "livre" ||
        effect.range !== "pessoal" ||
        effect.duration !== "sustentado" ||
        !Number.isSafeInteger(effect.rank) ||
        effect.rank < 1
      )
        continue;
      getCombatMovementFeet(effect.rank);
      const existing = options.findIndex((row) => row.mode === mode);
      if (existing < 0) options.push({ mode, rank: effect.rank, label: "Voo" });
      else if (effect.rank > options[existing].rank)
        options[existing].rank = effect.rank;
    } catch {
      // Unsupported movement powers cannot establish a legal charge path.
    }
  }
  return applySizeSpeed();
}

export function getGroundMovementRank(
  character?: Pick<CharacterDocument, "powers" | "assets">,
  context?: MovementContext,
): number {
  return character
    ? (listChargeMovementModes(character, context).find(({ mode }) => mode === "ground")?.rank ?? 0)
    : 0;
}

export function getCombatMovementFeet(rank: number, rankLoss = 0): number {
  const effectiveRank = rank - rankLoss;
  if (!Number.isSafeInteger(effectiveRank))
    throw new Error("A graduação de movimento é inválida.");
  if (effectiveRank < 0) return ([15, 6, 3, 1, 0] as const)[-effectiveRank - 1] ?? 0;
  const feet = feetByRank[effectiveRank] ??
    feetByRank[feetByRank.length - 1] * 2 ** (effectiveRank - 30);
  if (!Number.isSafeInteger(feet))
    throw new Error("A distância de movimento excede o mapa.");
  return feet;
}

// Handbook p. 246. Ground and simple flight are represented as planar
// trajectories; other media need map facts this encounter does not track.
export function prepareGroundCharge(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  targetId: string,
  destination: EncounterPosition,
  character?: Pick<CharacterDocument, "powers" | "assets">,
  mode: ChargeMovementMode = "ground",
) {
  const actor = encounter.participants[actorId];
  const target = encounter.participants[targetId];
  const from = actor?.position;
  const targetPosition = target?.position;
  if (
    !isValidEncounterPosition(from) ||
    !isValidEncounterPosition(targetPosition) ||
    !isValidEncounterPosition(destination)
  ) {
    throw new Error(
      "A Investida exige atacante, alvo e destino posicionados no mapa.",
    );
  }
  if (
    actor.ridingVehicleParticipantId ||
    (actor.vehicleAssetId && actor.vehicleControlMode !== "remote")
  ) {
    throw new Error("A Investida pessoal exige estar fora de um veículo.");
  }
  const movement = projectEncounterGrabMovement(encounter, session, actorId);
  if (findEncounterGrabHold(encounter, actorId))
    throw new Error("Solte o alvo antes de fazer uma Investida.");
  if (
    movement === "immobile" ||
    session.participants[actorId]?.conditions.some(
      ({ conditionId }) =>
        isProneCondition(conditionId) || isParalyzedCondition(conditionId),
    )
  ) {
    throw new Error("O atacante não pode se deslocar para uma Investida.");
  }

  // Exact comparison on the integer-foot map: the supported path is the
  // straight segment towards the target, never backward or beyond it.
  const dx = BigInt(destination.x) - BigInt(from.x);
  const dy = BigInt(destination.y) - BigInt(from.y);
  const tx = BigInt(targetPosition.x) - BigInt(from.x);
  const ty = BigInt(targetPosition.y) - BigInt(from.y);
  const dot = dx * tx + dy * ty;
  if (dx * ty !== dy * tx || dot <= BigInt(0) || dot > tx * tx + ty * ty) {
    throw new Error(
      "O destino da Investida deve avançar em linha reta em direção ao alvo.",
    );
  }
  const modes = character
    ? listChargeMovementModes(character, { session, participantId: actorId, suppressions: encounter.nullifySuppressions })
    : [{ mode: "ground", rank: 0 }];
  const selected = modes.find((option) => option.mode === mode);
  if (!selected)
    throw new Error("A ficha não autoriza este modo de Investida.");
  const environment = getEnvironmentSpeedReduction(encounter, session, from, destination);
  const effectiveMovementRank = selected.rank - environment - (movement === "hindered" ? 1 : 0);
  const maxFeet = BigInt(getCombatMovementFeet(effectiveMovementRank));
  if (dx * dx + dy * dy > maxFeet * maxFeet) {
    throw new Error(`A Investida ultrapassa o limite de ${maxFeet} pés.`);
  }
  if (
    isLineOfEffectBlocked(from, destination, encounter.lineOfEffectBlockers) ||
    isLineOfEffectBlocked(
      destination,
      targetPosition,
      encounter.lineOfEffectBlockers,
    )
  ) {
    throw new Error(
      "Um obstáculo bloqueia o trajeto ou o ataque da Investida.",
    );
  }

  return {
    encounter: applyEncounterEvent(
      encounter,
      {
        type: "set-position",
        participantId: actorId,
        position: destination,
      },
      session,
    ).state,
    mode,
    effectiveMovementRank,
    from: { ...from },
    to: { ...destination },
  };
}
