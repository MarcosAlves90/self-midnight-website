import { describe, expect, it } from "vitest";
import type { Power } from "@/modules/powers";
import type { CharacterAsset } from "@/modules/character-assets/domain/types";
import { findAlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
import { expandDeviceArrayLinks, resolveArrayDevice } from "./array-device-links";

const power = (id: string): Power => ({ id, name: id, rank: 1, effects: [], modifiers: [], descriptors: [] });
const powers = [{ ...power("array"), alternatives: [power("alt"), power("second")] }, power("single")];
const device: CharacterAsset = { id: "device", kind: "device", name: "Emissor", pointCost: 8, linkedPowerIds: ["array", "single"] };

describe("array-wide Device links", () => {
  it("expands a root link to every member once, preserving unrelated links", () => {
    const expanded = expandDeviceArrayLinks(device, [device], powers);
    expect(expanded?.linkedPowerIds).toEqual(["array", "alt", "second", "single"]);
    expect(device.linkedPowerIds).toEqual(["array", "single"]);
    const same = { ...device, linkedPowerIds: ["array", "alt"] };
    expect(expandDeviceArrayLinks(same, [same], powers)?.linkedPowerIds).toEqual(["array", "alt", "second"]);
  });

  it("does not invent a root link or grant an alternate under two separate assets", () => {
    const childOnly = { ...device, linkedPowerIds: ["alt"] };
    const competitor = { ...childOnly, id: "second-device" };
    const membership = findAlternateArrayMembership(powers, "array")!;
    expect(resolveArrayDevice([childOnly], membership)).toEqual({ kind: "invalid" });
    expect(expandDeviceArrayLinks(device, [device, competitor], powers)).toBeUndefined();
    expect(expandDeviceArrayLinks(device, [device, { ...device }], powers)).toBeUndefined();
    expect(expandDeviceArrayLinks(childOnly, [childOnly], powers)).toBeUndefined();
  });
});
