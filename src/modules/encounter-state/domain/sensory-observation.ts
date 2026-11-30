import { isValidEncounterPosition } from "./area-geometry";
import type { EncounterPosition } from "./types";

export const SENSE_TYPES = ["visual", "auditory", "olfactory", "tactile", "radio", "mental", "special"] as const;

export type SenseType = (typeof SENSE_TYPES)[number];

export interface EncounterSense {
  readonly id: string;
  readonly type: SenseType;
  readonly accurate: boolean;
  readonly acute: boolean;
  readonly penetratesObstacles: boolean;
  readonly countersConcealment: boolean;
  readonly countersIllusion?: true;
}

/** Handbook p. 178: normal hearing detects details but cannot pinpoint. */
export const NORMAL_RANGED_SENSES: readonly EncounterSense[] = [
  { id: "normal-sight", type: "visual", accurate: true, acute: true, penetratesObstacles: false, countersConcealment: false },
  { id: "normal-hearing", type: "auditory", accurate: false, acute: true, penetratesObstacles: false, countersConcealment: false },
];

export type SensoryConcealment =
  | { readonly by: "sense"; readonly id: string; readonly level: "partial" | "total" }
  | { readonly by: "type"; readonly type: SenseType; readonly level: "partial" | "total" };

export type SensoryPath = "clear" | "obscured" | "unknown";

export interface RemoteObservation {
  readonly rank: number;
  readonly types: readonly SenseType[];
  readonly origin: EncounterPosition;
}

/** Handbook pp. 11, 175: Remote Sensing rank 1 uses distance rank 1. */
const REMOTE_DISTANCE_FEET = [
  60, 120, 250, 500, 900, 1800, 2640, 5280, 10560, 21120, 42240, 84480,
  158400, 316800, 633600, 1320000, 2640000, 5280000,
] as const;

export function selectObservationOrigin(
  location: EncounterPosition | undefined,
  senseType: SenseType,
  remote?: RemoteObservation,
): EncounterPosition | undefined {
  if (!location || !isValidEncounterPosition(location)) return;
  if (!remote) return location;
  const max = REMOTE_DISTANCE_FEET[remote.rank - 1];
  if (
    !Number.isSafeInteger(remote.rank) || max === undefined ||
    !isValidEncounterPosition(remote.origin)
  ) return;
  const dx = BigInt(remote.origin.x) - BigInt(location.x);
  const dy = BigInt(remote.origin.y) - BigInt(location.y);
  const range = BigInt(max);
  if (dx * dx + dy * dy > range * range) return;
  // The purchased remote types are displaced; the application must not
  // silently fall back to a second local copy of a displaced sense (p. 175).
  return remote.types.includes(senseType) ? remote.origin : undefined;
}

export type ObservationResolution =
  | { readonly state: "unconfirmed" | "concealed" }
  | { readonly state: "detected"; readonly acute: boolean }
  | { readonly state: "pinpointed"; readonly acute: boolean; readonly partialConcealment: boolean };

/**
 * Handbook pp. 153, 176–178, 244–245. Evaluates a sensory path already
 * confirmed by the GM; it never reveals whether there is a real target.
 * The consuming effect must separately enforce resistance and line of effect.
 */
export function evaluateSensoryPath(
  sense: EncounterSense,
  path: SensoryPath,
  obscuringEffects: readonly SensoryConcealment[],
): ObservationResolution {
  if (path === "unknown") return { state: "unconfirmed" };
  if (path === "obscured" && !sense.penetratesObstacles) return { state: "concealed" };

  const relevant = sense.countersConcealment ? [] : obscuringEffects.filter(
    (effect) => effect.by === "type" ? effect.type === sense.type : effect.id === sense.id,
  );
  if (relevant.some((effect) => effect.level === "total")) return { state: "concealed" };
  if (!sense.accurate) return { state: "detected", acute: sense.acute };
  return { state: "pinpointed", acute: sense.acute, partialConcealment: relevant.length > 0 };
}
