import type { DocumentReference } from "firebase-admin/firestore";
import type { AttackResolution } from "@/modules/combat-resolution";
import { prepareDiceReceipt, tabletopDiceAvailable, validD20Faces } from "./tabletop-dice-receipts";
import { readDiceTableAccess } from "./tabletop-dice-settings";

type AttackFace = { faces: number[]; subjectIds: string[] };
type Actor = { uid: string; isAdministrator: boolean };

type OwnAttackEngine =
  | { attack: { execution: { resolution: AttackResolution; defenseless?: { mode: string } } } }
  | { attacks: readonly { attack: { resolution: AttackResolution } }[] };

function extractFace(resolution: AttackResolution | undefined) {
  if (!resolution || resolution.request.attackRollSource || resolution.check.request.rollSource) return [];
  const face = resolution.check.request.d20;
  return validD20Faces([face]) ? [face] : [];
}

/** Exactly the requesting attacker's actual dice, never opposed defenses,
 * resistance, environmental or countering draws. An area branch can roll
 * only defenses; don't make it look like the requester rolled those dice. */
export function projectOwnAttackDice(engine: unknown, actorId: string): AttackFace | undefined {
  if (!engine || typeof engine !== "object") return;
  const source = engine as OwnAttackEngine;
  const faces = "attack" in source && source.attack?.execution
    ? source.attack.execution.defenseless?.mode === "routine" ? [] : extractFace(source.attack.execution.resolution)
    : "attacks" in source && Array.isArray(source.attacks)
      ? source.attacks.slice(0, 129).flatMap((item) => extractFace(item.attack?.resolution))
      : [];
  return validD20Faces(faces) ? { faces, subjectIds: [actorId] } : undefined;
}

export async function publishOwnAttackDice(
  ref: DocumentReference, actor: Actor, version: number, committedAt: Date, candidate: AttackFace,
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
