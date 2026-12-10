import { allowsPrivateTableAccess } from "../../private-table-access";
import { listEncounterSecondChanceOptions } from "@/modules/encounter-state/domain/second-chance-approvals";
import { listExtraLimbsGrabOptions } from "@/modules/encounter-session-state/application/extra-limbs-grab";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { listSceneControlOptions } from "@/modules/encounter-session-state/application/scene-control-options";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { canInspectPersonalPowerOptions, listPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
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
    const requestedActor = new URL(request.url).searchParams.get("actor") ?? undefined;
    if (requestedActor !== undefined && (!requestedActor.trim() || requestedActor.length > 250))
      return NextResponse.json({ message: "Titular inválido." }, { status: 400 });
    if (!canInspectPersonalPowerOptions(encounter, user.uid, canManageEncounter(encounter, user.uid, user.isAdministrator), requestedActor))
      return NextResponse.json({ message: "Somente o titular da ficha ativa ou o mestre do encontro pode consultar essas opções." }, { status: 403 });

    const actorId = requestedActor ?? encounter.state.activeParticipantId;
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
      actorId, version: encounter.version, powers: listPersonalPowerOptions(encounter.state, encounter.session, character, actorId ?? undefined),
      ...(actorId && canManageEncounter(encounter, user.uid, user.isAdministrator) ? {
        secondChance: listEncounterSecondChanceOptions(encounter.state, actorId, character),
      } : {}),
      ...(actorId === encounter.state.activeParticipantId && actorId ? {
        extraLimbs: listExtraLimbsGrabOptions(encounter.state, encounter.session, actorId, character),
      } : {}),
      scenePowers: listSceneControlOptions(encounter.state, encounter.session, character, actorId ?? undefined,
        canManageEncounter(encounter, user.uid, user.isAdministrator), true),
    });
  } catch (error) {
    console.error("[EncounterAPI] personal powers unavailable", error);
    return NextResponse.json({ message: "Não foi possível carregar os poderes pessoais." }, { status: 500 });
  }
}
