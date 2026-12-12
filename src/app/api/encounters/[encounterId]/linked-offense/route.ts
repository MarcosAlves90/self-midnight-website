import { projectOwnAttackExecutionDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import { authorizeGmActiveTurnSheet, readGmTurnVersion, readOptionalGmTabletopSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { settleHostedImmortality } from "../../hosted-immortality";
import { isVerifiedReversibleAffliction, listReversibleAfflictions, reverseAffliction } from "@/modules/encounter-session-state/application/reverse-affliction";
import { randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { AccountErasureWriteLocked, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { captureEncounterArchiveOutcome } from "@/lib/encounter-archive/storage";
import { createRetryStableD20 } from "@/modules/check-resolution/application/retry-stable-d20";
import { executeLinkedOffensivePower } from "@/modules/encounter-session-state/application/execute-linked-offensive-power";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import { getActiveEncounterParticipantIdForUser, getEncounterParticipantUserId } from "@/modules/encounter-state";
import { InterposePendingError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { reviewLinkedOffensivePower } from "@/modules/powers/domain/linked-offensive-profile";
import { mapStoredEncounter, serializeEncounter } from "../../encounter-document";
import { EncounterRouteHttpError, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
const json = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});
function failure(error: unknown) {
  if (error instanceof EncounterRouteHttpError) return json({ message: error.message }, error.status);
  if (error instanceof InterposePendingError || error instanceof AccountErasureWriteLocked)
    return json({ message: error.message }, 409);
  return json({ message: "Não foi possível processar o ataque Ligado." }, 500);
}
function currentActor(current: ReturnType<typeof mapStoredEncounter>, uid: string) {
  const actorId = getActiveEncounterParticipantIdForUser(current.state, uid);
  if (!actorId || !current.participantUserIds.includes(uid) ||
      current.status !== "active" || !current.state.started || !current.session)
    throw new EncounterRouteHttpError(403, "Apenas o participante ativo pode usar efeitos Ligados.");
  return { actorId, session: current.session };
}
function linkedMember(current: ReturnType<typeof mapStoredEncounter>, id: string) {
  const participant = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
  const owner = participant && getEncounterParticipantUserId(participant);
  if (!participant?.characterId || participant.kind === "object" || !owner)
    throw new EncounterRouteHttpError(409, "O participante não possui uma ficha vinculada.");
  return { owner, sheetId: participant.characterId };
}
const sheetRef = (db: ReturnType<typeof getAdminDb>, member: ReturnType<typeof linkedMember>) =>
  db.collection("users").doc(member.owner).collection("characters").doc(member.sheetId);
function readSheet(snap: FirebaseFirestore.DocumentSnapshot, member: ReturnType<typeof linkedMember>) {
  if (!snap.exists) throw new EncounterRouteHttpError(404, "Ficha vinculada não encontrada.");
  const sheet = mapFirestoreToCharacter(snap.id, snap.data() ?? {});
  if (sheet.id !== member.sheetId || sheet.userId !== member.owner)
    throw new EncounterRouteHttpError(409, "A ficha vinculada mudou.");
  return sheet;
}
const routeError = (status: number, message: string) => new EncounterRouteHttpError(status, message);

export async function GET(request: Request, { params }: Context) {
  const auth = await verifyRequest(request);
  if (!auth) return json({ message: "Autenticação necessária." }, 401);
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const gmVersion = readGmTurnVersion(request, routeError);
    const ref = db.collection("encounters").doc(encounterId);
    const loadOptions = async (tx?: FirebaseFirestore.Transaction) => {
      const snap = tx ? await tx.get(ref) : await ref.get();
      if (!snap.exists) throw routeError(404, "Encontro não encontrado.");
      await assertTableAccess(db, tx, snap.data(), auth, () => routeError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snap.id, snap.data() ?? {});
      if (gmVersion !== undefined && tx) {
        const scope = await authorizeGmActiveTurnSheet(db, tx, current, auth, gmVersion, routeError);
        return projectOptions(current, scope.session, scope.participantId, readSheet(scope.sheet, linkedMember(current, scope.participantId)), auth.uid, tx, db);
      }
      const { actorId, session } = currentActor(current, auth.uid);
      const member = linkedMember(current, actorId);
      const character = readSheet(await sheetRef(db, member).get(), member);
      return projectOptions(current, session, actorId, character);
    };
    return json(gmVersion === undefined ? await loadOptions()
      : await db.runTransaction(loadOptions, { readOnly: true }));
  } catch (error) { return failure(error); }
}

async function projectOptions(
  current: ReturnType<typeof mapStoredEncounter>,
  session: NonNullable<ReturnType<typeof mapStoredEncounter>["session"]>,
  actorId: string,
  character: ReturnType<typeof readSheet>,
  gmUid?: string,
  tx?: FirebaseFirestore.Transaction,
  db?: ReturnType<typeof getAdminDb>,
) {
    const projected = projectEncounterPowerOptions(current.state, session, actorId, character);
    const options = projected.powers.flatMap((power) => {
      const profile = reviewLinkedOffensivePower(power);
      return profile.status === "ordinary" ? [] : [{ id: power.id, label: power.name, profile }];
    });
    const targets = Object.values(current.state.participants).flatMap((entry) =>
      entry.id !== actorId && entry.kind !== "object" && entry.characterId &&
        Object.hasOwn(session.participants, entry.id) ? [{ id: entry.id, label: entry.label }] : []);
    const visibleTargets = gmUid && tx && db ? (await Promise.all(targets.map(async (target) => {
      const participant = current.state.participants[target.id];
      if (!participant?.characterId || !getEncounterParticipantUserId(participant)) return null;
      const member = linkedMember(current, target.id);
      return await readOptionalGmTabletopSheet(db, tx, gmUid, member.owner, member.sheetId) ? target : null;
    }))).filter((target) => target !== null) : targets;
    const allowedTargetIds = new Set(visibleTargets.map(({ id }) => id));
    const reversals = listReversibleAfflictions(current.state, session, actorId, character)
      .filter((row) => !gmUid || allowedTargetIds.has(row.targetId));
    const limits = new Set<string>();
    for (const power of projected.powers) {
      const modifiers = new Set(power.modifiers.map(({ modifierId }) => modifierId));
      if (modifiers.has("indireto"))
        limits.add("Ataques Indiretos ficam com o mestre: o mapa não registra a origem e direção compradas.");
      if (modifiers.has("reversivel") && !isVerifiedReversibleAffliction(power))
        limits.add("A reversão automática só cobre Aflição direta com autoria registrada.");
      if (modifiers.has("ligado") && modifiers.has("reacao"))
        limits.add("Um poder Ligado não pode ser disparado parcialmente ao reagir.");
    }
    return { version: current.version, options, targets: visibleTargets, reversals, limits: [...limits] };
}
function parseInput(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
  const body = value as Record<string, unknown>;
  const action = Object.hasOwn(body, "action") ? body.action : undefined;
  if ((action !== undefined && action !== "reverse") ||
      Object.keys(body).length !== (action === "reverse" ? 4 : 3) || !Object.hasOwn(body, "expectedVersion") ||
      !Object.hasOwn(body, "powerId") || !Object.hasOwn(body, "targetId") ||
      typeof body.expectedVersion !== "number" || !Number.isSafeInteger(body.expectedVersion) ||
      body.expectedVersion < 1 ||
      typeof body.powerId !== "string" || !body.powerId.trim() || body.powerId.length > 200 ||
      typeof body.targetId !== "string" || !body.targetId.trim() || body.targetId.length > 200)
    throw new Error();
  return { expectedVersion: body.expectedVersion, powerId: body.powerId, targetId: body.targetId, action };
}

export async function POST(request: Request, { params }: Context) {
  const auth = await verifyRequest(request);
  if (!auth) return json({ message: "Autenticação necessária." }, 401);
  let input;
  try { input = parseInput(await request.json()); }
  catch { return json({ message: "Escolha de ataque Ligado inválida." }, 400); }
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const gmVersion = readGmTurnVersion(request, routeError);
    if (gmVersion !== undefined && gmVersion !== input.expectedVersion)
      throw routeError(409, "O encontro mudou. Atualize antes de atacar.");
    const resolutionId = randomUUID();
    const rollForAttempt = createRetryStableD20(() => randomInt(1, 21));
    const response = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, tx, snap.data(), auth, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snap.id, snap.data() ?? {});
      if (current.state.standaloneAdventure?.paused)
        throw new EncounterRouteHttpError(409, "Ative este mapa na aventura antes de alterá-lo.");
      const scope = gmVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, tx, current, auth, gmVersion, routeError);
      const { actorId, session: loadedSession } = scope
        ? { actorId: scope.participantId, session: scope.session } : currentActor(current, auth.uid);
      if (current.version !== input.expectedVersion)
        throw new EncounterRouteHttpError(409, "O encontro mudou. Atualize antes de atacar.");
      const audit = await prepareCombatAudit(tx, ref, current, snap.data() ?? {}, auth,
        input.action === "reverse" ? "reverse-affliction" : "linked-offense", request, input, routeError);
      const actor = linkedMember(current, actorId);
      const target = linkedMember(current, input.targetId);
      await assertAccountsNotUnderErasure(db, [...new Set([...current.participantUserIds, auth.uid, actor.owner, target.owner])], tx);
      const session = await settleHostedEnhancedTraitSession(db, tx, current, loadedSession);
      const targetSnap = scope
        ? await readOptionalGmTabletopSheet(db, tx, auth.uid, target.owner, target.sheetId)
        : await tx.get(sheetRef(db, target));
      if (!targetSnap) throw routeError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
      const actorCharacter = readSheet(scope?.sheet ?? await tx.get(sheetRef(db, actor)), actor);
      const targetCharacter = readSheet(targetSnap, target);
      if (input.action === "reverse") {
        let resolved;
        try { resolved = reverseAffliction(current.state, session, actorId, actorCharacter, input); }
        catch (error) {
          if (error instanceof InterposePendingError) throw error;
          throw new EncounterRouteHttpError(409, error instanceof Error ? error.message : "Reversão indisponível.");
        }
        const patch = { state: resolved.encounter, session: resolved.session, version: current.version + 1, updatedAt: new Date() };
        const next = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, tx, current, next, auth.uid, "reverse-affliction");
        audit.record(patch);
        tx.update(ref, patch);
        return { encounter: serializeEncounter(next), removed: resolved.removed };
      }
      let resolved;
      try {
        resolved = executeLinkedOffensivePower(current.state, session, {
          actorId, targetId: input.targetId, powerId: input.powerId,
          resolutionId, actorCharacter, targetCharacter,
        }, audit.roll(rollForAttempt()));
      } catch (error) {
        if (error instanceof InterposePendingError) throw error;
        throw new EncounterRouteHttpError(409, error instanceof Error ? error.message : "Ataque indisponível.");
      }
      const settled = await settleHostedImmortality(db, tx, current, resolved.encounter, resolved.session);
      const patch = { state: settled.encounter, session: settled.session, version: current.version + 1, updatedAt: new Date() };
      const next = { ...current, ...patch };
      await captureEncounterArchiveOutcome(db, tx, current, next, auth.uid, "linked-offense");
      audit.record(patch);
      tx.update(ref, patch);
      return {
        encounter: serializeEncounter(next),
        presentation: next.tabletop ? projectOwnAttackExecutionDice(resolved.attack, actorId) : undefined,
        presentationVersion: { updatedAt: next.updatedAt, version: next.version },
        summary: {
          outcome: resolved.attack.resolution.outcome,
          critical: resolved.attack.criticalHit,
          total: resolved.attack.resolution.check.total,
          components: resolved.components.map(({ effectId, outcome, resistance }) => ({
            effectId, outcome: resistance?.outcome ?? outcome,
            ...(resistance ? { total: resistance.check.total, difficulty: resistance.request.difficulty.value } : {}),
          })),
        },
      };
    });
    if ("presentationVersion" in response && response.presentationVersion) {
      const { presentation, presentationVersion, ...payload } = response;
      scheduleOwnDice(ref, auth, presentationVersion, presentation);
      return json(payload);
    }
    return json(response);
  } catch (error) { return failure(error); }
}
