import { createHash } from "node:crypto";
import { EFFECTS } from "@/lib/powers/effects";
import { getHandbookModifierDefinition } from "@/modules/powers/domain/handbook-modifier-catalog";
import type { Effect, EffectOptions, ModifierInstance, Power } from "@/modules/powers/domain/types";
import { isInventoryKey } from "./inventory-media-reference";

export interface CanonicalPowerSelection {
  id: string;
  name: string;
  rank: number;
  effectIds: string[];
  descriptors: string[];
  modifiers: Array<{
    id: string;
    modifierId: string;
    appliesTo?: string[];
    options?: { rank?: number; removableMode?: "normal" | "easy"; indestructible?: boolean };
  }>;
  effectOptions?: Record<string, Pick<EffectOptions, "rank" | "action" | "range" | "duration" | "attackProfileSkillId">>;
  alternatives?: Array<Omit<CanonicalPowerSelection, "alternatives">>;
}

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
const text = (v: unknown, size: number): v is string => typeof v === "string" && !!v.trim() && v.length <= size;
const validOptions = (v: unknown, definition: Effect): v is EffectOptions => {
  if (!record(v) || !knownKeys(v, ["rank", "action", "range", "duration", "attackProfileSkillId"])) return false;
  return (v.rank === undefined || positiveInt(v.rank)) &&
    (v.action === undefined || v.action === definition.action) &&
    (v.range === undefined || v.range === definition.range) &&
    (v.duration === undefined || v.duration === definition.duration) &&
    (v.attackProfileSkillId === undefined || v.attackProfileSkillId === null || isInventoryKey(v.attackProfileSkillId));
};

function parseModifier(input: unknown): ModifierInstance | undefined {
  if (!record(input) || !knownKeys(input, ["id", "modifierId", "appliesTo", "options"]) ||
      !isInventoryKey(input.id) || !isInventoryKey(input.modifierId)) return;
  const modifier = getHandbookModifierDefinition(input.modifierId);
  if (!modifier || (input.appliesTo !== undefined &&
      (!Array.isArray(input.appliesTo) || !input.appliesTo.every(isInventoryKey)))) return;
  let options: Record<string, unknown> | undefined;
  if (input.options !== undefined) {
    const raw = input.options;
    if (!record(raw)) return;
    if (modifier.id === "removivel") {
      if (!knownKeys(raw, ["removableMode", "indestructible"]) ||
          (raw.removableMode !== undefined && raw.removableMode !== "normal" && raw.removableMode !== "easy") ||
          (raw.indestructible !== undefined && typeof raw.indestructible !== "boolean")) return;
      options = raw;
    } else {
      if (!knownKeys(raw, ["rank"]) || (raw.rank !== undefined && !positiveInt(raw.rank))) return;
      // The flat catalog examples charge one PP per purchased modifier rank.
      const flatByRank = ["acurado", "alcance", "penetrante"].includes(modifier.id);
      options = { ...raw, ...(flatByRank ? { costPerRank: raw.rank ?? 1 } : {}) };
    }
  }
  return {
    id: input.id,
    modifierId: modifier.id,
    modifier: { ...modifier },
    ...(Array.isArray(input.appliesTo) ? { appliesTo: input.appliesTo } : {}),
    ...(options ? { options } : {}),
  };
}

function parsePower(input: unknown, isMember = false): Power | undefined {
  if (!record(input) || !knownKeys(input, ["id", "name", "rank", "effectIds", "modifiers",
    "descriptors", "effectOptions", "alternatives"]) ||
    !isInventoryKey(input.id) || !text(input.name, 160) || !positiveInt(input.rank) ||
    !Array.isArray(input.effectIds) || !input.effectIds.length || input.effectIds.length > 16 ||
    !Array.isArray(input.descriptors) || input.descriptors.length > 32 ||
    !input.descriptors.every((entry) => text(entry, 120)) ||
    !Array.isArray(input.modifiers) || input.modifiers.length > 32) return;
  const effects = input.effectIds.map((id) => EFFECTS.find((effect) => effect.id === id));
  const modifiers = input.modifiers.map(parseModifier);
  if (effects.some((effect) => !effect) || modifiers.some((modifier) => !modifier)) return;
  let alternatives: Power[] | undefined;
  if (input.alternatives !== undefined) {
    if (isMember || !Array.isArray(input.alternatives) || input.alternatives.length > 16) return;
    const parsed = input.alternatives.map((member) => parsePower(member, true));
    if (parsed.some((member) => !member)) return;
    alternatives = parsed.flatMap((member) => member ? [member] : []);
  }
  const effectOptions: Record<string, EffectOptions> = {};
  if (input.effectOptions !== undefined) {
    if (!record(input.effectOptions)) return;
    for (const [id, value] of Object.entries(input.effectOptions)) {
      const definition = effects.find((effect) => effect?.id === id);
      if (!definition || !validOptions(value, definition)) return;
      effectOptions[id] = value;
    }
  }
  return {
    id: input.id, name: input.name, rank: input.rank,
    effects: effects.flatMap((effect) => effect ? [{ ...effect }] : []),
    modifiers: modifiers.flatMap((modifier) => modifier ? [modifier] : []),
    descriptors: input.descriptors,
    ...(Object.keys(effectOptions).length ? { effectOptions } : {}),
    ...(alternatives?.length ? { alternatives } : {}),
  };
}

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
  const power = parsePower(change.power);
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
