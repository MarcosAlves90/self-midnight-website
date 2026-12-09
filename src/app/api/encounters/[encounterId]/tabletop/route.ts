import { NextResponse } from "next/server";
import { randomInt, randomUUID } from "node:crypto";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { assertAccountsNotUnderErasure, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { restoreAdventureEnrollment, type AdventureHeroPointBank } from "@/modules/luck/adventure-map-transfer";
import type { AdventureLuckSession } from "@/modules/luck/adventure-session";
import { canManageEncounter, resolveEncounterParticipantDrafts } from "@/services/repository/encounter-repo";
import {
  addTabletopCharacter, addTabletopObject, assertTabletopCommand, inviteToTabletop, joinTabletopCombat,
  parseTabletopCommand, removeTabletop, revokeTabletopAccess, TabletopError,
} from "@/services/repository/tabletop-roster";
import { mapStoredEncounter, serializeEncounter } from "../../encounter-document";
import { verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const snapshot = await db.collection("encounters").doc(encounterId).get();
    if (!snapshot.exists) throw new TabletopError(404, "Mesa não encontrada.");
    const document = mapStoredEncounter(snapshot.id, snapshot.data()!);
    if (!canManageEncounter(document, actor.uid, actor.isAdministrator))
      throw new TabletopError(403, "Somente um mestre pode gerenciar o acesso à mesa.");
    if (!document.tabletop || document.status !== "active")
      throw new TabletopError(409, "A mesa não está disponível.");
    const guestIds = [...new Set(document.participantUserIds)].filter((uid) => uid !== document.adminId);
    const profiles = guestIds.length ? await db.getAll(
      ...guestIds.map((uid) => db.collection("users").doc(uid)),
    ) : [];
    const names = profiles.map((profile) => {
      const name = profile.data()?.displayName;
      const suffix = profile.id.slice(-6);
      return {
        userId: profile.id,
        label: typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : "Conta " + suffix,
      };
    });
    const counts = new Map<string, number>();
    for (const { label } of names) counts.set(label, (counts.get(label) ?? 0) + 1);
    const guests = names.map(({ userId, label }) => ({
      userId, label: counts.get(label)! > 1 ? label + " · " + userId.slice(-6) : label,
    })).sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));
    return NextResponse.json({ guests }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof TabletopError)
      return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("[Tabletop] guest list failed", error);
    return NextResponse.json({ message: "Não foi possível consultar o acesso à mesa." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });

  try {
    let value: unknown;
    try { value = await request.json(); }
    catch { throw new TabletopError(400, "Atualização inválida."); }
    const command = parseTabletopCommand(value);
    const newObjectId = command.type === "add-object" ? "scene-object:" + randomUUID() : "";
    // Keep dice stable when Firestore retries the same request.
    const initiativeDice: number[] = [];
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    let guestId: string | undefined;

    if (command.type === "invite") {
      const initial = await ref.get();
      if (!initial.exists) throw new TabletopError(404, "Mesa não encontrada.");
      assertTabletopCommand(mapStoredEncounter(initial.id, initial.data()!), actor.uid, command, actor.isAdministrator);
      try {
        const guest = await getAdminAuth().getUserByEmail(command.email);
        if (!guest.disabled && guest.emailVerified) guestId = guest.uid;
      } catch (error) {
        if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
      }
      if (!guestId) throw new TabletopError(404, "Não foi possível adicionar essa conta. Confira se a pessoa já entrou no MidNight e verificou o e-mail.");
    }

    const next = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new TabletopError(404, "Mesa não encontrada.");
      const current = mapStoredEncounter(snapshot.id, snapshot.data()!);
      assertTabletopCommand(current, actor.uid, command, actor.isAdministrator);
      const adventure = current.state.standaloneAdventure;
      if (command.type === "add-character" && adventure?.paused)
        throw new TabletopError(409, "Ative este mapa na aventura antes de adicionar uma ficha.");
      let updated;
      if (command.type === "invite" && guestId !== undefined) {
        await assertAccountsNotUnderErasure(db, [guestId], transaction);
        const guest = await transaction.get(db.collection("users").doc(guestId));
        if (!guest.exists || guest.data()?.disabled === true)
          throw new TabletopError(404, "Não foi possível adicionar essa conta. Confira se a pessoa já entrou no MidNight.");
        updated = inviteToTabletop(current, guestId);
        if (updated !== current) transaction.update(ref, {
          participantUserIds: updated.participantUserIds,
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "revoke") {
        updated = revokeTabletopAccess(current, command.userId);
        transaction.update(ref, {
          participantUserIds: updated.participantUserIds,
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "add-object") {
        updated = addTabletopObject(current, command, newObjectId);
        transaction.update(ref, {
          state: updated.state, session: updated.session,
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "remove-table") {
        updated = removeTabletop(current, command);
        transaction.update(ref, { status: updated.status, version: updated.version, updatedAt: updated.updatedAt });
      } else if (command.type === "join-combat") {
        let rollIndex = 0;
        updated = joinTabletopCombat(current, command, () => (initiativeDice[rollIndex++] ??= randomInt(1, 21)));
        transaction.update(ref, {
          state: updated.state, version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "add-character") {
        const sheet = await transaction.get(
          db.collection("users").doc(actor.uid).collection("characters").doc(command.characterId),
        );
        if (!sheet.exists || sheet.data()?.userId !== actor.uid)
          throw new TabletopError(404, "Sua ficha não foi encontrada.");
        let resolved;
        try {
          [resolved] = await resolveEncounterParticipantDrafts([{
            userId: actor.uid, characterId: command.characterId,
            ...(command.vehicleAssetId === undefined ? {} : { vehicleAssetId: command.vehicleAssetId }),
          }], async () => mapFirestoreToCharacter(sheet.id, sheet.data()!));
          updated = addTabletopCharacter(current, resolved);
        } catch (error) {
          if (error instanceof TabletopError) throw error;
          throw new TabletopError(400, error instanceof Error ? error.message : "Não foi possível adicionar a ficha.");
        }
        if (adventure) {
          const snapshot = await transaction.get(db.collection("standaloneAdventures").doc(adventure.id));
          const stored = snapshot.data() as {
            session?: Pick<AdventureLuckSession, "gmId" | "activeEncounterId">;
            bank?: AdventureHeroPointBank;
            ended?: boolean;
          } | undefined;
          if (!updated.session || !stored?.bank || stored.ended ||
              stored.session?.gmId !== current.adminId || stored.session.activeEncounterId !== current.id)
            throw new TabletopError(409, "Ative este mapa na aventura antes de adicionar uma ficha.");
          updated = { ...updated, session: restoreAdventureEnrollment({
            gmId: current.adminId, status: current.status, version: updated.version,
            encounter: updated.state, session: updated.session,
          }, current.state.participants, stored.bank) };
        }
        transaction.update(ref, {
          state: updated.state, session: updated.session,
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else {
        throw new TabletopError(400, "Convite inválido.");
      }
      return updated;
    });

    return NextResponse.json({ encounter: serializeEncounter(next) });
  } catch (error) {
    if (error instanceof TabletopError)
      return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("[Tabletop] update failed", error);
    return NextResponse.json({ message: "Não foi possível atualizar a mesa." }, { status: 500 });
  }
}
