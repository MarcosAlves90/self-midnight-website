import { getClientAuth } from "@/lib/firebase-auth";
import type { InformationCommand, InformationResponse } from "@/modules/encounter-session-state/application/information-opportunity-command";

export async function requestEncounterInformation(
  encounterId: string, command: InformationCommand,
): Promise<InformationResponse> {
  const token = await getClientAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Usuário não autenticado.");
  const response = await fetch(`/api/encounters/${encodeURIComponent(encounterId)}/information-opportunities`, {
    method: "POST", cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  const body = await response.json() as InformationResponse & { message?: string };
  if (!response.ok) throw new Error(body.message || "Não foi possível resolver a consulta.");
  if (!body.result || !Number.isSafeInteger(body.encounterVersion)) throw new Error("Resposta de consulta inválida.");
  return body;
}
