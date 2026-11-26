import { expect, it } from "vitest";
import { readShopInput, readShopListing } from "./contract";

const offer = { name: " Comunicador ", description: " Link interno ", kind: "equipment", price: 4, stock: 0, limitPerMember: 2, published: true };
it("separates fictional price from stock, per-member limit and publication", () => {
  expect(readShopInput(offer)).toEqual({ ...offer, name: "Comunicador", description: "Link interno" });
  expect(readShopInput({ ...offer, kind: "service", price: 0, stock: null, limitPerMember: null }).kind).toBe("service");
  expect(readShopListing("x", { ...offer, version: 2, editor: "gm" }).version).toBe(2);
});
it("rejects purchase budgets, reference point fields and invalid counters", () => {
  expect(() => readShopInput({ ...offer, pointCost: 2 })).toThrow();
  expect(() => readShopInput({ ...offer, price: -1 })).toThrow();
  expect(() => readShopInput({ ...offer, stock: 0.5 })).toThrow();
  expect(() => readShopInput({ ...offer, limitPerMember: 0 })).toThrow();
});
