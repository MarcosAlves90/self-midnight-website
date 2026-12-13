import { createHash } from "node:crypto";
import type { Power } from "@/modules/powers/domain/types";
import { isInventoryKey } from "./inventory-media-reference";

import { parseCanonicalPowerSelection, type CanonicalPowerSelection } from "./canonical-power-selection";
export type { CanonicalPowerSelection } from "./canonical-power-selection";

export interface CanonicalInventoryWireIntent {
  operationId: string;
  quote: { unit: "EP" | "PP"; points: number };
  powerChange?: { type: "add" | "replace"; power: CanonicalPowerSelection };
}

export interface CanonicalInventoryIntent {
  operationId: string;
  quote: { unit: "EP" | "PP"; points: number };
  powerChange?: { type: "add" | "replace"; power: Power };
}

type SavedReceipt = { key: string; fingerprint: string; committedVersion: number };

const positiveInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const knownKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((k) => keys.includes(k));

/** Wire choices are IDs, not client-authored effect or modifier definitions. */
export function parseCanonicalInventoryIntent(input: unknown): CanonicalInventoryIntent | undefined {
  if (!record(input) || !knownKeys(input, ["operationId", "quote", "powerChange"]) ||
      !isInventoryKey(input.operationId) || !record(input.quote) ||
      !knownKeys(input.quote, ["unit", "points"]) ||
      (input.quote.unit !== "EP" && input.quote.unit !== "PP") || !positiveInt(input.quote.points)) return;
  const quote = { unit: input.quote.unit, points: input.quote.points } as const;
  if (input.powerChange === undefined) return { operationId: input.operationId, quote };
  const change = input.powerChange;
  if (!record(change) || !knownKeys(change, ["type", "power"]) ||
      (change.type !== "add" && change.type !== "replace")) return;
  const power = parseCanonicalPowerSelection(change.power);
  if (power) return { operationId: input.operationId, quote, powerChange: { type: change.type, power } };
}

const sha = (value: string) => createHash("sha256").update(value).digest("hex");

export const canonicalInventoryReceiptKey = (actorId: string, operationId: string) =>
  sha(JSON.stringify([actorId, operationId]));

export function canonicalInventoryFingerprint(version: number, mutation: unknown): string {
  return sha(JSON.stringify([version, mutation], (_key, value: unknown) =>
    record(value)
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
      : value));
}

export function readCanonicalInventoryReceipts(value: unknown): SavedReceipt[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((receipt) => record(receipt) &&
    typeof receipt.key === "string" && /^[a-f0-9]{64}$/.test(receipt.key) &&
    typeof receipt.fingerprint === "string" && /^[a-f0-9]{64}$/.test(receipt.fingerprint) &&
    positiveInt(receipt.committedVersion)
    ? [{ key: receipt.key, fingerprint: receipt.fingerprint, committedVersion: receipt.committedVersion }]
    : []).slice(-32);
}
