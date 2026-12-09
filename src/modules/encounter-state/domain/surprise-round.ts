import type { SessionState } from "../../session-state";
import {
  assertSessionActionAllowed,
  SessionActionRestrictionError,
} from "../../session-state/domain/session-action-restriction";
import { projectEncounterGrabMovement } from "./grab-maneuver";
import type { EncounterAwarenessChoice, EncounterState } from "./types";

const senses = new Set([
  "vision",
  "hearing",
  "smell",
  "touch",
  "radio",
  "mental",
  "other",
]);

export function parseEncounterAwareness(
  input: unknown,
): EncounterAwarenessChoice[] {
  if (!Array.isArray(input) || input.length > 100) {
    throw new Error("Seleção de surpresa inválida.");
  }
  const ids = new Set<string>();
  return input.map((item: unknown) => {
    if (typeof item !== "object" || item === null || Array.isArray(item))
      throw new Error("Participante da surpresa inválido.");
    const { participantId, status, sense } = item as Record<string, unknown>;
    if (
      Object.keys(item).some(
        (key) => !["participantId", "status", "sense"].includes(key),
      ) ||
      typeof participantId !== "string" ||
      participantId.length === 0 ||
      participantId.length > 128 ||
      ids.has(participantId) ||
      (status !== "ready" && status !== "warned" && status !== "surprised") ||
      (sense !== undefined &&
        (typeof sense !== "string" || !senses.has(sense))) ||
      (status === "warned" && sense === undefined) ||
      (status === "surprised" && sense !== undefined)
    )
      throw new Error(
        "Participante, sentido ou resultado de surpresa inválido.",
      );
    ids.add(participantId);
    return {
      participantId,
      status,
      ...(sense === undefined
        ? {}
        : { sense: sense as EncounterAwarenessChoice["sense"] }),
    };
  });
}

/** Deluxe Hero's Handbook pp. 141, 177, 235; rolls and sensory evidence are adjudicated by the GM. */
export function resolveEncounterSurprise(
  state: EncounterState,
  input: unknown,
) {
  if (input === undefined) return undefined;
  const choices = parseEncounterAwareness(input);
  const combatants = state.initiativeOrder.filter(
    (id) => state.participants[id]?.kind !== "object" && state.participants[id]?.sceneOnly !== true,
  );
  const combatantIds = new Set(combatants);
  if (
    choices.length !== combatants.length ||
    choices.some((row) => !combatantIds.has(row.participantId))
  ) {
    throw new Error("Confirme a surpresa de todos os combatentes atuais.");
  }
  const surprisedIds = choices
    .filter((row) => row.status === "surprised")
    .map((row) => row.participantId);
  const ready = new Set(
    choices
      .filter((row) => row.status === "ready")
      .map((row) => row.participantId),
  );
  // With nobody surprised, or no one able to take a turn, skip an empty opening round.
  if (surprisedIds.length === 0 || ready.size === 0) return undefined;
  return { surprisedIds, actingIds: combatants.filter((id) => ready.has(id)) };
}

/** Never replace the only usable opening allowance with forbidden movement. */
export function assertOpeningMovementAllowed(
  state: EncounterState,
  session: SessionState | undefined,
  participantId: string,
): void {
  assertSessionActionAllowed(session, participantId, "move", "physical");
  if (
    session &&
    projectEncounterGrabMovement(state, session, participantId) === "immobile"
  ) {
    throw new SessionActionRestrictionError(
      "Participante imobilizado não pode trocar por movimento.",
    );
  }
}

export function canUseOpeningMovement(
  state: EncounterState,
  session: SessionState | undefined,
  participantId: string,
): boolean {
  try {
    assertOpeningMovementAllowed(state, session, participantId);
    return true;
  } catch (error) {
    if (error instanceof SessionActionRestrictionError) return false;
    throw error;
  }
}
