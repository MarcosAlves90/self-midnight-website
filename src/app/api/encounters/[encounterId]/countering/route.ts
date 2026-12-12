import { projectAdjudicatedCounteringDice, scheduleOwnDice, type OwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import {
  authorizeGmActiveTurnSheet, readGmTabletopParticipantSheet, readGmTurnVersion,
  readOptionalGmTabletopSheet, TABLETOP_GM_SHEET_UNAVAILABLE,
} from "@/lib/tabletop-gm-active-sheet";
import {
  counteringDeclarationAuthority, readCounteringDeclarationAuthority,
  counteringInterruptAuthority, readCounteringInterruptAuthority,
} from "../../hosted-countering-authority";
import { allowsTableAccess, assertTableAccess } from "../../private-table-access";
import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { hasLinkedOffensiveModifier } from "@/modules/powers/domain/linked-offensive-profile";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import { ATTACKED_REACTION_TRIGGER_KIND } from "@/modules/encounter-state/domain/reaction-trigger-catalog";
import { isPendingCounteringInterruptLive } from "@/modules/encounter-countering/resolve-countering-interrupt";
import {
  declareIncomingDamage,
  isCounteringDeclarationCurrent,
  requireCounteringDeclaration,
  sameCounteringDescriptors,
  replaceCounteringDeclaration,
  type CounteringDeclarationRequest,
} from "@/modules/encounter-countering/countering-declaration";
import { listCharacterDamageAttackOptions } from "@/modules/encounter-session-state/application/execute-character-damage-attack";
import { getPowerEffectProfile } from "@/modules/powers";
import {
  proposeCounteringInterrupt,
  adjudicateCounteringInterrupt,
} from "@/modules/encounter-countering/countering-interrupt-ledger";
import type { CounteringInterruptRequest } from "@/modules/encounter-countering/resolve-countering-interrupt";
import {
  counteringManifestationRef,
  findPersistentCounteringManifestation,
  listPersistentCounteringManifestations,
} from "@/modules/encounter-countering/countering-persistent-manifestation";
import {
  assertAccountNotUnderErasure,
  assertAccountsNotUnderErasure,
} from "@/lib/account-erasure-write-guard";
import {
  isEncounterDevicePowerAvailable,
  requireEncounterDevicePowerAvailable,
} from "@/modules/asset-uses/domain/device-lifecycle";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  counteringConditions,
  counteringRecoverySchedule,
  decideCountering,
  listCounteringPowers,
  prepareCountering,
} from "@/modules/encounter-countering/countering";
import type {
  CounteringEffectRef,
  CounteringInput,
  CounteringOccurrence,
} from "@/modules/encounter-countering/countering-types";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { mapStoredEncounter } from "../../encounter-document";

export const runtime = "nodejs";
interface Context {
  params: Promise<{ encounterId: string }>;
}
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function record(value: unknown, fields: readonly string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HttpError(400, "Entrada inválida.");
  const result = value as Record<string, unknown>;
  if (
    Object.keys(result).length !== fields.length ||
    fields.some((field) => !Object.hasOwn(result, field))
  ) {
    throw new HttpError(400, "Campos de contraposição inválidos.");
  }
  return result;
}

function readId(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 300 ||
    value.includes("/")
  )
    throw new HttpError(400, "Identificador inválido.");
  return value.trim();
}

function readRef(value: unknown): CounteringEffectRef {
  const entry = record(value, ["participantId", "powerId", "effectId"]);
  return {
    participantId: readId(entry.participantId),
    powerId: readId(entry.powerId),
    effectId: readId(entry.effectId),
  };
}

function readOccurrence(value: unknown): CounteringOccurrence {
  const { kind, occurrenceId } = record(value, ["kind", "occurrenceId"]);
  if (
    (kind !== "secondary" &&
      kind !== "concentration-affliction" &&
      kind !== "concentration-weaken") ||
    typeof occurrenceId !== "string" ||
    occurrenceId.length > 2048 ||
    occurrenceId.trim() !== occurrenceId ||
    occurrenceId.length === 0
  ) {
    throw new HttpError(400, "Identificador de manifestação inválido.");
  }
  return { kind, occurrenceId };
}

function parseCounteringCommand(
  value: unknown,
):
  | { action: "propose"; input: CounteringInput }
  | { action: "declare-damage"; input: CounteringDeclarationRequest }
  | { action: "withdraw-damage"; id: string }
  | { action: "propose-interrupt"; input: CounteringInterruptRequest }
  | { action: "approve" | "reject"; id: string }
  | { action: "approve-interrupt" | "reject-interrupt"; id: string } {
  const action =
    value && typeof value === "object" && "action" in value
      ? value.action
      : null;
  if (action === "propose") {
    const body = record(value, ["action", "input"]);
    const hasManifestation =
      body.input !== null &&
      typeof body.input === "object" &&
      Object.hasOwn(body.input, "manifestation");
    const input = record(body.input, [
      "id",
      "counter",
      "source",
      "subjectId",
      ...(hasManifestation ? ["manifestation"] : []),
    ]);
    return {
      action,
      input: {
        id: readId(input.id),
        counter: readRef(input.counter),
        source: readRef(input.source),
        subjectId: readId(input.subjectId),
        ...(hasManifestation
          ? { manifestation: readOccurrence(input.manifestation) }
          : {}),
      },
    };
  }
  if (action === "declare-damage") {
    const body = record(value, ["action", "input"]);
    const input = record(body.input, ["id", "incoming", "subjectId"]);
    const id = readId(input.id);
    if (!/^[a-zA-Z0-9_-]{1,96}$/.test(id))
      throw new HttpError(400, "Identificador de anúncio inválido.");
    return {
      action,
      input: {
        id,
        incoming: readRef(input.incoming),
        subjectId: readId(input.subjectId),
      },
    };
  }
  if (action === "withdraw-damage") {
    const body = record(value, ["action", "id"]);
    return { action, id: readId(body.id) };
  }
  if (action === "propose-interrupt") {
    const body = record(value, ["action", "input"]);
    const input = record(body.input, [
      "id",
      "declarationId",
      "counter",
      "incoming",
      "subjectId",
      "method",
    ]);
    const { method } = input;
    if (method !== "ready" && method !== "reaction" && method !== "hero-point")
      throw new HttpError(400, "Escolha um método reativo válido.");
    const id = readId(input.id);
    if (id.length > 96)
      throw new HttpError(400, "Identificador reativo muito longo.");
    return {
      action,
      input: {
        id,
        declarationId: readId(input.declarationId),
        method,
        counter: readRef(input.counter),
        incoming: readRef(input.incoming),
        subjectId: readId(input.subjectId),
      },
    };
  }
  if (action === "approve-interrupt" || action === "reject-interrupt") {
    const body = record(value, ["action", "id"]);
    return { action, id: readId(body.id) };
  }
  if (action === "approve" || action === "reject") {
    const body = record(value, ["action", "id"]);
    return { action, id: readId(body.id) };
  }
  throw new HttpError(400, "Operação de contraposição inválida.");
}

const fail = (status: number, message: string) => new HttpError(status, message);
const noStore = { headers: { "Cache-Control": "private, no-store" } };
async function requireUser(request: Request) {
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (token) {
    try {
      const decoded = await verifyIdToken(token);
      return { uid: decoded.uid, isAdministrator: decoded.admin === true };
    } catch {
      /* invalid token */
    }
  }
  throw new HttpError(401, "Autenticação necessária.");
}

function requireEncounter(
  id: string,
  snapshot: FirebaseFirestore.DocumentSnapshot,
  uid: string,
  mayActAsGm = false,
) {
  if (!snapshot.exists) throw new HttpError(404, "Encontro não encontrado.");
  const encounter = mapStoredEncounter(id, snapshot.data()!);
  if (
    !mayActAsGm && encounter.adminId !== uid &&
    !encounter.participantUserIds.includes(uid)
  ) {
    throw new HttpError(
      403,
      "Este encontro não está disponível para sua conta.",
    );
  }
  if (!encounter.session || encounter.status !== "active")
    throw new HttpError(409, "O encontro não tem sessão ativa.");
  return { ...encounter, session: encounter.session };
}

function participantOwner(encounter: EncounterDocument, id: string) {
  const participant = Object.hasOwn(encounter.state.participants, id)
    ? encounter.state.participants[id]
    : undefined;
  const userId = participant && getEncounterParticipantUserId(participant);
  return userId ? { userId, characterId: participant?.characterId } : null;
}

async function canReadCounteringSubject(
  db: FirebaseFirestore.Firestore,
  tx: FirebaseFirestore.Transaction,
  encounter: EncounterDocument,
  uid: string,
  sourceId: string,
  subjectId: string,
) {
  const results = await Promise.all([...new Set([sourceId, subjectId])].map(async (id) => {
    const owner = participantOwner(encounter, id);
    return owner?.characterId
      ? await readOptionalGmTabletopSheet(db, tx, uid, owner.userId, owner.characterId)
      : null;
  }));
  return results.every(Boolean);
}

async function authorizeScopedCounteringActor(
  db: FirebaseFirestore.Firestore,
  tx: FirebaseFirestore.Transaction,
  encounter: ReturnType<typeof requireEncounter>,
  user: Awaited<ReturnType<typeof requireUser>>,
  version: number,
  participantId?: string,
  declarationId?: string,
) {
  if (!participantId || participantId === encounter.state.activeParticipantId)
    return authorizeGmActiveTurnSheet(db, tx, encounter, user, version, fail);
  if (!user.isAdministrator || !encounter.tabletop) throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
  if (encounter.version !== version) throw fail(409, "A mesa mudou. Selecione a ficha novamente.");
  const live = (encounter.session.counteringDeclarations ?? []).find((row) =>
    row.id === declarationId && row.subjectId === participantId && isCounteringDeclarationCurrent(encounter.state, row));
  const scope = live ? await readGmTabletopParticipantSheet(db, tx, encounter, user.uid, participantId) : null;
  if (!live || !scope || !await canReadCounteringSubject(db, tx, encounter, user.uid, live.incoming.participantId, live.subjectId))
    throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
  return scope;
}

async function loadSheet(
  db: FirebaseFirestore.Firestore,
  encounter: EncounterDocument,
  id: string,
  transaction?: FirebaseFirestore.Transaction,
) {
  const owner = participantOwner(encounter, id);
  if (!owner?.characterId) return null;
  const ref = db
    .collection("users")
    .doc(owner.userId)
    .collection("characters")
    .doc(owner.characterId);
  const snapshot = transaction ? await transaction.get(ref) : await ref.get();
  if (!snapshot.exists) return null;
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  return character.userId === owner.userId && character.id === owner.characterId
    ? character
    : null;
}

async function resolvePowers(
  db: FirebaseFirestore.Firestore,
  tx: FirebaseFirestore.Transaction,
  encounter: ReturnType<typeof requireEncounter>,
  input: CounteringInput,
) {
  const counter = await loadSheet(
    db,
    encounter,
    input.counter.participantId,
    tx,
  );
  const counterPower =
    counter &&
    projectDynamicPowers(
      encounter.state,
      input.counter.participantId,
      counter,
    ).powers.find((power) => power.id === input.counter.powerId);
  // The incoming effect already happened. Its original rank and descriptors
  // live in the recovery schedule, not in the source's current array selection.
  const manifestation = counteringManifestationRef(input);
  const sourcePower = manifestation
    ? findPersistentCounteringManifestation(encounter.state, manifestation)
        ?.power
    : counteringRecoverySchedule(encounter.state, input.subjectId, input.source)
        ?.request.power;
  if (!counterPower || !sourcePower)
    throw new HttpError(409, "Poder não encontrado na ficha vinculada.");
  if (hasLinkedOffensiveModifier(counterPower))
    throw new HttpError(409, "Use o efeito pelo ataque Ligado; ele não contraria isoladamente.");
  requireEncounterDevicePowerAvailable(
    encounter.state,
    encounter.session,
    input.counter.participantId,
    counterPower.id,
  );
  // The opposing condition is already on its subject. It can still be
  // countered when the Device which produced it is no longer available.
  return { counter: counterPower, source: sourcePower };
}

async function resolveActiveSheetPower(
  db: FirebaseFirestore.Firestore,
  tx: FirebaseFirestore.Transaction,
  encounter: ReturnType<typeof requireEncounter>,
  ref: CounteringEffectRef,
) {
  const sheet = await loadSheet(db, encounter, ref.participantId, tx);
  const power =
    sheet &&
    projectDynamicPowers(encounter.state, ref.participantId, sheet).powers.find(
      ({ id }) => id === ref.powerId,
    );
  if (!power)
    throw new HttpError(409, "Poder não encontrado na ficha vinculada.");
  if (hasLinkedOffensiveModifier(power))
    throw new HttpError(409, "A reação não executa apenas um componente de um poder Ligado.");
  requireEncounterDevicePowerAvailable(
    encounter.state,
    encounter.session,
    ref.participantId,
    power.id,
  );
  return power;
}

function failure(cause: unknown) {
  return NextResponse.json(
    {
      message:
        cause instanceof Error
          ? cause.message
          : "Não foi possível aplicar contraposição.",
    },
    { status: cause instanceof HttpError ? cause.status : 409 },
  );
}

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireUser(request);
    const { uid } = user;
    const version = readGmTurnVersion(request, fail);
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const loadOptions = async (tx?: FirebaseFirestore.Transaction) => {
    const table = tx ? await tx.get(ref) : await ref.get();
    await assertTableAccess(db, tx, table.data(), version === undefined ? { uid } : user,
      () => fail(404, "Encontro não encontrado."), table.data()?.adminId === uid);
    const encounter = requireEncounter(encounterId, table, uid, version !== undefined && user.isAdministrator);
    if (new URL(request.url).searchParams.get("delegatedAnnouncements") === "1") {
      if (!encounter.tabletop || !user.isAdministrator) throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
      if (version !== undefined && encounter.version !== version) throw fail(409, "A mesa mudou.");
      const entries = (encounter.session.counteringDeclarations ?? []).filter((row) =>
        isCounteringDeclarationCurrent(encounter.state, row));
      const ids = await Promise.all(entries.map(async (row) => {
        const authority = counteringDeclarationAuthority(ref, row.id);
        const proof = (tx ? await tx.get(authority) : await authority.get()).data();
        return proof && (uid === encounter.adminId || proof.requestedBy === uid) ? row.id : null;
      }));
      return NextResponse.json({ ids: ids.filter((id) => id !== null) }, noStore);
    }
    const query = new URL(request.url).searchParams;
    const reactingParticipantId = query.get("reactingParticipantId");
    const scope = version !== undefined && tx
      ? await authorizeScopedCounteringActor(db, tx, encounter, user, version,
        reactingParticipantId ? readId(reactingParticipantId) : undefined,
        query.get("declarationId") ?? undefined)
      : undefined;
    if (reactingParticipantId) {
      const id = readId(reactingParticipantId);
      if (scope ? scope.participantId !== id : participantOwner(encounter, id)?.userId !== uid)
        throw new HttpError(
          403,
          "Só o titular pode consultar as reações da ficha.",
        );
      const sheet = await loadSheet(db, encounter, id, tx);
      if (!sheet) throw new HttpError(409, "Ficha vinculada indisponível.");
      const powers = projectDynamicPowers(
        encounter.state,
        id,
        sheet,
      ).powers.filter(
        (power) =>
          isEncounterDevicePowerAvailable(
            encounter.state,
            encounter.session,
            id,
            power.id,
          ),
      );
      const options = powers.flatMap((power) =>
        power.effects.flatMap((effect) => {
          try {
            const profile = getPowerEffectProfile(power, effect.id);
            if (
              effect.id === "nulificar" || !getEffectDescriptors(power, effect.id).length ||
              profile.rank < 1 ||
              !["padrao", "movimento", "livre", "reacao"].includes(
                profile.action,
              )
            )
              return [];
            if (profile.action === "reacao" && profile.reactionTrigger?.kind !== ATTACKED_REACTION_TRIGGER_KIND) return [];
            return [
              {
                powerId: power.id,
                effectId: effect.id,
                label: `${power.name} · ${effect.name}`,
                rank: profile.rank,
                nativeReaction: profile.action === "reacao",
                personal: profile.range === "pessoal",
              },
            ];
          } catch {
            return [];
          }
        }),
      );
      const targets = scope && tx ? (await Promise.all(encounter.state.initiativeOrder.map(async (id) => {
        if (id === scope.participantId) return null;
        const owner = participantOwner(encounter, id);
        if (!owner?.characterId) return null;
        const target = await readOptionalGmTabletopSheet(db, tx, uid, owner.userId, owner.characterId);
        return target ? id : null;
      }))).filter((id) => id !== null) : undefined;
      return NextResponse.json({
        options,
        ...(targets ? { targets } : {}),
        damageOptions: listCharacterDamageAttackOptions({ powers }).map(
          ({ powerId, effectId, label }) => ({ powerId, effectId, label }),
        ),
      });
    }
    const { activeParticipantId: actorId } = encounter.state;
    if (!actorId || (!scope && participantOwner(encounter, actorId)?.userId !== uid)) {
      return NextResponse.json({ actorId: null, counters: [], targets: [] });
    }
    const actorSheet = await loadSheet(db, encounter, actorId, tx);
    if (!actorSheet)
      return NextResponse.json({ actorId: null, counters: [], targets: [] });
    const counters = projectEncounterPowerOptions(
      encounter.state, encounter.session, actorId, actorSheet,
    ).powers;
    const targets = (
      encounter.state.afflictionRecoverySchedule?.pending ?? []
    ).flatMap(({ request }) => {
      const sourceActorId = request.actorId;
      const subjectId = request.targetId;
      const sourceParticipant = encounter.state.participants[sourceActorId];
      if (
        sourceActorId === actorId ||
        !sourceParticipant ||
        !participantOwner(encounter, sourceActorId)
      )
        return [];
      return listCounteringPowers([request.power], "source").flatMap(
        (power) => {
          const source = {
            participantId: sourceActorId,
            powerId: power.powerId,
            effectId: power.effectId,
          };
          if (
            request.effectId !== source.effectId ||
            counteringConditions(
              encounter.state,
              encounter.session,
              subjectId,
              source,
            ).length === 0
          )
            return [];
          return [
            {
              source,
              subjectId,
              label: `${encounter.state.participants[subjectId]?.label ?? subjectId} · ${power.label} de ${sourceParticipant.label}`,
            },
          ];
        },
      );
    });
    const persistentTargets = listPersistentCounteringManifestations(
      encounter.state,
    ).flatMap(({ reference, label }) => {
      if (
        reference.participantId === actorId ||
        !participantOwner(encounter, reference.participantId) ||
        !participantOwner(encounter, reference.subjectId)
      )
        return [];
      const { kind, occurrenceId, subjectId, ...source } = reference;
      const timing =
        kind === "secondary"
          ? "Efeito secundário pendente"
          : "Concentração ativa";
      return [
        {
          source,
          subjectId,
          manifestation: { kind, occurrenceId },
          label: `${encounter.state.participants[subjectId]?.label ?? subjectId} · ${label} · ${timing}`,
        },
      ];
    });
    const offered = [...targets, ...persistentTargets];
    const allowed = scope && tx ? (await Promise.all(offered.map(async (target) =>
      await canReadCounteringSubject(db, tx, encounter, uid, target.source.participantId, target.subjectId) ? target : null,
    ))).filter((target) => target !== null) : offered;
    return NextResponse.json({
      actorId,
      counters: listCounteringPowers(
        counters.filter((power) =>
          isEncounterDevicePowerAvailable(
            encounter.state,
            encounter.session,
            actorId,
            power.id,
          ),
        ),
        "counter",
      ),
      targets: allowed,
    }, noStore);
    };
    return version === undefined ? await loadOptions() : await db.runTransaction(loadOptions, { readOnly: true });
  } catch (cause) {
    return failure(cause);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser(request);
    const { uid } = user;
    const version = readGmTurnVersion(request, fail);
    const command = parseCounteringCommand(
      await request.json().catch(() => null),
    );
    if (version !== undefined && command.action !== "propose" &&
        command.action !== "declare-damage" && command.action !== "withdraw-damage" && command.action !== "propose-interrupt")
      throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    // Draw only for a new decision; reuse those draws if Firestore retries.
    const rolls: number[] = [];
    const result = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, uid, transaction);
      const table = await transaction.get(ref);
      await assertTableAccess(db, transaction, table.data(), version === undefined ? { uid } : user,
        () => fail(404, "Encontro não encontrado."), table.data()?.adminId === uid);
      const encounter = requireEncounter(encounterId, table, uid, version !== undefined && user.isAdministrator);
      assertEncounterMutationAllowed(encounter.state);
      const audit = await prepareCombatAudit(transaction, ref, encounter, table.data() ?? {}, user,
        "countering-" + command.action, request, command, fail);
      let state = encounter.state;
      let session = encounter.session;
      let result;
      let ownDice: OwnDice | undefined;
      let writtenVersion: { version: number; updatedAt: Date } | undefined;
      if (command.action === "declare-damage") {
        const input = command.input;
        const scope = version === undefined ? undefined
          : await authorizeGmActiveTurnSheet(db, transaction, encounter, user, version, fail);
        if (scope && (scope.participantId !== input.incoming.participantId ||
            !await canReadCounteringSubject(db, transaction, encounter, uid, input.incoming.participantId, input.subjectId)))
          throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        const ownerId = scope?.ownerId ?? uid;
        if (!scope && participantOwner(encounter, input.incoming.participantId)?.userId !== uid)
          throw new HttpError(
            403,
            "Só o titular pode anunciar o próprio ataque.",
          );
        const known = session.counteringDeclarations?.find(({ id }) => id === input.id);
        if (scope && known) {
          const authority = await readCounteringDeclarationAuthority(db, transaction, ref, table.data(), encounter, known);
          if (authority.kind === "revoked" || (authority.kind === "delegated" && authority.requestedBy !== uid))
            throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        }
        const power = known
          ? undefined
          : await resolveActiveSheetPower(
              db,
              transaction,
              encounter,
              input.incoming,
            );
        if (
          power &&
          !listCharacterDamageAttackOptions({ powers: [power] }).some(
            (option) =>
              option.powerId === power.id &&
              option.effectId === input.incoming.effectId,
          )
        )
          throw new HttpError(
            400,
            "O poder não oferece um Dano direto compatível.",
          );
        ({ session, declaration: result } = declareIncomingDamage(
          state,
          session,
          input,
          ownerId,
          power,
        ));
        if (!known && scope && scope.ownerId !== uid) {
          transaction.set(counteringDeclarationAuthority(ref, input.id), {
            ownerId, sheetId: scope.sheet.id, actorId: scope.participantId, requestedBy: uid,
          });
        }
      } else if (command.action === "withdraw-damage") {
        const declaration = session.counteringDeclarations?.find(
          ({ id }) => id === command.id,
        );
        if (!declaration) throw fail(404, "Anúncio não encontrado.");
        if (version !== undefined && encounter.version !== version)
          throw fail(409, "A mesa mudou. Recarregue o anúncio.");
        const bound = await readCounteringDeclarationAuthority(db, transaction, ref, table.data(), encounter, declaration);
        const canCancelDelegation = bound.kind !== "owner" && user.isAdministrator &&
          (uid === encounter.adminId || uid === bound.requestedBy);
        if (declaration.ownerId !== uid && !canCancelDelegation) throw fail(404, "Anúncio não encontrado.");
        const retiredInterrupts: string[] = [];
        if (bound.kind === "revoked" && declaration.status === "announced") {
          for (const row of session.counteringInterrupts ?? []) {
            if (row.declarationId === declaration.id && (row.status === "approved" || row.status === "pending")) {
              ({ encounter: state, session } = adjudicateCounteringInterrupt({
                encounter: state, session, id: row.id, approve: false, masterId: uid,
              }));
              retiredInterrupts.push(row.id);
            }
          }
        }
        if (
          declaration.status === "announced" &&
          session.counteringInterrupts?.some(
            (row) =>
              row.declarationId === declaration.id &&
              (isPendingCounteringInterruptLive(state, row) ||
                (row.status === "approved" &&
                  row.authorizedTurn ===
                    `${state.round}:${state.activeParticipantId}`)),
          )
        )
          throw new HttpError(
            409,
            "O mestre precisa encerrar a resposta vinculada antes de retirar este anúncio.",
          );
        result =
          declaration.status === "announced"
            ? { ...declaration, status: "withdrawn" as const }
            : declaration;
        if (result !== declaration) {
          session = replaceCounteringDeclaration(session, result);
          if (bound.kind !== "owner") transaction.delete(bound.authority);
          for (const id of retiredInterrupts) transaction.delete(counteringInterruptAuthority(ref, id));
        }
      } else if (command.action === "propose-interrupt") {
        const input = command.input;
        const scope = version === undefined ? undefined : await authorizeScopedCounteringActor(
          db, transaction, encounter, user, version, input.counter.participantId, input.declarationId,
        );
        if (scope && (scope.participantId !== input.counter.participantId ||
            (input.method === "ready" && encounter.state.activeParticipantId !== scope.participantId) ||
            !await canReadCounteringSubject(db, transaction, encounter, uid, input.incoming.participantId, input.subjectId)))
          throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        if (!scope && participantOwner(encounter, input.counter.participantId)?.userId !== uid)
          throw new HttpError(
            403,
            "Só o titular pode escolher a reação da própria ficha.",
          );
        const known = session.counteringInterrupts?.find(({ id }) => id === input.id);
        if (scope && known) {
          const bound = await readCounteringInterruptAuthority(db, transaction, ref, table.data(), encounter, known);
          if (bound.kind === "revoked" || (bound.kind === "delegated" && bound.requestedBy !== uid))
            throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        }
        if (!known) {
          const declaration = requireCounteringDeclaration(state, session, {
            id: input.declarationId!,
            incoming: input.incoming,
            subjectId: input.subjectId,
          });
          const bound = await readCounteringDeclarationAuthority(db, transaction, ref, table.data(), encounter, declaration);
          if (bound.kind === "revoked") throw fail(409, TABLETOP_GM_SHEET_UNAVAILABLE);
        }
        const power = known
          ? undefined
          : await resolveActiveSheetPower(
              db,
              transaction,
              encounter,
              input.counter,
            );
        ({
          encounter: state,
          session,
          receipt: result,
        } = proposeCounteringInterrupt(state, session, input, scope?.ownerId ?? uid, power));
        if (scope && !known && scope.ownerId !== uid) {
          transaction.set(counteringInterruptAuthority(ref, input.id), {
            ownerId: scope.ownerId, sheetId: scope.sheet.id, actorId: scope.participantId, requestedBy: uid,
          });
        }
      } else if (
        command.action === "approve-interrupt" ||
        command.action === "reject-interrupt"
      ) {
        if (encounter.adminId !== uid)
          throw new HttpError(403, "Só o mestre pode julgar a reação.");
        const pending = session.counteringInterrupts?.find(
          ({ id }) => id === command.id,
        );
        if (!pending)
          throw new HttpError(404, "Pedido reativo não encontrado.");
        let approve = command.action === "approve-interrupt";
        const authority = (pending.status === "pending" || pending.status === "approved")
          ? await readCounteringInterruptAuthority(db, transaction, ref, table.data(), encounter, pending)
          : undefined;
        if (authority?.kind === "revoked") approve = false;
        const declaration = approve && pending.status === "pending" ? requireCounteringDeclaration(state, session, {
          id: pending.declarationId!,
          incoming: pending.incoming,
          subjectId: pending.subjectId,
        }) : undefined;
        if (declaration) {
          const bound = await readCounteringDeclarationAuthority(db, transaction, ref, table.data(), encounter, declaration);
          if (bound.kind === "revoked") approve = false;
        }
        let powers;
        if (approve && declaration) {
          const owners = [
            pending.counter.participantId,
            pending.incoming.participantId,
            pending.subjectId,
          ].flatMap((id) => {
            const owner = participantOwner(encounter, id);
            return owner ? [owner.userId] : [];
          });
          await assertAccountsNotUnderErasure(db, owners, transaction);
          const [counterPower, incomingPower] = await Promise.all([
            resolveActiveSheetPower(
              db,
              transaction,
              encounter,
              pending.counter,
            ),
            resolveActiveSheetPower(
              db,
              transaction,
              encounter,
              pending.incoming,
            ),
          ]);
          if (
            !sameCounteringDescriptors(
              getEffectDescriptors(incomingPower, pending.incoming.effectId),
              declaration.descriptors,
            )
          )
            throw new HttpError(
              409,
              "Os descritores do anúncio mudaram; retire e anuncie novamente.",
            );
          powers = { counterPower, incomingPower };
        }
        ({
          encounter: state,
          session,
          receipt: result,
        } = adjudicateCounteringInterrupt({
          encounter: state,
          session,
          id: command.id,
          approve,
          masterId: uid,
          powers,
        }));
        if (!approve && authority && authority.kind !== "owner") transaction.delete(authority.authority);
      } else if (command.action === "propose") {
        const scope = version === undefined ? undefined
          : await authorizeGmActiveTurnSheet(db, transaction, encounter, user, version, fail);
        if (scope && (scope.participantId !== command.input.counter.participantId ||
          !await canReadCounteringSubject(db, transaction, encounter, uid, command.input.source.participantId, command.input.subjectId)))
          throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        if (
          !scope && participantOwner(encounter, command.input.counter.participantId)
            ?.userId !== uid
        ) {
          throw new HttpError(
            403,
            "Só o titular pode propor contraposição por essa ficha.",
          );
        }
        const known = session.counteringRecords?.some(
          (entry) => entry.id === command.input.id,
        );
        const powers = known
          ? null
          : await resolvePowers(db, transaction, encounter, command.input);
        ({ session, record: result } = prepareCountering(
          state,
          session,
          command.input,
          uid,
          powers?.counter,
          powers?.source,
        ));
        if (scope && !known) {
          transaction.set(ref.collection("actionAuthority").doc(`countering:${command.input.id}`), {
            ownerId: scope.ownerId, sheetId: scope.sheet.id, actorId: scope.participantId, requestedBy: uid,
          });
        }
      } else {
        if (encounter.adminId !== uid)
          throw new HttpError(
            403,
            "Só o GM deste encontro pode julgar contraposições.",
          );
        const pending = session.counteringRecords?.find(
          (entry) => entry.id === command.id,
        );
        if (!pending) throw new HttpError(404, "Pedido não encontrado.");
        const authorityRef = ref.collection("actionAuthority").doc(`countering:${command.id}`);
        const authority = pending.status === "pending" ? await transaction.get(authorityRef) : undefined;
        let approve = command.action === "approve";
        if (approve && pending.status === "pending") {
          const bound = authority?.data();
          const currentOwner = participantOwner(encounter, pending.counter.participantId);
          if (bound || currentOwner?.userId !== pending.submittedBy) {
            // Only an authorization written with this exact pending operation
            // may delegate. A changed role, sheet, or target ends it without rolling.
            const scope = bound && bound.requestedBy === pending.submittedBy &&
              await allowsTableAccess(db, transaction, table.data(), { uid: pending.submittedBy, isAdministrator: true })
              ? await readGmTabletopParticipantSheet(db, transaction, encounter, pending.submittedBy, pending.counter.participantId)
              : null;
            approve = Boolean(scope && bound && scope.ownerId === bound.ownerId &&
              scope.sheet.id === bound.sheetId && scope.participantId === bound.actorId &&
              await canReadCounteringSubject(db, transaction, encounter, pending.submittedBy, pending.source.participantId, pending.subjectId));
          }
        }
        if (approve && pending.status === "pending") {
          const owners = [
            pending.counter.participantId,
            pending.source.participantId,
            pending.subjectId,
          ].flatMap((id) => {
            const owner = participantOwner(encounter, id);
            return owner ? [owner.userId] : [];
          });
          await assertAccountsNotUnderErasure(db, owners, transaction);
        }
        const powers =
          approve && pending.status === "pending"
            ? await resolvePowers(db, transaction, encounter, pending)
            : null;
        let draw = 0;
        const adjudication = decideCountering(
          state,
          session,
          command.id,
          approve,
          powers,
          audit.roll(() => {
            const index = draw++;
            return (rolls[index] ??= randomInt(1, 21));
          }),
        );
        ({ state, session, record: result } = adjudication);
        if (encounter.tabletop && approve && user.isAdministrator) {
          ownDice = projectAdjudicatedCounteringDice(adjudication.record, draw);
        }
        if (authority?.exists) transaction.delete(authorityRef);
      }
      if (state !== encounter.state || session !== encounter.session) {
        const persisted = {
          state,
          session,
          version: encounter.version + 1,
          updatedAt: new Date(),
        };
        audit.record(persisted);
        transaction.update(ref, persisted);
        writtenVersion = { version: persisted.version, updatedAt: persisted.updatedAt };
      }
      return { record: result, ownDice, writtenVersion };
    });
    if (result.writtenVersion) scheduleOwnDice(ref, user, result.writtenVersion, result.ownDice);
    return NextResponse.json({ record: result.record }, noStore);
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    return failure(cause);
  }
}
