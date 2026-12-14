import type { Power } from "../../powers/domain/types";

/** In-memory provenance for validated, explicitly owned definitions.
 * This is not a server payload, persisted field name, or ownership derivation rule.
 */
export type PowerDefinitionOwner =
  | Readonly<{ kind: "personal"; sheetId: string }>
  | Readonly<{ kind: "item"; sheetId: string; itemId: string }>;

type OwnedPowerRoot = Readonly<{ root: Power; owner: PowerDefinitionOwner }>;
type IndexedDefinition = Readonly<{ rootId: string; owner: PowerDefinitionOwner }>;
type GraphIssue = "wrong-sheet" | "unknown-item" | "missing-id" |
  "nested-alternative" | "duplicate-definition" | "legacy-id-conflict";

type GraphResult =
  | { ok: true; byDefinitionId: ReadonlyMap<string, IndexedDefinition> }
  | { ok: false; issue: GraphIssue; definitionId: string };

const hasMeaningfulId = (id: string) => id.trim().length > 0 && id === id.trim();

/**
 * Preflight the identity topology of definitions previously decoded by the
 * canonical power codec. The caller provides authorized same-sheet item IDs
 * and reserves IDs already in untagged legacy graphs. A legacy link never
 * supplies a new owner. No quote, persistence, permissions or activation here.
 */
export function indexOwnedPowerDefinitions(input: {
  sheetId: string;
  sameSheetItemIds: ReadonlySet<string>;
  reservedLegacyDefinitionIds: ReadonlySet<string>;
  explicitRoots: readonly OwnedPowerRoot[];
}): GraphResult {
  const result = new Map<string, IndexedDefinition>();
  const fail = (issue: GraphIssue, definitionId: string): GraphResult => ({ ok: false, issue, definitionId });

  for (const { root, owner } of input.explicitRoots) {
    if (!hasMeaningfulId(input.sheetId) || owner.sheetId !== input.sheetId) return fail("wrong-sheet", root.id);
    if (owner.kind === "item" && (!hasMeaningfulId(owner.itemId) || !input.sameSheetItemIds.has(owner.itemId))) {
      return fail("unknown-item", root.id);
    }
    const provenance: PowerDefinitionOwner = owner.kind === "item"
      ? { kind: "item", sheetId: owner.sheetId, itemId: owner.itemId }
      : { kind: "personal", sheetId: owner.sheetId };
    const reference = Object.freeze({ rootId: root.id, owner: Object.freeze(provenance) });
    const members = root.alternatives ?? [];
    for (const member of members) {
      // Existing canonical Device selections allow alternate members, not nested arrays.
      if (member.alternatives?.length) return fail("nested-alternative", member.id);
    }
    for (const definition of [root, ...members]) {
      if (!hasMeaningfulId(definition.id)) return fail("missing-id", definition.id);
      if (input.reservedLegacyDefinitionIds.has(definition.id)) return fail("legacy-id-conflict", definition.id);
      if (result.has(definition.id)) return fail("duplicate-definition", definition.id);
      result.set(definition.id, reference);
    }
  }
  return { ok: true, byDefinitionId: result };
}
