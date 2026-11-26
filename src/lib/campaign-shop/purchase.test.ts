import { expect, it } from "vitest";
import { computeShopPurchase } from "./purchase";
import type { ShopListing } from "./contract";
const listing: ShopListing = { id: "radio", version: 1, name: "Rádio", description: "Comunicador", kind: "equipment", price: 4, stock: 2, limitPerMember: 2, published: true };
it("debits only fictional credits while updating stock and lifetime counter", () => {
  expect(computeShopPurchase(listing, 10, 0, 2)).toEqual({ total: 8, credits: 2, cumulative: 2, stock: 0 });
  expect(listing.stock).toBe(2);
});
it("rejects insufficient balances, stock, publication and member limits without updating inputs", () => {
  expect(() => computeShopPurchase(listing, 3, 0, 1)).toThrow(/Créditos/);
  expect(() => computeShopPurchase(listing, 20, 2, 1)).toThrow(/Limite/);
  expect(() => computeShopPurchase({ ...listing, stock: 0 }, 20, 0, 1)).toThrow(/Estoque/);
  expect(() => computeShopPurchase({ ...listing, published: false }, 20, 0, 1)).toThrow(/indisponível/);
  expect(() => computeShopPurchase({ ...listing, price: Number.MAX_SAFE_INTEGER }, 20, 0, 2)).toThrow();
});
