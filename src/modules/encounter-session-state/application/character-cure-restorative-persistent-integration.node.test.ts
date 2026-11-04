import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-restorative.ts", import.meta.url),
  "utf8",
);

describe("character Cure Restorative Persistent encounter integration", () => {
  it("requires an explicit persistent restorative bridge", () => {
    expect(source).toContain("executeCharacterCureRestorativePersistent");
    expect(source).toContain('mode: "restorative-persistent"');
  });
});
