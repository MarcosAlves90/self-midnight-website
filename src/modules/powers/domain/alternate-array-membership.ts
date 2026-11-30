import type { Power } from "./types";

export interface AlternateArrayMembership {
  arrayId: string;
  memberIds: readonly string[];
}

/** Resolve one flat group from a trusted, unprojected sheet. Nothing is inferred
 * from a projected option, a power's name, or a client-selected array ID. */
export function findAlternateArrayMembership(
  powers: readonly Power[],
  powerId: string,
): AlternateArrayMembership | undefined {
  if (!powerId || !powerId.trim()) return undefined;

  const counts = new Map<string, number>();
  const candidates: (readonly Power[])[] = [];
  for (const base of powers) {
    const alternatives = Array.isArray(base.alternatives) ? base.alternatives : [];
    const members = [base, ...alternatives];
    for (const member of members) {
      if (typeof member?.id === "string")
        counts.set(member.id, (counts.get(member.id) ?? 0) + 1);
    }
    if (alternatives.length && members.some((member) => member?.id === powerId))
      candidates.push(members);
  }
  if (candidates.length !== 1) return undefined;
  const members = candidates[0];
  if (
    members.some((member, index) =>
      typeof member?.id !== "string" || !member.id.trim() ||
      counts.get(member.id) !== 1 ||
      (index > 0 && member.alternatives !== undefined &&
        (!Array.isArray(member.alternatives) || member.alternatives.length > 0)),
    )
  ) return undefined;
  return { arrayId: members[0].id, memberIds: members.map((member) => member.id) };
}
