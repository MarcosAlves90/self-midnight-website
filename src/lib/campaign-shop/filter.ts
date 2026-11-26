import type { ShopListing } from "./contract";

export function filterShopListings(listings: readonly ShopListing[], search: string, kind: string, stock: string) {
  const query = search.trim().toLocaleLowerCase("pt-BR");
  return listings.filter((item) => item.published &&
    (kind === "all" || item.kind === kind) &&
    (stock === "all" || (stock === "available" ? item.stock !== 0 : item.stock === 0)) &&
    (item.name + " " + item.description).toLocaleLowerCase("pt-BR").includes(query));
}
