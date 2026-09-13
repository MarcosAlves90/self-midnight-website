import { describe, expect, it } from "vitest";
import {
  executeCharacterDamageRangedLineArea,
  listCharacterDamageRangedLineAreaOptions,
} from "./execute-character-damage-ranged-line-area";

describe("character Ranged Line Damage Area", () => {
  it("exposes the character-backed Ranged Line application seam", () => {
    expect(executeCharacterDamageRangedLineArea).toBeTypeOf("function");
    expect(listCharacterDamageRangedLineAreaOptions).toBeTypeOf("function");
  });
});
