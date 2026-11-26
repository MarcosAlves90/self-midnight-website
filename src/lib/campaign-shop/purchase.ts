import type { ShopListing } from "./contract";

export function computeShopPurchase(listing: ShopListing, credits: number, alreadyBought: number, quantity: number) {
  if (!listing.published) throw new Error("Anúncio indisponível.");
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) throw new Error("Quantidade inválida.");
  if (!Number.isSafeInteger(credits) || credits < 0 || !Number.isSafeInteger(alreadyBought) || alreadyBought < 0) {
    throw new Error("Saldo ou histórico inválido.");
  }
  const cumulative = alreadyBought + quantity;
  if (!Number.isSafeInteger(cumulative) ||
    (listing.limitPerMember !== null && cumulative > listing.limitPerMember)) {
    throw new Error("Limite de compra atingido.");
  }
  if (listing.stock !== null && quantity > listing.stock) throw new Error("Estoque insuficiente.");
  const total = listing.price * quantity;
  if (!Number.isSafeInteger(total) || total > credits) throw new Error("Créditos insuficientes.");
  return { total, credits: credits - total, cumulative, stock: listing.stock === null ? null : listing.stock - quantity };
}
