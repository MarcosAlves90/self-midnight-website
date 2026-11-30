import { hasEnvironmentalAirRestriction } from "@/modules/session-state/domain/air-restriction";
import { getMoribundFortitudeModifiers, hasDiehardAdvantage } from "../../combat-consequences";
import type { CharacterSavingThrowCharacter } from "../../combat-resolution/domain/types";
import type { CheckModifier } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import { settleRoundMoribundFortitude } from "../domain/advance-encounter-turn";

export async function resolveRoundMoribund(input: {
  previous: EncounterState;
  next: EncounterState;
  previousSession: SessionState;
  nextSession: SessionState;
  loadCharacter: (
    participantId: string,
  ) => Promise<CharacterSavingThrowCharacter | null>;
  roll?: (participantId: string) => number;
}): Promise<SessionState> {
  if (input.next.round <= input.previous.round) return input.nextSession;

  const participants = input.next.initiativeOrder.filter((id) => {
    const previous = input.previousSession.participants[id]?.conditions.find(
      (condition) => condition.conditionId === "moribundo",
    );
    const current = input.nextSession.participants[id];
    return (
      Boolean(input.next.participants[id]?.characterId) &&
      current?.kind !== "object" &&
      current?.noStamina !== true &&
      previous !== undefined &&
      current?.conditions.find(
        (condition) => condition.conditionId === "moribundo",
      )?.id === previous.id &&
      !current?.conditions.some((condition) => condition.conditionId === "morto")
    );
  });
  const automaticStabilization = new Set<string>();
  const entries = await Promise.all(
    participants.map(async (participantId) => {
      const character = await input.loadCharacter(participantId);
      if (!character) return null;
      if (hasDiehardAdvantage(character) && !hasEnvironmentalAirRestriction(input.nextSession, participantId)) {
        automaticStabilization.add(participantId);
        return null;
      }
      const modifiers = getMoribundFortitudeModifiers(
        input.nextSession, participantId, character,
      );
      return modifiers === undefined ? null : [participantId, modifiers] as const;
    }),
  );
  const scheduled = Object.fromEntries<readonly CheckModifier[]>(
    entries.filter((entry) => entry !== null),
  );
  return settleRoundMoribundFortitude(
    input.previous,
    input.next,
    input.previousSession,
    input.nextSession,
    scheduled,
    input.roll,
    automaticStabilization,
  ).session;
}
