import { expect, it } from "vitest";
import { filterShopListings } from "./filter";
import type { ShopListing } from "./contract";

const base: ShopListing = { id: "radio", version: 1, name: "Rádio", description: "Comunicador", kind: "equipment", price: 4, stock: 0, limitPerMember: 2, published: true };
const options: ShopListing[] = [base, { ...base, id: "repair", name: "Conserto", kind: "service", stock: null }, { ...base, id: "draft", published: false }];
it("never shows an unpublished listing and keeps out-of-stock listings visible", () => {
  const before = structuredClone(options);
  expect(filterShopListings(options, "", "all", "all").map(({ id }) => id)).toEqual(["radio", "repair"]);
  expect(filterShopListings(options, "comunicador", "equipment", "unavailable")).toEqual([base]);
  expect(filterShopListings(options, "CONSERTO", "service", "available").map(({id})=>id)).toEqual(["repair"]);
  expect(filterShopListings(options, "", "equipment", "available")).toEqual([]);
  expect(options).toEqual(before);
});
