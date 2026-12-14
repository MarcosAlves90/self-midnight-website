import type { Power } from "../../powers/domain/types";
import { indexOwnedPowerDefinitions, type PowerDefinitionOwner } from "./effect-ownership-graph";

type ScopedGraph = Parameters<typeof indexOwnedPowerDefinitions>[0];
type TaggedPowerRoot<Kind extends PowerDefinitionOwner["kind"]> = Readonly<{
  root: Readonly<Power>;
  owner: Extract<PowerDefinitionOwner, { kind: Kind }>;
}>;

type RejectedGraph = Extract<ReturnType<typeof indexOwnedPowerDefinitions>, { ok: false }>;
type EffectReadViews = Readonly<{
  legacy: readonly Power[];
  personal: readonly TaggedPowerRoot<"personal">[];
  inventoryItems: readonly TaggedPowerRoot<"item">[];
  encounterItems: readonly TaggedPowerRoot<"item">[];
}> & ({ readonly status: "ready" | "legacy-only" } |
  { readonly status: "owned-rejected"; readonly issue: RejectedGraph["issue"] });

function legacyDefinitionIds(roots: readonly Power[]): ReadonlySet<string> {
  const ids = new Set<string>();
  const seen = new Set<Power>();
  const next = Array.from(roots);
  while (next.length) {
    const value = next.pop();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    if (typeof value.id === "string") ids.add(value.id);
    if (Array.isArray(value.alternatives)) {
      for (const candidate of value.alternatives) next.push(candidate);
    }
  }
  return ids;
}

/**
 * An in-memory boundary for already decoded, authorized data, not a snapshot or
 * storage decoder. Its layers stay distinct: old readers keep their legacy data,
 * authoring separates personal and item roots, and encounter consumers only see
 * item roots that passed their own authoritative access/lifecycle check.
 */
export function partitionEffectReadViews(input: {
  legacy: readonly Power[];
  knownGraph: Omit<ScopedGraph, "reservedLegacyDefinitionIds">;
  authorizedEncounterItemIds: ReadonlySet<string>;
}): EffectReadViews {
  const { legacy, knownGraph } = input;
  const personal: TaggedPowerRoot<"personal">[] = [];
  const inventoryItems: TaggedPowerRoot<"item">[] = [];
  const encounterItems: TaggedPowerRoot<"item">[] = [];

  if (!knownGraph.explicitRoots.length) {
    return { status: "legacy-only", legacy, personal, inventoryItems, encounterItems } as const;
  }

  const indexed = indexOwnedPowerDefinitions({
    ...knownGraph,
    reservedLegacyDefinitionIds: legacyDefinitionIds(legacy),
  });

  if (!indexed.ok) {
    // Never silently reinterpret invalid new definitions as legacy.
    return {
      status: "owned-rejected", issue: indexed.issue, legacy, personal, inventoryItems, encounterItems,
    } as const;
  }

  for (const entry of knownGraph.explicitRoots) {
    if (entry.owner.kind === "personal") {
      personal.push({ root: entry.root, owner: entry.owner });
    } else {
      const item = { root: entry.root, owner: entry.owner };
      inventoryItems.push(item);
      if (input.authorizedEncounterItemIds.has(entry.owner.itemId)) encounterItems.push(item);
    }
  }

  return { status: "ready", legacy, personal, inventoryItems, encounterItems } as const;
}
