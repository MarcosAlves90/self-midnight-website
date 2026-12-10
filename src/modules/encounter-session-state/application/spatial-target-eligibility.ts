import type { SessionState } from "@/modules/session-state";
import { getActiveElongation } from "./active-elongation";
import type { AdvantageInstance } from "@/modules/advantages";
import type { CheckModifier } from "@/modules/check-resolution";
import {
  isEncounterPerceptionBlocked, isLineOfEffectBlocked, isValidEncounterPosition,
  type EncounterPosition, type EncounterState,
} from "@/modules/encounter-state";
import type { DirectAttackVisibility } from "@/modules/encounter-state/domain/types";
import { countModifierApplications, type Power, type PowerEffectProfile } from "@/modules/powers";
import { checkDirectDamageRange, checkRangedPathDistance } from "./check-direct-damage-range";
import { getPreciseAttackFocuses } from "@/modules/advantages/domain/combat-advantage-profile";
import { assessRicochetPath, type RicochetWaypoint } from "./assess-ricochet-path";
import { getDirectAttackVisibilityModifiers } from "./direct-attack-visibility";

export type SpatialAssessment =
  | "verified"
  | "awaiting-map"
  | "outside-range"
  | "unavailable";

export type DirectSpatialResult =
  | { status: "verified"; attackPenalty: 0 | -2 | -5; modifiers: readonly CheckModifier[] }
  | { status: "awaiting-map"; message: string; legacyFallback: boolean }
  | { status: "outside-range" | "unavailable"; message: string };

export function getDirectPowerRangeProfile(
  power: Power,
  profile: Pick<PowerEffectProfile, "effectId" | "rank"> & { range: "perto" | "distancia" },
) {
  const close = profile.range === "perto";
  const extra = countModifierApplications(power.modifiers, profile.effectId, close ? "alcance" : "alcance-estendido");
  const diminished = close ? 0 : countModifierApplications(power.modifiers, profile.effectId, "alcance-diminuido");
  return {
    range: close ? "close" as const : "ranged" as const,
    rank: profile.rank,
    ...(extra > 0 ? { rangeExtraRanks: extra } : {}),
    ...(diminished > 0 ? { diminishedRangeRanks: diminished } : {}),
  };
}

export function assessDirectSpatialTarget(
  state: EncounterState,
  actorId: string,
  targetId: string,
  profile: ReturnType<typeof getDirectPowerRangeProfile>,
  advantages: readonly AdvantageInstance[] | undefined,
  session?: SessionState,
): DirectSpatialResult {
  const actor = Object.hasOwn(state.participants, actorId) ? state.participants[actorId].position : undefined;
  const target = Object.hasOwn(state.participants, targetId) ? state.participants[targetId].position : undefined;
  const reach = session && profile.range === "close" ? getActiveElongation(state, session, actorId) : undefined;
  const range = checkDirectDamageRange(actor, target, reach ? { ...profile, closeReachFeet: reach.reachFeet } : profile);
  if (!range.eligible) {
    if (!isValidEncounterPosition(actor) || !isValidEncounterPosition(target)) {
      // Only wholly uncharted legacy encounters keep the manual/table path.
      // Missing a token in a real map is not a way around the known geometry.
      const hasMap = Object.values(state.participants).some(({ position }) => isValidEncounterPosition(position)) ||
        Boolean(state.lineOfEffectBlockers?.length || state.perceptionBlockers?.length || state.directAttackVisibility?.length);
      return { status: "awaiting-map", message: range.message, legacyFallback: !hasMap };
    }
    return { status: "outside-range", message: range.message };
  }
  try {
    return {
      status: "verified", attackPenalty: range.attackPenalty,
      modifiers: getDirectAttackVisibilityModifiers(state, actorId, targetId, profile.range, advantages),
    };
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    // Do not return private map records, coordinates, descriptors, or sensory causes.
    return { status: "unavailable", message: error.message };
  }
}

/** Project target eligibility without publishing spatial penalties or hidden map details. */
export function withDirectPowerTargets<T extends {
  powerId: string; effectId: string; rank: number; range: "close" | "ranged"; mountedVehicleAssetId?: string;
}>(
  attacks: readonly T[],
  targets: readonly { participantId: string }[],
  state: EncounterState,
  session: SessionState,
  actorId: string,
  character: { powers: readonly Power[]; advantages?: readonly AdvantageInstance[] },
) {
  const powers = new Map(character.powers.map((power) => [power.id, power]));
  return attacks.map((attack) => {
    // Mounted equipment uses a separate GM-adjudicated targeting path in the action drawer.
    const power = attack.mountedVehicleAssetId === undefined ? powers.get(attack.powerId) : undefined;
    const profile = power && getDirectPowerRangeProfile(power, {
      effectId: attack.effectId, rank: attack.rank, range: attack.range === "close" ? "perto" : "distancia",
    });
    return {
      ...attack,
      eligibleTargetIds: profile ? targets.flatMap(({ participantId }) =>
        assessDirectSpatialTarget(state, actorId, participantId, profile, character.advantages, session).status === "verified"
          ? [participantId] : [],
      ) : [],
    };
  });
}

export function assessRicochetSpatialTarget(
  state: EncounterState,
  actorId: string,
  targetId: string,
  profile: ReturnType<typeof getDirectPowerRangeProfile>,
  boughtBounces: number,
  waypoints: readonly RicochetWaypoint[],
  advantages: readonly AdvantageInstance[] | undefined,
): DirectSpatialResult {
  if (profile.range !== "ranged") return { status: "unavailable", message: "Ricochete exige Dano à distância." };
  const path = assessRicochetPath(state, actorId, targetId, boughtBounces, waypoints);
  if (path.status !== "verified") return path;
  // Measure the confirmed path for this map rather than borrowing direct range.
  const range = checkRangedPathDistance(path.distanceFeet, profile);
  if (!range.eligible) return { status: "outside-range", message: range.message };
  const actor = state.participants[actorId]?.position, target = state.participants[targetId]?.position;
  const direct = actor && target ? state.directAttackVisibility?.find((row) =>
    row.attackerId === actorId && row.targetId === targetId &&
    samePosition(actor, row.attackerPosition) && samePosition(target, row.targetPosition)) : undefined;
  // Cover has a new line of effect after a verified bounce; concealment is
  // not automatically removed. Surprise remains a GM ruling.
  const modifiers: CheckModifier[] = [];
  if (direct?.concealment && direct.concealment !== "none" &&
      !getPreciseAttackFocuses(advantages).has("ranged-concealment"))
    modifiers.push({ label: "Ocultação", value: direct.concealment === "partial" ? -2 : -5 });
  return { status: "verified", attackPenalty: range.attackPenalty, modifiers };
}

function samePosition(first: EncounterPosition, second: EncounterPosition): boolean {
  return first.x === second.x && first.y === second.y;
}

export function findAdjudicatedAreaCover(
  state: EncounterState, actorId: string, targetId: string, origin: EncounterPosition, position: EncounterPosition,
): DirectAttackVisibility["cover"] {
  // Pair declarations are directional and tied to their snapshots. Do not
  // borrow a caster-relative ruling when the burst originates elsewhere.
  const actor = Object.hasOwn(state.participants, actorId) ? state.participants[actorId].position : undefined;
  if (!isValidEncounterPosition(actor) || !samePosition(actor, origin)) return "none";
  return state.directAttackVisibility?.find((record) =>
    record.attackerId === actorId && record.targetId === targetId &&
    samePosition(record.attackerPosition, origin) && samePosition(record.targetPosition, position),
  )?.cover ?? "none";
}

export type AreaSpatialMode =
  | { kind: "dodge-area" }
  | { kind: "perception-cover" }
  | { kind: "perception-sense"; sense: string };

type AreaSpatialResult =
  | { status: "verified"; dodgeCoverBonus: 0 | 2 | 5 }
  | { status: "awaiting-map" | "outside-range" | "unavailable" };

export function assessAreaSpatialTarget(
  state: EncounterState,
  actorId: string,
  targetId: string,
  origin: EncounterPosition,
  withinFootprint: (target: EncounterPosition) => boolean,
  mode: AreaSpatialMode,
): AreaSpatialResult {
  const target = Object.hasOwn(state.participants, targetId) ? state.participants[targetId].position : undefined;
  if (!isValidEncounterPosition(origin) || !isValidEncounterPosition(target)) return { status: "awaiting-map" };
  if (!withinFootprint(target)) return { status: "outside-range" };
  if (mode.kind === "perception-sense") {
    return isEncounterPerceptionBlocked(state, targetId, mode.sense)
      ? { status: "unavailable" } : { status: "verified", dodgeCoverBonus: 0 };
  }
  const cover = findAdjudicatedAreaCover(state, actorId, targetId, origin, target);
  if (cover === "complete" || isLineOfEffectBlocked(origin, target, state.lineOfEffectBlockers)) {
    return { status: "unavailable" };
  }
  // Cover on a conventional area modifies the actual Dodge resistance.
  // Perception range has no Dodge resistance (Handbook pp. 191–192, 245).
  return {
    status: "verified",
    dodgeCoverBonus: mode.kind === "dodge-area" ? cover === "heavy" ? 5 : cover === "partial" ? 2 : 0 : 0,
  };
}

// Unlike an Area effect at Perception range, Perception as the shape does
// not need a geometric target position. The witness is on the target side.
export function assessPerceptionShapeTarget(
  state: EncounterState,
  targetId: string,
  sense: string,
  targetCanPerceiveOrigin: boolean,
): { status: "verified"; dodge: "negates" } | { status: "unavailable" } {
  if (!Object.hasOwn(state.participants, targetId) || !targetCanPerceiveOrigin ||
      isEncounterPerceptionBlocked(state, targetId, sense)) return { status: "unavailable" };
  return { status: "verified", dodge: "negates" };
}
