import { describe, expect, it } from "vitest";
import type { Power } from "../../powers/domain/types";
import { assertDeviceLinksPreserved, getAffectedDevices } from "./preserve-device-links";
import type { CharacterAsset } from "./types";

const root: Power = { id: "power-a", name: "Fictional", rank: 1, effects: [], descriptors: [], modifiers: [] };
const a: CharacterAsset = { id: "a", name: "Synthetic alpha", kind: "device", pointCost: 1, linkedPowerIds: [root.id] };
const legacy: CharacterAsset = { ...a, id: "legacy", linkedPowerIds: ["missing-imported"] };

describe("ordinary sheet writes preserve valid Device links", () => {
  it("refuses deleting an in-use root and does not prevent unrelated edits to a legacy sheet", () => {
    const before = { powers: [root], assets: [a, legacy] };
    expect(getAffectedDevices(before, { powers: [], assets: [a, legacy] })).toEqual([a]);
    expect(() => assertDeviceLinksPreserved(before, { powers: [], assets: [a, legacy] }))
      .toThrow("Synthetic alpha");
    expect(getAffectedDevices(before, { powers: [{ ...root, name: "New label" }], assets: [a, legacy] }))
      .toEqual([]);
  });

  it("allows explicitly removing the asset's link first and rejects new competing claims", () => {
    const before = { powers: [root], assets: [a] };
    const b = { ...a, id: "b" };
    expect(getAffectedDevices(before, { powers: [root], assets: [a, b] })).toEqual([a, b]);
    expect(() => assertDeviceLinksPreserved(before, { powers: [], assets: [] })).not.toThrow();
  });

  it("preserves a legacy root and child alias, but does not allow dropping a child still referenced", () => {
    const alternate = { ...root, id: "alt" };
    const legacyGroup = { ...a, linkedPowerIds: [root.id, alternate.id] };
    const before = { powers: [{ ...root, alternatives: [alternate] }], assets: [legacyGroup] };
    expect(getAffectedDevices(before, before)).toEqual([]);
    expect(getAffectedDevices(before, { powers: [root], assets: [legacyGroup] })).toEqual([legacyGroup]);
  });
});
