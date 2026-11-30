import { getClientAuth } from "@/lib/firebase-auth";
import type { AssessmentCommand } from "@/modules/encounter-session-state/application/assessment-command";
import type { AssessmentView } from "@/modules/encounter-session-state/application/assessment-response";

export async function requestEncounterAssessment(
  encounterId: string,
  operation: { actorId: string } | AssessmentCommand,
): Promise<AssessmentView | null> {
  const token = await getClientAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Usuário não autenticado.");
  const path = `/api/encounters/${encodeURIComponent(encounterId)}/assessments`;
  const write = "action" in operation;
  const response = await fetch(
    write
      ? path
      : `${path}?${new URLSearchParams({ actorId: operation.actorId })}`,
    {
      method: write ? "POST" : "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(write ? { "Content-Type": "application/json" } : {}),
      },
      ...(write ? { body: JSON.stringify(operation) } : {}),
    },
  );
  const body = (await response.json()) as {
    assessment?: AssessmentView | null;
    message?: string;
  };
  if (!response.ok)
    throw new Error(body.message || "Não foi possível consultar a Avaliação.");
  if (body.assessment === undefined)
    throw new Error("Resposta de Avaliação inválida.");
  return body.assessment;
}
