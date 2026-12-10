import { verifyIdToken } from "@/lib/firebaseAdmin";
import type { EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export class EncounterRouteHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function verifyRequest(request: Request) {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token) return null;

  try {
    const decoded = await verifyIdToken(token);
    return { uid: decoded.uid, isAdministrator: decoded.admin === true };
  } catch {
    return null;
  }
}

export function mapStoredEncounter(
  id: string,
  data: FirebaseFirestore.DocumentData,
): EncounterDocument {
  return {
    id,
    adminId: String(data.adminId ?? ""),
    title: String(data.title ?? "Encontro"),
    participantUserIds: Array.isArray(data.participantUserIds)
      ? data.participantUserIds.filter(
          (value: unknown): value is string => typeof value === "string",
        )
      : [],
    ...(data.tabletop === true ? { tabletop: true as const } : {}),
    ...(data.tabletop === true && data.hiddenFromOtherAdmins === true ? { hiddenFromOtherAdmins: true as const } : {}),
    state: data.state as EncounterState,
    ...(data.session === undefined
      ? {}
      : { session: data.session as SessionState }),
    status: data.status === "ended" ? "ended" : "active",
    version: Number(data.version ?? 1),
    createdAt: data.createdAt?.toDate?.() ?? new Date(),
    updatedAt: data.updatedAt?.toDate?.() ?? new Date(),
  };
}

export function serializeEncounter(document: EncounterDocument) {
  return {
    ...document,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

export function isEncounterReferee(current: EncounterDocument, userId: string, isSiteAdministrator: boolean): boolean {
  return current.tabletop === true ? isSiteAdministrator : current.adminId === userId;
}

export function assertAdministrator(
  current: EncounterDocument,
  userId: string,
  action = "registrar complicações",
  isSiteAdministrator = false,
): asserts current is EncounterDocument & { session: SessionState } {
  if (!isEncounterReferee(current, userId, isSiteAdministrator)) {
    throw new EncounterRouteHttpError(
      403,
      `Somente o administrador do encontro pode ${action}`,
    );
  }
  if (current.status !== "active") {
    throw new EncounterRouteHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterRouteHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
}
