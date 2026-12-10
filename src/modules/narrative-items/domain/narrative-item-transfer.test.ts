import { expect, it } from "vitest";
import {
  createNarrativeItemOffer, normalizeNarrativeItemLabel, resolveNarrativeItemOffer, transferNarrativeItemQuantity,
} from "./narrative-item-transfer";

const stock = { label: "Moedas de cobre", quantity: 7, version: 4 };
const offer = () => createNarrativeItemOffer(stock, { sourceId: "sheet-a", destinationId: "sheet-b", quantity: 3 });

it("offers only a held positive quantity to another participant", () => {
  expect(offer()).toMatchObject({ sourceVersion: 4, status: "pending", quantity: 3 });
  for (const quantity of [0, -1, 1.5, 8, 10000, Infinity])
    expect(() => createNarrativeItemOffer(stock, { sourceId: "a", destinationId: "b", quantity })).toThrow();
  expect(() => createNarrativeItemOffer(stock, { sourceId: "a", destinationId: "a", quantity: 1 })).toThrow();
  expect(() => createNarrativeItemOffer(undefined, { sourceId: "a", destinationId: "b", quantity: 1 })).toThrow();
});

it("moves the same named quantity exactly once when the recipient accepts", () => {
  const commit = resolveNarrativeItemOffer(offer(), 1, "accept", stock);
  expect(commit.movement).toEqual({
    source: { label: stock.label, version: 5, quantity: 4 },
    destination: { label: stock.label, version: 1, quantity: 3 },
  });
  expect(commit.offer.status).toBe("accepted");
  expect(() => resolveNarrativeItemOffer(commit.offer, 1, "accept", stock)).toThrow(/respondida/);
  expect(() => resolveNarrativeItemOffer(offer(), 1, "accept", commit.movement?.source)).toThrow(/mudou/);
  expect(stock.quantity).toBe(7);
});

it("allows declining without touching or requiring the sender's inventory", () => {
  const commit = resolveNarrativeItemOffer(offer(), 1, "decline");
  expect(commit.movement).toBeUndefined();
  expect(commit.offer).toMatchObject({ status: "declined", version: 2 });
  expect(() => resolveNarrativeItemOffer(commit.offer, 2, "accept", stock)).toThrow();
});

it("allows a handoff of the last unit without relabeling or overflow", () => {
  expect(transferNarrativeItemQuantity(stock, undefined, 7, 4).source.quantity).toBe(0);
  expect(transferNarrativeItemQuantity(stock, { ...stock, quantity: 2, version: 3 }, 3, 4).destination)
    .toEqual({ label: stock.label, quantity: 5, version: 4 });
  expect(() => transferNarrativeItemQuantity(stock, { ...stock, label: "Papel" }, 3, 4)).toThrow();
  expect(() => transferNarrativeItemQuantity(stock, { ...stock, quantity: 9998 }, 3, 4)).toThrow();
  expect(normalizeNarrativeItemLabel("  Moedas  ")).toBe("Moedas");
  for(const label of ["", " ", "A\nB", "x".repeat(81)]) expect(() => normalizeNarrativeItemLabel(label)).toThrow();
});
