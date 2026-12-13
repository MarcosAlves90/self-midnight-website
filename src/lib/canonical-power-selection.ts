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
  notes?: string;
  primaryArrangementName?: string;
  primaryArrangementDescriptors?: string[];
  effectDescriptors?: Record<string, string[]>;
  modifiers: Array<{
    id: string;
    modifierId: string;
    appliesTo?: string[];
    customDescription?: string;
    options?: { rank?: number; removableMode?: "normal" | "easy"; indestructible?: boolean };
  }>;
  effectOptions?: Record<string, Pick<EffectOptions, "rank" | "action" | "range" | "duration" | "attackProfileSkillId" | "customName" | "description" | "sub">>;
  alternatives?: Array<Omit<CanonicalPowerSelection, "alternatives">>;
}

const positiveInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const knownKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((k) => keys.includes(k));
const text = (v: unknown, size: number): v is string => typeof v === "string" && !!v.trim() && v.length <= size;
const narrative = (s: unknown, max: number): s is string => typeof s === "string" && s.length <= max;
const descriptorList = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 32 && v.every((entry) => text(entry, 120));
const validOptions = (v: unknown, definition: Effect): v is EffectOptions => {
  if (!record(v) || !knownKeys(v, ["rank", "action", "range", "duration", "attackProfileSkillId", "customName", "description", "sub"])) return false;
  return (v.rank === undefined || positiveInt(v.rank)) &&
    (v.action === undefined || v.action === definition.action) &&
    (v.range === undefined || v.range === definition.range) &&
    (v.duration === undefined || v.duration === definition.duration) &&
    (v.attackProfileSkillId === undefined || v.attackProfileSkillId === null || isInventoryKey(v.attackProfileSkillId)) &&
    (v.customName === undefined || narrative(v.customName, 160)) &&
    (v.description === undefined || narrative(v.description, 2000)) &&
    (v.sub === undefined || narrative(v.sub, 160));
};

function parseModifier(input: unknown): ModifierInstance | undefined {
  if (!record(input) || !knownKeys(input, ["id", "modifierId", "appliesTo", "options", "customDescription"]) ||
      !isInventoryKey(input.id) || !isInventoryKey(input.modifierId) ||
      (input.customDescription !== undefined && !narrative(input.customDescription, 2000))) return;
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
    ...(typeof input.customDescription === "string" ? { customDescription: input.customDescription } : {}),
    ...(options ? { options } : {}),
  };
}

export function parseCanonicalPowerSelection(input: unknown, isMember = false): Power | undefined {
  if (!record(input) || !knownKeys(input, ["id", "name", "rank", "effectIds", "modifiers",
    "descriptors", "effectOptions", "alternatives", "notes", "primaryArrangementName",
    "primaryArrangementDescriptors", "effectDescriptors"]) ||
    !isInventoryKey(input.id) || !text(input.name, 160) || !positiveInt(input.rank) ||
    !Array.isArray(input.effectIds) || !input.effectIds.length || input.effectIds.length > 16 ||
    !descriptorList(input.descriptors) ||
    (input.notes !== undefined && !narrative(input.notes, 4000)) ||
    (input.primaryArrangementName !== undefined && !narrative(input.primaryArrangementName, 160)) ||
    (input.primaryArrangementDescriptors !== undefined && !descriptorList(input.primaryArrangementDescriptors)) ||
    !Array.isArray(input.modifiers) || input.modifiers.length > 32) return;
  const effects = input.effectIds.map((id) => EFFECTS.find((effect) => effect.id === id));
  const modifiers = input.modifiers.map(parseModifier);
  if (effects.some((effect) => !effect) || modifiers.some((modifier) => !modifier)) return;
  let alternatives: Power[] | undefined;
  if (input.alternatives !== undefined) {
    if (isMember || !Array.isArray(input.alternatives) || input.alternatives.length > 16) return;
    const parsed = input.alternatives.map((member) => parseCanonicalPowerSelection(member, true));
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
  let effectDescriptors: Record<string, string[]> | undefined;
  if (input.effectDescriptors !== undefined) {
    if (!record(input.effectDescriptors)) return;
    effectDescriptors = {};
    for (const [id, values] of Object.entries(input.effectDescriptors)) {
      if (!input.effectIds.includes(id) || !descriptorList(values)) return;
      effectDescriptors[id] = values;
    }
  }
  return {
    id: input.id, name: input.name, rank: input.rank,
    effects: effects.flatMap((effect) => effect ? [{ ...effect }] : []),
    modifiers: modifiers.flatMap((modifier) => modifier ? [modifier] : []),
    descriptors: input.descriptors,
    ...(typeof input.notes === "string" ? { notes: input.notes } : {}),
    ...(typeof input.primaryArrangementName === "string" ? { primaryArrangementName: input.primaryArrangementName } : {}),
    ...(descriptorList(input.primaryArrangementDescriptors) ? { primaryArrangementDescriptors: input.primaryArrangementDescriptors } : {}),
    ...(effectDescriptors ? { effectDescriptors } : {}),
    ...(Object.keys(effectOptions).length ? { effectOptions } : {}),
    ...(alternatives?.length ? { alternatives } : {}),
  };
}



/** Preserve builder choices when the wire format can represent them. Never
 * manufacture a cheaper replacement for an unsupported builder configuration. */
export function selectInventoryPower(power: Power, isMember = false): CanonicalPowerSelection | undefined {
  if (power.image || (isMember && power.alternatives?.length)) return;
  const options: NonNullable<CanonicalPowerSelection["effectOptions"]> = {};
  for (const [id, entry] of Object.entries(power.effectOptions ?? {})) {
    const { ppCost, ...rest } = entry;
    const base = EFFECTS.find((effect) => effect.id === id);
    if (!base || (ppCost !== undefined && ppCost !== base.baseCost) || !validOptions(rest, base)) return;
    options[id] = rest;
  }
  const modifiers: CanonicalPowerSelection["modifiers"] = [];
  for (const entry of power.modifiers) {
    const { costPerRank, ...configured } = entry.options ?? {};
    if (costPerRank !== undefined && (
      !["acurado", "alcance", "penetrante"].includes(entry.modifierId) ||
      costPerRank !== (configured.rank ?? 1))) return;
    if (configured.rank !== undefined && !positiveInt(configured.rank)) return;
    if (configured.removableMode !== undefined && configured.removableMode !== "normal" && configured.removableMode !== "easy") return;
    if (configured.indestructible !== undefined && typeof configured.indestructible !== "boolean") return;
    if (!knownKeys(configured, entry.modifierId === "removivel" ? ["removableMode", "indestructible"] : ["rank"])) return;
    modifiers.push({
      id: entry.id, modifierId: entry.modifierId,
      ...(entry.appliesTo ? { appliesTo: entry.appliesTo } : {}),
      ...(entry.customDescription !== undefined ? { customDescription: entry.customDescription } : {}),
      ...(Object.keys(configured).length ? { options: configured } : {}),
    });
  }
  let alternatives: CanonicalPowerSelection["alternatives"];
  if (power.alternatives?.length) {
    alternatives = [];
    for (const member of power.alternatives) {
      const selected = selectInventoryPower(member, true);
      if (!selected) return;
      const { alternatives: _nested, ...flat } = selected;
      alternatives.push(flat);
    }
  }
  const selection = {
    id: power.id, name: power.name, rank: power.rank, descriptors: power.descriptors,
    effectIds: power.effects.map(({ id }) => id),
    modifiers,
    ...(power.notes !== undefined ? { notes: power.notes } : {}),
    ...(power.primaryArrangementName !== undefined ? { primaryArrangementName: power.primaryArrangementName } : {}),
    ...(power.primaryArrangementDescriptors !== undefined ? { primaryArrangementDescriptors: power.primaryArrangementDescriptors } : {}),
    ...(power.effectDescriptors !== undefined ? { effectDescriptors: power.effectDescriptors } : {}),
    ...(Object.keys(options).length ? { effectOptions: options } : {}),
    ...(alternatives ? { alternatives } : {}),
  };
  return parseCanonicalPowerSelection(selection, isMember) ? selection : undefined;
}

export function selectInventoryProtectionComponent(draft: Power): { power: Power; points: number } | undefined {
  const selected = selectInventoryPower(draft);
  const power = selected && parseCanonicalPowerSelection(selected);
  if (!power || power.effects.length !== 1 || power.effects[0].id !== "protecao" ||
      power.modifiers.length || power.alternatives?.length) return;
  return { power, points: power.effectOptions?.protecao?.rank ?? power.rank };
}
