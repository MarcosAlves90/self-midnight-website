import { describe, expect, it } from "vitest";
import { decideAppearanceChange, readStoredAppearance } from "./appearance-change";

const sheet = { userId: "owner", version: 4 };
const template = JSON.stringify({
  version: 1, name: "Corsário de teste", frame: "corsair", layout: "classic",
  accent: { mode: "custom", value: "#abcdef" }, portrait: { fit: "cover" }, ornaments: [],
});

describe("explicit appearance change", () => {
  it("stores only normalized appearance for the current owner and revision", () => {
    const result = decideAppearanceChange(sheet, "owner", 4, template);
    if (result.kind !== "set") throw new Error("Expected set");
    expect(result.nextVersion).toBe(5);
    expect(readStoredAppearance(result.value)).toMatchObject({ accent: { mode: "custom", value: "#ABCDEF" } });
    expect(Object.keys(result)).toEqual(["kind", "value", "nextVersion"]);
  });

  it("does not expose a version or template on unauthorized or missing records", () => {
    expect(decideAppearanceChange(sheet, "other", 4, template)).toEqual({ kind: "unavailable" });
    expect(decideAppearanceChange(null, "owner", 4, template)).toEqual({ kind: "unavailable" });
  });

  it("does not overwrite a newer revision or invalid stored version", () => {
    expect(decideAppearanceChange(sheet, "owner", 3, template)).toEqual({ kind: "conflict", version: 4 });
    expect(decideAppearanceChange({ ...sheet, version: Number.MAX_SAFE_INTEGER }, "owner", Number.MAX_SAFE_INTEGER, template))
      .toEqual({ kind: "unavailable" });
  });

  it("distinguishes rejected content, real reset and an idempotent reset", () => {
    expect(decideAppearanceChange(sheet, "owner", 4, '{"version":2}')).toMatchObject({ kind: "invalid", issue: { code: "version" } });
    expect(decideAppearanceChange({ ...sheet, cardAppearance: "not a current template" }, "owner", 4, null))
      .toEqual({ kind: "reset", nextVersion: 5 });
    expect(decideAppearanceChange(sheet, "owner", 4, null)).toEqual({ kind: "unchanged", version: 4 });
    expect(readStoredAppearance('{"version":2}')).toBeUndefined();
  });
});
