import type { EncounterState } from "./types";

/** Props remain targetable on the map but never occupy a combat turn. */
export function canTakeInitiativeTurn(state: EncounterState, id: string): boolean {
  return Object.hasOwn(state.participants, id) && state.participants[id].kind !== "object" &&
    state.participants[id].sceneOnly !== true;
}

export function isSceneSummonReady(state: EncounterState, id: string, round = state.round): boolean {
  const pending = state.pendingSceneSummonsById;
  if (!pending || !Object.hasOwn(pending, id)) return true;
  return Number.isSafeInteger(pending[id]) && round > pending[id];
}

export function nextReadySceneParticipant(
  state: EncounterState, activeIndex: number, allowed?: ReadonlySet<string>,
): { id: string; wrapsRound: boolean } {
  const next = state.initiativeOrder.slice(activeIndex + 1)
    .find((id) => canTakeInitiativeTurn(state, id) && (!allowed || allowed.has(id)) && isSceneSummonReady(state, id));
  if (next) return { id: next, wrapsRound: false };
  const wrapped = state.initiativeOrder.find((id) => canTakeInitiativeTurn(state, id) && isSceneSummonReady(state, id, state.round + 1));
  if (!wrapped) throw new Error("Nenhum participante está pronto para agir.");
  return { id: wrapped, wrapsRound: true };
}

export function pruneSceneSummonReadiness(state: EncounterState) {
  if (!state.pendingSceneSummonsById) return;
  const pending = Object.entries(state.pendingSceneSummonsById)
    .filter(([id, round]) => round >= state.round && Object.hasOwn(state.participants, id));
  if (pending.length) state.pendingSceneSummonsById = Object.fromEntries(pending);
  else delete state.pendingSceneSummonsById;
}
