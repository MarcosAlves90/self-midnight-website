import { describe, expect, it } from "vitest";
import type { Power } from "../../powers/domain/types";
import { partitionEffectReadViews } from "./effect-ownership-views";

const power = (id: string, alternatives?: Power[]): Power => ({
  id, name: "Fictício", effects: [], rank: 1, descriptors: [], modifiers: [], alternatives,
});
const personal = { kind: "personal", sheetId: "test-sheet" } as const;
const badge = { kind: "item", sheetId: "test-sheet", itemId: "badge" } as const;
const suit = { kind: "item", sheetId: "test-sheet", itemId: "suit" } as const;
type Graph = Parameters<typeof partitionEffectReadViews>[0]["knownGraph"];

function read(legacy: readonly Power[], explicitRoots: Graph["explicitRoots"], eligibleItems: string[]) {
  return partitionEffectReadViews({
    legacy,
    knownGraph: { sheetId: "test-sheet", sameSheetItemIds: new Set(["badge", "suit"]), explicitRoots },
    authorizedEncounterItemIds: new Set(eligibleItems),
  });
}

describe("staged ownership views without execution or persistence", () => {
  it("keeps all existing legacy data as-is when no explicit ownership is present", () => {
    const original = [power("shared"), power("shared"), power("array", [power("alt")])];
    const views = read(original, [], ["badge"]);
    expect(views.status).toBe("legacy-only");
    expect(views.legacy).toBe(original);
    expect(views.personal).toEqual([]);
    expect(views.inventoryItems).toEqual([]);
    expect(views.encounterItems).toEqual([]);
  });

  it("does not mix item roots into the personal list or include unavailable item roots in the scene", () => {
    const original = [power("legacy-root")];
    const views = read(original, [
      { root: power("personal"), owner: personal },
      { root: power("first-item", [power("first-alternate")]), owner: badge },
      { root: power("second-item"), owner: suit },
    ], ["badge", "unrelated"]);
    expect(views.status).toBe("ready");
    expect(views.legacy).toBe(original);
    expect(views.personal.map((entry) => entry.root.id)).toEqual(["personal"]);
    expect(views.inventoryItems.map((entry) => entry.owner.itemId)).toEqual(["badge", "suit"]);
    expect(views.encounterItems.map((entry) => entry.root.id)).toEqual(["first-item"]);
    expect(views.encounterItems[0]?.root.alternatives?.map((entry) => entry.id)).toEqual(["first-alternate"]);
  });

  it("reserves legacy child IDs and keeps unauthorized new roots out of every projection", () => {
    const original = [power("root", [power("legacy-alt")])];
    const views = read(original, [
      { root: power("personal"), owner: personal },
      { root: power("legacy-alt"), owner: badge },
    ], ["badge"]);
    expect(views).toMatchObject({ status: "owned-rejected", issue: "legacy-id-conflict",
      personal: [], inventoryItems: [], encounterItems: [] });
    expect(views.legacy).toBe(original);
  });

  it("does not give an item's effects to an otherwise valid sheet without an authorized current grant", () => {
    const views = read([], [{ root: power("item-root"), owner: badge }], []);
    expect(views.status).toBe("ready");
    expect(views.inventoryItems).toHaveLength(1);
    expect(views.encounterItems).toHaveLength(0);
  });
});
