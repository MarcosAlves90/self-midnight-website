import { describe, expect, it } from "vitest";
import type { Power } from "../../powers/domain/types";
import { parseCanonicalPowerSelection } from "@/lib/canonical-power-selection";
import { indexOwnedPowerDefinitions } from "./effect-ownership-graph";

const power = (id: string, alternatives?: Power[]): Power =>
  ({ id, name: "Fictício", rank: 1, descriptors: [], effects: [], modifiers: [], alternatives });
const personal = { kind: "personal", sheetId: "owner-sheet" } as const;
const badge = { kind: "item", sheetId: "owner-sheet", itemId: "badge" } as const;
const harness = (explicitRoots: Parameters<typeof indexOwnedPowerDefinitions>[0]["explicitRoots"]) =>
  indexOwnedPowerDefinitions({
    sheetId: "owner-sheet", sameSheetItemIds: new Set(["badge", "suit"]),
    reservedLegacyDefinitionIds: new Set(["legacy-root", "legacy-member"]), explicitRoots,
  });

describe("explicit ownership topology, without a storage or activation path", () => {
  it("attributes each stable root and alternate definition once without altering the source graph", () => {
    const previous = power("device", [power("alternate")]);
    const indexed = harness([{ root: power("personal"), owner: personal }, { root: previous, owner: badge }]);
    expect(indexed.ok && [...indexed.byDefinitionId]).toEqual([
      ["personal", { rootId: "personal", owner: personal }],
      ["device", { rootId: "device", owner: badge }],
      ["alternate", { rootId: "device", owner: badge }],
    ]);
    expect(previous.alternatives).toEqual([power("alternate")]);
  });

  it("uses the existing canonical Device and array member identity shape", () => {
    const wire = { id: "device", name: "Fictício", rank: 1, modifiers: [], descriptors: [], effectIds: ["protecao"],
      alternatives: [{ id: "device-alt", name: "Alternativo", rank: 1, modifiers: [], descriptors: [], effectIds: ["salto"] }] };
    const canonical = parseCanonicalPowerSelection(wire);
    expect(canonical).toBeDefined();
    if (!canonical) throw new Error("Synthetic canonical fixture is invalid");
    const indexed = harness([{ root: canonical, owner: badge }]);
    expect(indexed.ok && indexed.byDefinitionId.get("device-alt")).toEqual({ rootId: "device", owner: badge });
    expect(canonical.alternatives?.[0].effects.map((effect) => effect.id)).toEqual(["salto"]);
  });

  it("does not accept an out-of-scope sheet or an item not in the authoritative sheet set", () => {
    expect(harness([{ root: power("foreign"), owner: { ...badge, sheetId: "other" } }]))
      .toEqual({ ok: false, issue: "wrong-sheet", definitionId: "foreign" });
    expect(harness([{ root: power("foreign"), owner: { ...badge, itemId: "other" } }]))
      .toEqual({ ok: false, issue: "unknown-item", definitionId: "foreign" });
  });

  it.each(["legacy-root", "legacy-member"])("reserves %s instead of inferring a new owner", (id) => {
    expect(harness([{ root: power("device", [power(id)]), owner: badge }]))
      .toEqual({ ok: false, issue: "legacy-id-conflict", definitionId: id });
  });

  it("rejects root/member overlap across personal and item graphs, and duplicate siblings in one graph", () => {
    expect(harness([{ root: power("shared"), owner: personal }, { root: power("device", [power("shared")]), owner: badge }]))
      .toEqual({ ok: false, issue: "duplicate-definition", definitionId: "shared" });
    expect(harness([{ root: power("device", [power("alt"), power("alt")]), owner: badge }]))
      .toEqual({ ok: false, issue: "duplicate-definition", definitionId: "alt" });
  });

  it("does not expose a partial index for a cycle or unsupported nested arrangement", () => {
    expect(harness([{ root: power("device", [power("device")]), owner: badge }]))
      .toEqual({ ok: false, issue: "duplicate-definition", definitionId: "device" });
    expect(harness([{ root: power("device", [power("alt", [power("unexpected")])]), owner: badge }]))
      .toEqual({ ok: false, issue: "nested-alternative", definitionId: "alt" });
    expect(harness([{ root: power(" "), owner: badge }]))
      .toEqual({ ok: false, issue: "missing-id", definitionId: " " });
  });
});
