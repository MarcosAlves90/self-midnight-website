import { describe, expect, it } from "vitest";
import { calculateShopServiceCancellation, readServiceReceipt, shopServiceRecord, type ShopServiceReceipt } from "./service-fulfillment";

const order: ShopServiceReceipt = {
  buyerId: "hero", listingId: "repair", createdAt: "2026-11-30T10:00:00Z",
  kind: "service", name: "Repair", unitPrice: 3, quantity: 2, total: 6, reservedStock: 2,
};

describe("campaign service receipts and cancellation", () => {
  it("projects a legacy purchase as pending and does not reprice credit compensation", () => {
    const legacy = { ...order };
    delete legacy.reservedStock;
    const receipt = readServiceReceipt(legacy);
    expect(shopServiceRecord("one", receipt)).toMatchObject({ status: "pending", total: 6 });
    expect(calculateShopServiceCancellation(receipt, {
      credits: 1, quantity: 4, listing: { stock: 0, kind: "service" },
    })).toMatchObject({ credits: 7, quantity: 2, restoredStock: 0, stockNeedsReview: true });
  });

  it("restores only a verified finite reservation and never manufactures stock after listing changes", () => {
    expect(calculateShopServiceCancellation(order, {
      credits: 1, quantity: 4, listing: { stock: 3, kind: "service" },
    })).toEqual({ credits: 7, quantity: 2, restoredStock: 2, stock: 5, stockNeedsReview: false });
    for (const listing of [{ stock: null, kind: "service" }, { stock: 3, kind: "equipment" }, undefined]) {
      expect(calculateShopServiceCancellation(order, { credits: 0, quantity: 2, listing }))
        .toMatchObject({ stock: undefined, restoredStock: 0, stockNeedsReview: listing?.kind !== "service" });
    }
    expect(calculateShopServiceCancellation({ ...order, reservedStock: 0 }, {
      credits: 0, quantity: 2, listing: { stock: 3, kind: "service" },
    })).toMatchObject({ stock: undefined, restoredStock: 0, stockNeedsReview: false });
  });

  it("rejects malformed receipts, corrupted counters, and unsafe arithmetic", () => {
    expect(() => readServiceReceipt({ ...order, total: 7 })).toThrow();
    expect(() => readServiceReceipt({ ...order, reservedStock: 1 })).toThrow();
    const fulfillment = {
      status: "canceled", refundedCredits: 5, restoredStock: 2, decidedAt: order.createdAt,
      requestKey: "once", decidedBy: "gm",
    };
    expect(() => readServiceReceipt({ ...order, serviceFulfillment: fulfillment })).toThrow();
    expect(() => calculateShopServiceCancellation(order, { credits: 0, quantity: 1 })).toThrow();
    expect(() => calculateShopServiceCancellation(order, { credits: Number.MAX_SAFE_INTEGER, quantity: 2 })).toThrow();
    expect(() => calculateShopServiceCancellation(order, {
      credits: 0, quantity: 2, listing: { stock: Number.MAX_SAFE_INTEGER, kind: "service" },
    })).toThrow();
  });
});
