import { after } from "next/server";
import type { DocumentReference } from "firebase-admin/firestore";
import type { AttackResolution, TeamAttackResolution } from "@/modules/combat-resolution";
import { prepareDiceReceipt, tabletopDiceAvailable, validD20Faces } from "./tabletop-dice-receipts";
import { readDiceTableAccess } from "./tabletop-dice-settings";

import type { CounteringRecord } from "@/modules/encounter-countering/countering-types";

export type OwnDice = { faces: number[]; subjectIds: string[] };
type Actor = { uid: string; isAdministrator: boolean };

type AttackExecution = { resolution: AttackResolution; defenseless?: { mode: string } };
type OwnAttackEngine =
  | { attack: { execution: AttackExecution } }
  | { attacks: readonly { attack: { resolution: AttackResolution } }[] };

function extractFace(resolution: AttackResolution | undefined) {
  if (!resolution?.request || !resolution.check?.request ||
      resolution.request.attackRollSource || resolution.check.request.rollSource) return [];
  const face = resolution.check.request.d20;
  return validD20Faces([face]) ? [face] : [];
}

/** A resolved actor check is eligible, not a result total or a defender's draw. */
export function projectOwnAttackExecutionDice(execution: AttackExecution | undefined, actorId: string): OwnDice | undefined {
  const faces = execution && execution.defenseless?.mode !== "routine" ? extractFace(execution.resolution) : [];
  return validD20Faces(faces) ? { faces, subjectIds: [actorId] } : undefined;
}

/** Recoil is the same attacker's own save, not the target's resistance. */
export function projectOwnAttackWithRecoilDice(
  execution: AttackExecution, actorId: string, recoilFace?: number,
): OwnDice | undefined {
  const faces = projectOwnAttackExecutionDice(execution, actorId)?.faces ?? [];
  if (recoilFace !== undefined && validD20Faces([recoilFace])) faces.push(recoilFace);
  return validD20Faces(faces) ? { faces, subjectIds: [actorId] } : undefined;
}

/** An explicitly classified command expected to consume exactly one die.
 * This is independent of the audit journal, and rejects empty/future multi-draw paths. */
export function projectOwnSingleCheckDice(faces: readonly number[], subjectId: string): OwnDice | undefined {
  return faces.length === 1 && validD20Faces(faces) ? { faces: [...faces], subjectIds: [subjectId] } : undefined;
}

/** Disarm may consume an initiating attack and an initiating opposed die. */
export function projectOwnDisarmDice(faces: readonly number[], subjectId: string): OwnDice | undefined {
  return faces.length <= 2 && validD20Faces(faces) ? { faces: [...faces], subjectIds: [subjectId] } : undefined;
}

/** Private multi-subject adjudication, already restricted to an authorized GM.
 * Only an explicit non-secret command may use this projection. */
export function projectPrivateAdjudicationDice(
  faces: readonly number[], subjectIds: readonly string[],
): OwnDice | undefined {
  return subjectIds.length > 0 && subjectIds.length <= 128 && validD20Faces(faces)
    ? { faces: [...faces], subjectIds: [...subjectIds] } : undefined;
}

/** The checked touch and the healing check are both performed by the healer.
 * On a touch miss only its die was consumed; a purely automatic mode has none. */
export function projectOwnCureDice(faces: readonly number[], mode: string | undefined, subjectId: string): OwnDice | undefined {
  if (mode === "at-distance") {
    return faces.length <= 2 && validD20Faces(faces) ? { faces: [...faces], subjectIds: [subjectId] } : undefined;
  }
  switch (mode) {
    case undefined:
    case "area":
    case "empathetic":
    case "energizing":
    case "at-perception":
    case "affliction-recovery":
    case "resurrection":
      return projectOwnSingleCheckDice(faces, subjectId);
    default:
      return undefined;
  }
}

/** An adjudication already returns these dice to the approving GM. Do not
 * send them on a proposal, a rejection/replay, or in any shared receipt. */
export function projectAdjudicatedCounteringDice(record: CounteringRecord, drawn: number): OwnDice | undefined {
  if (record.status !== "resolved" || !record.result) return;
  const { firstD20, secondD20, tieBreakD20 } = record.result;
  const faces = [firstD20, secondD20, ...(tieBreakD20 === undefined ? [] : [tieBreakD20])];
  if (drawn !== faces.length || !validD20Faces(faces)) return;
  return { faces, subjectIds: [record.counter.participantId, record.source.participantId, record.subjectId] };
}

/** Preserve only the requesting participant's own attack check from a team
 * action. Membership in that action never grants access to other faces. */
export function projectOwnTeamAttackDice(resolution: TeamAttackResolution, actorId: string): OwnDice | undefined {
  const own = resolution.members.filter(({ request }) => request.attack.attackerId === actorId);
  if (own.length !== 1 || !own[0].attack) return;
  return projectOwnAttackExecutionDice({ resolution: own[0].attack }, actorId);
}

/** Exactly the requesting attacker's actual dice, never opposed defenses,
 * resistance, environmental or countering draws. An area branch can roll
 * only defenses; don't make it look like the requester rolled those dice. */
export function projectOwnAttackDice(engine: unknown, actorId: string): OwnDice | undefined {
  if (!engine || typeof engine !== "object") return;
  const source = engine as OwnAttackEngine;
  if ("attack" in source) return projectOwnAttackExecutionDice(source.attack?.execution, actorId);
  const faces = "attacks" in source && Array.isArray(source.attacks)
    ? source.attacks.slice(0, 129).flatMap((item) => extractFace(item?.attack?.resolution))
    : [];
  return validD20Faces(faces) ? { faces, subjectIds: [actorId] } : undefined;
}

async function publishOwnDice(
  ref: DocumentReference, actor: Actor, version: number, committedAt: Date, candidate: OwnDice,
) {
  if (!tabletopDiceAvailable() || Date.now() - committedAt.getTime() > 4_000) return;
  const db = ref.firestore;
  await db.runTransaction(async (tx) => {
    const { raw } = await readDiceTableAccess(db, tx, ref, actor);
    if (raw.version !== version) return;
    const stage = await prepareDiceReceipt(tx, ref, { rollerId: actor.uid,
      rollerRole: actor.isAdministrator ? "gm" : "player", audience: "roller-only" }, version - 1, version);
    stage?.(version, candidate.faces, candidate.faces.length, candidate.subjectIds);
  });
}

/** Keep optional presentation out of the mutation result and its error path. */
export function scheduleOwnDice(
  ref: DocumentReference, actor: Actor, encounter: { version: number; updatedAt: Date }, dice: OwnDice | undefined,
) {
  if (!dice || !tabletopDiceAvailable()) return;
  try {
    after(async () => {
      try { await publishOwnDice(ref, actor, encounter.version, encounter.updatedAt, dice); }
      catch (error) { console.warn("[TabletopDice] Optional private dice publication failed", error); }
    });
  } catch (error) {
    console.warn("[TabletopDice] Optional private dice publication was not scheduled", error);
  }
}
