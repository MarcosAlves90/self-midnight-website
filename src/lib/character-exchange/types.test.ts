import { describe, expect, it } from "vitest";
import {
  CHARACTER_PACK_FORMAT,
  CURRENT_CHARACTER_PACK_VERSION,
} from "./constants";

describe("character exchange contract", () => {
  it("keeps the public format identifier and version stable", () => {
    expect(CHARACTER_PACK_FORMAT).toBe("midnight.character-pack");
    expect(CURRENT_CHARACTER_PACK_VERSION).toBe(1);
  });
});
