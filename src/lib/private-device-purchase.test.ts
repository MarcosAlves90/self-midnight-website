import { describe, expect, it, vi } from "vitest";
import { createPrivateDevicePurchase } from "./private-device-purchase";

const request = {
  actorId: "fictional-owner", ownerId: "fictional-owner", sheetId: "fictional-sheet",
  operationId: "fictional-operation", expected: { sheetRevision: 1, itemGeneration: 0 },
  quotedPoints: 1,
  selection: { id: "fixture-draft", name: "Proteção fictícia", rank: 1,
    effectIds: ["protecao"], modifiers: [], descriptors: [] },
};
const trap = () => { throw Error("No access expected"); };
const fixture = () => ({
  db: { runTransaction: vi.fn(trap) },
  paths: vi.fn(trap),
  fixtureGenerationField: "fixtureGeneration" as const,
});

describe("dormant private Device purchase", () => {
  it("stays disabled without opt-in even if options later change", async () => {
    const storage = fixture();
    const options = { enabled: false, storage };
    const purchase = createPrivateDevicePurchase(options);
    options.enabled = true;
    await expect(purchase(request)).resolves.toEqual({ status: "disabled" });
    expect(storage.paths).not.toHaveBeenCalled();
    expect(storage.db.runTransaction).not.toHaveBeenCalled();
  });

  it("rejects nonowners, malformed choices, and unsupported arrays before any I/O", async () => {
    const storage = fixture();
    const purchase = createPrivateDevicePurchase({ enabled: true, storage });
    await expect(purchase({ ...request, actorId: "fictional-other" })).resolves.toEqual({ status: "unavailable" });
    await expect(purchase({ ...request, selection: null })).resolves.toEqual({ status: "invalid" });
    await expect(purchase({ ...request, selection: { ...request.selection, alternatives: [
      { ...request.selection, id: "fixture-alternate" },
    ] } })).resolves.toEqual({ status: "unsupported" });
    expect(storage.paths).not.toHaveBeenCalled();
    expect(storage.db.runTransaction).not.toHaveBeenCalled();
  });
});
