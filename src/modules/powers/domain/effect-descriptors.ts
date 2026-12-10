import type { Power } from "./types";

export function descriptorIdentity(value: string): string {
  return value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function uniqueDescriptors(...scopes: (readonly string[] | undefined)[]): string[] {
  const seen = new Set<string>();
  return scopes.flatMap((values) => Array.isArray(values) ? values.filter((value) => {
    if (typeof value !== "string") return false;
    const key = descriptorIdentity(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }) : []);
}

/** Examines exactly the selected effect, never an inactive sibling. */
export function getEffectDescriptors(power: Power, effectId: string): string[] {
  return uniqueDescriptors(power.descriptors, power.primaryArrangementDescriptors,
    power.effectDescriptors?.[effectId]);
}

/** Array projection is ephemeral; this never mutates or flattens saved scopes. */
export function projectArrayDescriptors(array: Power, member: Power): string[] {
  return array === member
    ? uniqueDescriptors(array.descriptors, array.primaryArrangementDescriptors)
    : uniqueDescriptors(array.descriptors, member.descriptors);
}
