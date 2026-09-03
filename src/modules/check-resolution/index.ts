export {
  resolveCheck,
  resolveComparativeCheck,
  resolveOpposedCheck,
  resolveRoutineOpposedCheck,
} from "./domain/resolve-check";
export { rollCheck } from "./application/roll-check";
export type {
  CheckKind,
  CheckModifier,
  CheckRequest,
  CheckTarget,
  ComparativeCheckRequest,
  ComparativeCheckResolution,
  ComparativeCheckSideRequest,
  ComparativeCheckTieBreak,
  NaturalResult,
  OpposedCheckRequest,
  OpposedCheckResolution,
  OpposedCheckSideRequest,
  OpposedCheckTieBreak,
  ResolutionResult,
  RoutineOpposedCheckRequest,
  RoutineOpposedCheckResolution,
  RoutineOpposedSideResolution,
} from "./domain/types";
export type { D20Roller } from "./application/roll-check";
