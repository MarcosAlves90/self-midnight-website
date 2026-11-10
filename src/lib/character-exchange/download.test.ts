import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadCharacterPack } from "./download";
import { createCharacterPackTemplate } from "./template";

describe("character pack download", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("uses the UTF-8 JSON MIME type", () => {
    const click = vi.fn();
    const createElement = vi.fn(() => ({ click }));
    vi.stubGlobal("document", { createElement });
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:character-pack");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    downloadCharacterPack(createCharacterPackTemplate());

    const blob = createObjectURL.mock.calls[0][0];
    if (!(blob instanceof Blob))
      throw new Error("expected a Blob download payload");
    expect(blob.type).toBe("application/json;charset=utf-8");
    expect(click).toHaveBeenCalledOnce();
  });
});
