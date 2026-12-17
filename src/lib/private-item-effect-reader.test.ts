import { describe, expect, it, vi } from "vitest";
import { createPrivateItemEffectReader } from "./private-item-effect-reader";

const request = { actorId: "fictional-owner", ownerId: "fictional-owner", sheetId: "fictional-sheet" };
const trap = () => { throw Error("No read expected"); };

describe("default-off private item effect reader", () => {
  it("does not resolve paths or perform I/O without explicit server opt-in", async () => {
    const runTransaction = vi.fn(trap);
    const paths = vi.fn(trap);
    const storage = { db: { runTransaction }, paths, readSheetGeneration: trap };
    await expect(createPrivateItemEffectReader()(request)).resolves.toEqual({ status: "disabled" });
    await expect(createPrivateItemEffectReader({ storage })(request)).resolves.toEqual({ status: "disabled" });
    expect(paths).not.toHaveBeenCalled();
    expect(runTransaction).not.toHaveBeenCalled();
  });

  it("discloses no projection or scope existence to another viewer", async () => {
    const runTransaction = vi.fn(trap);
    const paths = vi.fn(trap);
    const read = createPrivateItemEffectReader({
      enabled: true,
      storage: { db: { runTransaction }, paths, readSheetGeneration: trap },
    });
    await expect(read({ ...request, actorId: "fictional-other" })).resolves.toEqual({ status: "unavailable" });
    expect(paths).not.toHaveBeenCalled();
    expect(runTransaction).not.toHaveBeenCalled();
  });
});
