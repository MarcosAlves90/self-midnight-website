import { randomUUID } from "node:crypto";
import { FieldValue, Timestamp, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { diceViewerPreference } from "@/lib/tabletop-dice-storage";
import { isTabletopAccountDocumentId } from "@/lib/tabletop-account-access";
import type { DiceRollScope } from "@/modules/tabletop-dice/presentation-policy";

export const DICE_RECEIPTS = "diceReceipts";
export const DICE_RECEIPT_LIMIT = 16;
export const DICE_FRESHNESS_MS = 8_000;
const D20_COUNT_LIMIT = 128;

export type DiceReceipt = DiceRollScope & {
  id: string;
  faces: number[];
  subjectIds: string[];
};

/** This is an independent, optional projection, not part of the audit journal. */
export function tabletopDiceAvailable() {
  return process.env.MIDNIGHT_TABLETOP_DICE_ENABLED !== "false";
}

export function validD20Faces(faces: unknown): faces is number[] {
  return Array.isArray(faces) && faces.length > 0 && faces.length <= D20_COUNT_LIMIT &&
    faces.every((face: unknown) => typeof face === "number" && Number.isInteger(face) && face >= 1 && face <= 20);
}

export function projectDiceReceipt(data: Record<string, unknown>): DiceReceipt | undefined {
  const { id, rollerId, rollerRole, audience, gmSharingAtRoll, faces, subjectIds } = data;
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id) || !isTabletopAccountDocumentId(rollerId) ||
      (rollerRole !== "gm" && rollerRole !== "player") ||
      (audience !== "roller-only" && audience !== "eligible-table") ||
      typeof gmSharingAtRoll !== "boolean" || !validD20Faces(faces) ||
      !Array.isArray(subjectIds) || subjectIds.length > D20_COUNT_LIMIT ||
      subjectIds.some((subject: unknown) => typeof subject !== "string" || !subject || subject.length > 256)) return;
  return { id, rollerId, rollerRole, audience, gmSharingAtRoll, faces, subjectIds };
}

/** Time advances on every poll; the action-version floor stays fixed for the
 * connection. Deferred writes from actions committed before its first poll
 * must not be presented, but newer actions can be published out of order. */
export function encodeDiceCursor(at: Timestamp, afterVersion: number) {
  return at.seconds + "." + at.nanoseconds.toString().padStart(9, "0") + "." + afterVersion;
}

export function parseDiceCursor(value: string, now: Timestamp, version: number) {
  if (!/^\d{1,12}\.\d{9}\.\d{1,16}$/.test(value)) return;
  const [second, nano, anchor] = value.split(".");
  const seconds = Number(second), afterVersion = Number(anchor);
  if (!Number.isSafeInteger(afterVersion) || afterVersion > version ||
      seconds > now.seconds || seconds < now.seconds - 9) return;
  const at = new Timestamp(seconds, Number(nano));
  const ageNanos = (now.seconds - at.seconds) * 1_000_000_000 + now.nanoseconds - at.nanoseconds;
  if (ageNanos < 0 || ageNanos > DICE_FRESHNESS_MS * 1_000_000) return;
  return { at, afterVersion };
}

export async function captureDiceSharingAtRoll(tx: Transaction, table: DocumentReference, gmId: string) {
  if (!tabletopDiceAvailable()) return false;
  try {
    return (await tx.get(diceViewerPreference(table.firestore, gmId))).data()?.shareOwnRolls === true;
  } catch (error) {
    console.warn("[TabletopDice] Could not authorize broadcasting at roll time", error);
    return false;
  }
}

/** Prepare before writes, publish only after the authoritative action succeeds.
 * An unclassified result must never call this as an eligible-table receipt. */
export async function prepareDiceReceipt(
  tx: Transaction, table: DocumentReference,
  requested: Omit<DiceRollScope, "gmSharingAtRoll">,
  beforeVersion: number,
  idempotentVersion?: number,
  sharingAtResolution = false,
) {
  if (!tabletopDiceAvailable()) return;
  let scope: DiceRollScope = { ...requested, gmSharingAtRoll: false };
  if (requested.rollerRole === "gm" || requested.audience === "roller-only") {
    const prefs = (await tx.get(diceViewerPreference(table.firestore, requested.rollerId))).data();
    const gmSharingAtRoll = requested.rollerRole === "gm" && sharingAtResolution && prefs?.shareOwnRolls === true;
    scope = { ...scope, gmSharingAtRoll };
    // No audience for this private/non-broadcast roll unless the roller opted in.
    if (prefs?.enabled !== true && !(requested.audience === "eligible-table" && gmSharingAtRoll)) return;
  }
  if (idempotentVersion !== undefined) {
    const slot = table.collection(DICE_RECEIPTS).doc(String(idempotentVersion % DICE_RECEIPT_LIMIT));
    const occupied = (await tx.get(slot)).data()?.version;
    if (typeof occupied === "number" && occupied >= idempotentVersion) return;
  }
  const id = randomUUID();
  return (version: unknown, faces: number[], count: number, subjects: Iterable<string>) => {
    if (typeof version !== "number" || !Number.isSafeInteger(version) || version <= beforeVersion ||
        (idempotentVersion !== undefined && version !== idempotentVersion) ||
        count !== faces.length || !validD20Faces(faces)) return;
    const subjectIds = [...new Set(subjects)];
    if (subjectIds.length > D20_COUNT_LIMIT || subjectIds.some((s) => !s || s.length > 256)) return;
    const slot = String(version % DICE_RECEIPT_LIMIT);
    tx.set(table.collection(DICE_RECEIPTS).doc(slot), {
      id, ...scope, version, faces, subjectIds,
      occurredAt: FieldValue.serverTimestamp(),
      // Configure TTL in production as hygiene; access expires independently.
      expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
    });
  };
}
