import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { isEncounterReferee } from "../encounter-route-support";
import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { AccountErasureWriteLocked, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { InterposePendingError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { selectEncounterSensoryOptions } from "@/modules/encounter-session-state/application/execute-sensory-contact";
import { executeSensoryAction, isSensoryChallenge, isSensoryLedgerCommand } from "@/modules/encounter-session-state/application/execute-sensory-action";
import { bindSensoryChallenge, readSensoryChallenge, type PrivateSensoryChallengeRecord } from "@/modules/encounter-session-state/application/sensory-private-challenge-record";
import { bindPrivateSensoryEffect, readBoundPrivateSensoryEffect, type PrivateSensoryEffectRecord } from "@/modules/encounter-session-state/application/sensory-private-effect-record";
import { parseSensoryEncounterCommand } from "@/modules/encounter-session-state/application/sensory-encounter-command";
import { reconcilePrivateSensoryEffects } from "@/modules/encounter-session-state/application/sensory-scene-state";
import { getSensoryReceiptView, type PrivateSensoryReceipt } from "@/modules/encounter-session-state/application/sensory-private-receipt";
import { assertAdministrator, EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
const PRIVATE_RECEIPTS = "encounterSensoryReceipts";
const PRIVATE_EFFECTS = "encounterSensoryEffects";
const PRIVATE_TESTS = "encounterSensoryChallenges";
const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
type Route = { params: Promise<{ encounterId: string }> };
const idFor = (encounterId: string, version: number) =>
  createHash("sha256").update(JSON.stringify(["sensory-v1", encounterId, version])).digest("hex");

const effectIdFor = (encounterId: string, actorId: string, powerId: string) =>
  createHash("sha256").update(JSON.stringify(["sensory-effect-v1", encounterId, actorId, powerId])).digest("hex");

const challengeIdFor = (encounterId: string, actorId: string, powerId: string, targetId: string) =>
  createHash("sha256").update(JSON.stringify(["sensory-challenge-v1", encounterId, actorId, powerId, targetId])).digest("hex");

function handleFailure(error: unknown) {
  if (error instanceof EncounterRouteHttpError) return json({ message: error.message }, error.status);
  if (error instanceof AccountErasureWriteLocked || error instanceof InterposePendingError)
    return json({ message: error.message }, 409);
  return json({ message: "A ação sensorial está indisponível." }, 500);
}

function sheetLink(current: ReturnType<typeof mapStoredEncounter>, id: string) {
  const row = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
  const ownerId = row && getEncounterParticipantUserId(row);
  if (!ownerId || !row?.characterId || row.kind === "object" ||
      (ownerId !== current.adminId && !current.participantUserIds.includes(ownerId)))
    throw new EncounterRouteHttpError(409, "Selecione uma ficha vinculada.");
  return { ownerId, sheetId: row.characterId };
}

export async function GET(request: Request, { params }: Route) {
  const user = await verifyRequest(request);
  if (!user) return json({ message: "Autenticação necessária." }, 401);
  const paramsFromURL = new URL(request.url).searchParams;
  const actorId = paramsFromURL.get("ator");
  if (actorId !== null) {
    if (!actorId || actorId.length > 320 || /[\/\p{C}]/u.test(actorId))
      return json({ message: "Selecione uma ficha vinculada." }, 400);
    try {
      const { encounterId } = await params;
      const db = getAdminDb();
      const options = await db.runTransaction(async (tx) => {
        const encounter = await tx.get(db.collection("encounters").doc(encounterId));
        if (!encounter.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
        await assertTableAccess(db, tx, encounter.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
        const current = mapStoredEncounter(encounter.id, encounter.data() ?? {});
        assertAdministrator(current, user.uid, "consultar as opções sensoriais", user.isAdministrator);
        const link = sheetLink(current, actorId);
        const sheet = await tx.get(db.collection("users").doc(link.ownerId).collection("characters").doc(link.sheetId));
        if (!sheet.exists) throw new EncounterRouteHttpError(409, "A ficha vinculada não está disponível.");
        return selectEncounterSensoryOptions(current, actorId, mapFirestoreToCharacter(sheet.id, sheet.data() ?? {}));
      }, { readOnly: true });
      return json(options);
    } catch (error) { return handleFailure(error); }
  }
  const query = paramsFromURL.get("versoes");
  const versions = query?.split(",").map((entry) => /^[1-9]\d{0,15}$/.test(entry) ? Number(entry) : NaN);
  if (!versions?.length || versions.length > 20 || versions.some((version) => !Number.isSafeInteger(version)))
    return json({ message: "Informe até 20 versões do encontro." }, 400);
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const views = await db.runTransaction(async (tx) => {
      const snap = await tx.get(db.collection("encounters").doc(encounterId));
      if (!snap.exists) return [];
      await assertTableAccess(db, tx, snap.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snap.id, snap.data() ?? {});
      if (!isEncounterReferee(current, user.uid, user.isAdministrator) && !current.participantUserIds.includes(user.uid)) return [];
      const selected = [...new Set(versions)].filter((version) => version <= current.version);
      const rows = await Promise.all(selected.map((version) =>
        tx.get(db.collection(PRIVATE_RECEIPTS).doc(idFor(encounterId, version)))));
      return rows.flatMap((row, index) => {
        if (!row.exists) return [];
        const receipt = row.data() as PrivateSensoryReceipt | undefined;
        if (!receipt || receipt.actionVersion !== selected[index]) return [];
        const view = getSensoryReceiptView(current, user.uid, receipt, user.isAdministrator);
        return view ? [view] : [];
      });
    }, { readOnly: true });
    return json({ views });
  } catch (error) { return handleFailure(error); }
}

export async function POST(request: Request, { params }: Route) {
  const user = await verifyRequest(request);
  if (!user) return json({ message: "Autenticação necessária." }, 401);
  let input;
  try { input = parseSensoryEncounterCommand(await request.json()); }
  catch (error) { return json({ message: error instanceof Error ? error.message : "Ação inválida." }, 400); }
  const command = input;
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const encounter = db.collection("encounters").doc(encounterId);
    const dice: number[] = [];
    const action = await db.runTransaction(async (tx) => {
      const snap = await tx.get(encounter);
      if (!snap.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, tx, snap.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snap.id, snap.data() ?? {});
      assertAdministrator(current, user.uid, "registrar ações sensoriais", user.isAdministrator);
      if (current.state.standaloneAdventure?.paused)
        throw new EncounterRouteHttpError(409, "Ative este mapa na aventura antes de alterá-lo.");
      if (current.version !== command.expectedVersion)
        throw new EncounterRouteHttpError(409, "O encontro mudou. Confira a ação sensorial novamente.");

      const audit = await prepareCombatAudit(tx, encounter, current, snap.data() ?? {}, user,
        "sensory", request, command, (status, message) => new EncounterRouteHttpError(status, message), { privateRecord: true });
      const actor = sheetLink(current, command.actorId);
      const recipient = "targetId" in command ? sheetLink(current, command.targetId) : undefined;
      const owners = new Set([user.uid, actor.ownerId, ...(recipient ? [recipient.ownerId] : [])]);
      await assertAccountsNotUnderErasure(db, [...owners], tx);
      const load = async ({ ownerId, sheetId }: typeof actor) => {
        const sheet = await tx.get(db.collection("users").doc(ownerId).collection("characters").doc(sheetId));
        if (!sheet.exists) throw new EncounterRouteHttpError(409, "A ficha vinculada não está disponível.");
        return mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
      };
      const storedSession = current.session;
      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, tx, current, current.session);
      const [actorSheet, recipientSheet] = await Promise.all([load(actor), recipient ? load(recipient) : undefined]);
      const active = isSensoryLedgerCommand(command)
        ? await tx.get(db.collection(PRIVATE_EFFECTS).where("encounterId", "==", encounterId).limit(65))
        : undefined;
      if (active && active.size > 64) throw new EncounterRouteHttpError(409, "Muitos efeitos sensoriais neste encontro.");
      const entries = active?.docs.map((doc) => ({ doc,
        effect: readBoundPrivateSensoryEffect(current, doc.data() as PrivateSensoryEffectRecord),
      })) ?? [];
      const effects = reconcilePrivateSensoryEffects(current, entries.flatMap(({ effect }) => effect ? [effect] : []));
      const liveRows = new Set(effects);
      const contest = isSensoryChallenge(command) ? command : undefined;
      const contestRef = contest && db.collection(PRIVATE_TESTS).doc(challengeIdFor(encounterId, contest.actorId, contest.powerId, contest.targetId));
      const readPrior = async (targetId: string) => {
        if (!contest) return;
        const prior = await tx.get(db.collection(PRIVATE_TESTS).doc(challengeIdFor(encounterId, contest.actorId, contest.powerId, targetId)));
        return readSensoryChallenge(current, contest.actorId, targetId, contest.powerId, prior.data() as PrivateSensoryChallengeRecord | undefined);
      };
      const [prior, informant] = await Promise.all([
        contest ? readPrior(contest.targetId) : undefined,
        contest?.kind === "observe-illusion" && contest.informedById ? readPrior(contest.informedById) : undefined,
      ]);
      let rolls = 0;
      const challenge = contest && { prior, informant, roll: audit.roll(() => {
        const index = rolls++;
        return dice[index] ??= randomInt(1, 21);
      }) };
      let result;
      try { result = executeSensoryAction(current, command, actorSheet, recipientSheet, effects, challenge); }
      catch (error) {
        throw new EncounterRouteHttpError(409, error instanceof Error ? error.message : "Ação sensorial indisponível.");
      }
      const view = getSensoryReceiptView(current, user.uid, result.receipt, user.isAdministrator);
      if (!view) throw new EncounterRouteHttpError(409, "A ação sensorial está indisponível.");
      const mutation = result.effectMutation;
      const effect = mutation && (mutation.kind === "set" ? mutation.effect : mutation);
      const ref = effect && db.collection(PRIVATE_EFFECTS).doc(effectIdFor(encounterId, effect.actorId, effect.powerId));
      const expired = entries.filter(({ doc, effect: saved }) => doc.id !== ref?.id && (!saved || !liveRows.has(saved)));
      if (mutation?.kind === "set" && ref && effects.length >= 64 && !entries.some(({ doc }) => doc.id === ref.id))
        throw new EncounterRouteHttpError(409, "O encontro atingiu o limite de efeitos sensoriais.");
      for (const { doc } of expired) tx.delete(db.collection(PRIVATE_EFFECTS).doc(doc.id));
      if (ref && mutation?.kind === "set") tx.set(ref, bindPrivateSensoryEffect(current, mutation.effect));
      if (ref && mutation?.kind === "delete") tx.delete(ref);
      if (contest && contestRef && result.challenge) {
        tx.set(contestRef, bindSensoryChallenge(current, contest.actorId, contest.targetId, contest.powerId, result.challenge));
      }
      const version = result.receipt.actionVersion;
      tx.create(db.collection(PRIVATE_RECEIPTS).doc(idFor(encounterId, version)), result.receipt);
      // Shared state contains no receipt, subject, payload, result or action kind.
      const patch = result.state === current.state ? { version } : { state: result.state, version };
      const persisted = { ...patch, ...(result.session && result.session !== storedSession ? { session: result.session } : {}), updatedAt: new Date() };
      audit.record(persisted, true);
      tx.update(encounter, persisted);
      return { view };
    });
    return json(action);
  } catch (error) { return handleFailure(error); }
}
