import { allowsPrivateTableAccess } from "../../private-table-access";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { listBasicObjectPowerOptions } from "@/modules/encounter-session-state/application/object-power-profile";
import { mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export async function GET(request: Request, { params }: { params: Promise<{ encounterId: string }> }) {
  const user = await verifyRequest(request);
  if (!user) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const snapshot = await db.collection("encounters").doc(encounterId).get();
    if (!snapshot.exists) return NextResponse.json({ message: "Encontro não encontrado." }, { status: 404 });
    if (!await allowsPrivateTableAccess(db, undefined, snapshot.data(), user)) return NextResponse.json({ message: "Encontro não encontrado." }, { status: 404 });
    const encounter = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
    if (!canManageEncounter(encounter, user.uid, user.isAdministrator))
      return NextResponse.json({ message: "Só o mestre deste encontro pode consultar essas opções." }, { status: 403 });

    const actorId = encounter.state.activeParticipantId;
    const active = actorId && Object.hasOwn(encounter.state.participants, actorId) ? encounter.state.participants[actorId] : undefined;
    const empty = { actorId, version: encounter.version, powers: [] };
    if (encounter.status !== "active" || !encounter.session || !active?.characterId)
      return NextResponse.json(empty);
    const ownerId = getEncounterParticipantUserId(active);
    if (ownerId !== encounter.adminId && !encounter.participantUserIds.includes(ownerId))
      return NextResponse.json(empty);
    const sheet = await db.collection("users").doc(ownerId).collection("characters").doc(active.characterId).get();
    if (!sheet.exists) return NextResponse.json(empty);
    const character = mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
    return NextResponse.json({
      actorId, version: encounter.version, powers: listBasicObjectPowerOptions(encounter.state, encounter.session, character),
    });
  } catch (error) {
    console.error("[EncounterAPI] object powers unavailable", error);
    return NextResponse.json({ message: "Não foi possível carregar os poderes de objeto." }, { status: 500 });
  }
}
