import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { NextResponse } from "next/server";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { captureEncounterArchiveOutcome } from "@/lib/encounter-archive/storage";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed, InterposePendingError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { applyFortuneCommand, canExecuteFortuneCommand, canLoadFortuneOptions, parseFortuneCommand, projectFortuneOptions } from "@/modules/hero-point-uses/domain/fortune-command";
import { EncounterRouteHttpError, mapStoredEncounter, serializeEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";

async function loadSheet(
  db: FirebaseFirestore.Firestore,
  transaction: FirebaseFirestore.Transaction,
  state: import("@/modules/encounter-state").EncounterState,
  actorId: string,
) {
  const participant = Object.hasOwn(state.participants, actorId) ? state.participants[actorId] : undefined;
  const ownerId = participant && getEncounterParticipantUserId(participant);
  if (!ownerId || !participant?.characterId) throw new EncounterRouteHttpError(409, "Ficha vinculada não encontrada.");
  const sheet = await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(participant.characterId));
  if (!sheet.exists) throw new EncounterRouteHttpError(409, "Ficha vinculada não encontrada.");
  return mapFirestoreToCharacter(sheet.id, sheet.data()!);
}

export async function GET(request: Request, { params }: { params: Promise<{ encounterId: string }> }) {
  const user = await verifyRequest(request);
  if (!user) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });
  const actorId = new URL(request.url).searchParams.get("actorId");
  if (!actorId || actorId.length > 250) return NextResponse.json({ message: "Escolha um combatente." }, { status: 400 });
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const options = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, transaction, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const stored = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      const isGm = canManageEncounter(stored, user.uid, user.isAdministrator);
      if (!canLoadFortuneOptions(stored.state, actorId, user.uid, isGm))
        throw new EncounterRouteHttpError(403, "Vantagens da ficha não disponíveis.");
      if (stored.status !== "active" || !stored.session || !stored.state.started)
        throw new EncounterRouteHttpError(409, "O encontro ainda não está em andamento.");
      const actor = await loadSheet(db, transaction, stored.state, actorId);
      return projectFortuneOptions(stored.state, stored.session, stored.version, actorId, actor, isGm);
    });
    return NextResponse.json({ options });
  } catch (error) {
    if (error instanceof EncounterRouteHttpError)
      return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("[EncounterAPI] Fortune options failed", error);
    return NextResponse.json({ message: "Não foi possível carregar as vantagens." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ encounterId: string }> }) {
  const user = await verifyRequest(request);
  if (!user) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });
  let command;
  try {
    command = parseFortuneCommand(await request.json());
  } catch (error) {
    return NextResponse.json({ message: error instanceof Error ? error.message : "Comando inválido." }, { status: 400 });
  }
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const current = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, transaction, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const stored = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      if (!canExecuteFortuneCommand(stored.state, command, user.uid, canManageEncounter(stored, user.uid, user.isAdministrator))) {
        throw new EncounterRouteHttpError(403, "Somente o titular ou o mestre autorizado pode usar esta vantagem.");
      }
      if (stored.status !== "active" || !stored.session || stored.version !== command.expectedVersion)
        throw new EncounterRouteHttpError(409, "O encontro mudou; recarregue antes de usar a vantagem.");
      assertEncounterMutationAllowed(stored.state);
      await assertAccountsNotUnderErasure(db, stored.participantUserIds, transaction);
      const audit = await prepareCombatAudit(transaction, ref, stored, snapshot.data() ?? {}, user,
        command.type, request, command, (status, message) => new EncounterRouteHttpError(status, message));
      const actor = command.type === "end-fortune-scene" ? undefined :
        await loadSheet(db, transaction, stored.state, command.actorId);
      let result;
      try {
        result = applyFortuneCommand(stored.state, stored.session, command, actor);
      } catch (error) {
        throw new EncounterRouteHttpError(409, error instanceof Error ? error.message : "Vantagem indisponível.");
      }
      const changed = { state: result.encounter, session: result.session, version: stored.version + 1, updatedAt: new Date() };
      const next = { ...stored, ...changed };
      await captureEncounterArchiveOutcome(db, transaction, stored, next, user.uid, command.type);
      audit.record(changed);
      transaction.update(ref, changed);
      return next;
    });
    return NextResponse.json({ encounter: serializeEncounter(current) });
  } catch (error) {
    if (error instanceof InterposePendingError)
      return NextResponse.json({ message: error.message }, { status: 409 });
    if (error instanceof EncounterRouteHttpError)
      return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("[EncounterAPI] Fortune command failed", error);
    return NextResponse.json({ message: "Não foi possível usar a vantagem." }, { status: 500 });
  }
}
