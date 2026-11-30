import type {
  EncounterAwarenessChoice,
  EncounterState,
} from "../../encounter-state/domain/types";
import { resolveEncounterSurprise } from "../../encounter-state/domain/surprise-round";
import { applySessionEvent, type SessionState } from "../../session-state";

export function applyOpeningSurprise(
  encounter: EncounterState,
  session: SessionState | undefined,
  choices: readonly EncounterAwarenessChoice[] | undefined,
): SessionState | undefined {
  if (!encounter.surpriseRound) return undefined;
  if (!session)
    throw new Error("A surpresa exige um encontro com estado de combate.");
  const surprise = resolveEncounterSurprise(encounter, choices);
  if (!surprise)
    throw new Error("A rodada de surpresa não corresponde aos participantes.");
  let result = session;
  for (const participantId of surprise.surprisedIds) {
    if (!session.participants[participantId])
      throw new Error("Estado de combate do participante não encontrado.");
    const avoidsVulnerability =
      encounter.participants[participantId]?.canAvoidSurpriseVulnerability ===
      true;
    result = applySessionEvent(result, {
      type: "apply-condition",
      condition: {
        id: `opening-surprise:${encodeURIComponent(participantId)}`,
        participantId,
        conditionId: avoidsVulnerability ? "stunned" : "surprised",
        label: avoidsVulnerability ? "Atordoado pela surpresa" : "Surpreendido",
        components: avoidsVulnerability
          ? ["stunned"]
          : ["stunned", "vulnerable"],
        source: "opening-surprise",
        duration: { kind: "rounds", remaining: 1 },
      },
    }).state;
  }
  return result;
}
