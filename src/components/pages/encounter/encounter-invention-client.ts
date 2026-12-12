import { getClientAuth } from "@/lib/firebase-auth";
import type { InventionCommand } from "@/modules/encounter-session-state/application/invention-command";
import type {
  InventionOptions,
  InventionView,
} from "@/modules/encounter-session-state/application/invention-response";

export type InventionResponse = {
  invention: InventionView | null;
  options?: InventionOptions;
  presentationD20?: number;
};
type Request = { actorId: string; includeOptions: boolean } | InventionCommand;

export async function requestEncounterInvention(
  encounterId: string,
  operation: Request,
): Promise<InventionResponse> {
  const token = await getClientAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Usuário não autenticado.");
  const base = `/api/encounters/${encodeURIComponent(encounterId)}/inventions`;
  const write = "action" in operation;
  const query = write
    ? ""
    : "?" +
      new URLSearchParams({
        actorId: operation.actorId,
        ...(operation.includeOptions ? { options: "1" } : {}),
      });
  const response = await fetch(base + query, {
    method: write ? "POST" : "GET",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(write ? { "Content-Type": "application/json" } : {}),
    },
    ...(write ? { body: JSON.stringify(operation) } : {}),
  });
  const body = (await response.json()) as InventionResponse & {
    message?: string;
  };
  if (!response.ok)
    throw new Error(body.message || "Não foi possível consultar o projeto.");
  if (body.invention === undefined)
    throw new Error("Resposta de projeto inválida.");
  return body;
}
