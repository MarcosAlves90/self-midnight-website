import { allowsTableAccess } from "../../private-table-access";
import { listEncounterSecondChanceOptions } from "@/modules/encounter-state/domain/second-chance-approvals";
import { listExtraLimbsGrabOptions } from "@/modules/encounter-session-state/application/extra-limbs-grab";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { listSceneControlOptions } from "@/modules/encounter-session-state/application/scene-control-options";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { readGmTabletopParticipantSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { canInspectPersonalPowerOptions, listPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export async function GET(request: Request, { params }: { params: Promise<{ encounterId: string }> }) {
  const user = await verifyRequest(request);
  if (!user) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const requestedActor = new URL(request.url).searchParams.get("actor") ?? undefined;
    if (requestedActor !== undefined && (!requestedActor.trim() || requestedActor.length > 250))
      return NextResponse.json({ message: "Titular inválido." }, { status: 400 });
    const headers = { "Cache-Control": "private, no-store" };
    return await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(db.collection("encounters").doc(encounterId));
      if (!snapshot.exists || !await allowsTableAccess(db, transaction, snapshot.data(), user))
        return NextResponse.json({ message: "Encontro não encontrado." }, { status: 404, headers });
      const encounter = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      const referee = canManageEncounter(encounter, user.uid, user.isAdministrator);
      const actorId = requestedActor ?? encounter.state.activeParticipantId;
      const gmActiveTurn = encounter.tabletop && referee && actorId === encounter.state.activeParticipantId;
      if (!gmActiveTurn && !canInspectPersonalPowerOptions(encounter, user.uid, referee, requestedActor))
        return NextResponse.json({ message: "Somente o titular da ficha ativa ou o mestre do encontro pode consultar essas opções." }, { status: 403 });

      const active = actorId && Object.hasOwn(encounter.state.participants, actorId) ? encounter.state.participants[actorId] : undefined;
      const empty = { actorId, version: encounter.version, powers: [] };
      if (encounter.status !== "active" || !encounter.session || !active?.characterId)
        return NextResponse.json(empty, { headers });
      const ownerId = getEncounterParticipantUserId(active);
      let sheet;
      if (encounter.tabletop && referee && (!active.npcCampaignId || ownerId !== user.uid)) {
        const access = await readGmTabletopParticipantSheet(db, transaction, encounter, user.uid, actorId);
        if (!access) return NextResponse.json({ message: TABLETOP_GM_SHEET_UNAVAILABLE }, { status: 403, headers });
        sheet = access.sheet;
      } else {
        if (ownerId !== encounter.adminId && !encounter.participantUserIds.includes(ownerId))
          return NextResponse.json(empty, { headers });
        sheet = await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(active.characterId));
      }
      if (!sheet.exists) return NextResponse.json(empty, { headers });
      const character = mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
      return NextResponse.json({
        actorId, version: encounter.version, powers: listPersonalPowerOptions(encounter.state, encounter.session, character, actorId ?? undefined),
        ...(actorId && referee ? {
          secondChance: listEncounterSecondChanceOptions(encounter.state, actorId, character),
        } : {}),
        ...(actorId === encounter.state.activeParticipantId && actorId ? {
          extraLimbs: listExtraLimbsGrabOptions(encounter.state, encounter.session, actorId, character),
        } : {}),
        scenePowers: listSceneControlOptions(encounter.state, encounter.session, character, actorId ?? undefined,
          referee, true),
      }, { headers });
    }, { readOnly: true });
  } catch (error) {
    console.error("[EncounterAPI] personal powers unavailable", error);
    return NextResponse.json({ message: "Não foi possível carregar os poderes pessoais." }, { status: 500 });
  }
}
