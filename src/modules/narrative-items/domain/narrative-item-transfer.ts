/**
 * Narrative items are not equipment builds or a point pool. The server uses
 * this operation inside the same transaction as the offer/receipt update.
 */
export type NarrativeItemStack = {
  label: string;
  quantity: number;
  version: number;
};

export type NarrativeItemOffer = {
  sourceId: string;
  destinationId: string;
  quantity: number;
  sourceVersion: number;
  version: number;
  status: "pending" | "accepted" | "declined";
};

const MAX_QUANTITY = 9999;
export class NarrativeItemConflict extends Error {}

export function isNarrativeItemQuantity(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= MAX_QUANTITY;
}

export function normalizeNarrativeItemLabel(value: unknown): string {
  const label = typeof value === "string" ? value.trim() : "";
  if (!label || label.length > 80 || /[\u0000-\u001f\u007f]/u.test(label)) {
    throw new NarrativeItemConflict("Informe um nome de item com até 80 caracteres.");
  }
  return label;
}

export function createNarrativeItemOffer(
  stock: NarrativeItemStack | undefined,
  input: Pick<NarrativeItemOffer, "sourceId" | "destinationId" | "quantity">,
): NarrativeItemOffer {
  if (input.sourceId === input.destinationId) throw new NarrativeItemConflict("Escolha outra ficha para receber o item.");
  if (!stock || !isNarrativeItemQuantity(input.quantity) || stock.quantity < input.quantity)
    throw new NarrativeItemConflict("A ficha não tem essa quantidade para oferecer.");
  return { ...input, sourceVersion: stock.version, version: 1, status: "pending" };
}

export function transferNarrativeItemQuantity(
  source: NarrativeItemStack | undefined,
  destination: NarrativeItemStack | undefined,
  quantity: number,
  expectedSourceVersion: number,
): { source: NarrativeItemStack; destination: NarrativeItemStack } {
  if (!source || source.version !== expectedSourceVersion)
    throw new NarrativeItemConflict("O item mudou. Atualize a lista antes de transferir.");
  if (!isNarrativeItemQuantity(quantity) || quantity > source.quantity)
    throw new NarrativeItemConflict("A origem não tem essa quantidade.");
  if (destination && destination.label !== source.label)
    throw new NarrativeItemConflict("Os itens têm nomes diferentes e não podem ser juntados.");
  const total = (destination?.quantity ?? 0) + quantity;
  if (!isNarrativeItemQuantity(total))
    throw new NarrativeItemConflict("O total excede o limite de itens por pilha.");
  return {
    source: { ...source, quantity: source.quantity - quantity, version: source.version + 1 },
    destination: { label: source.label, quantity: total, version: (destination?.version ?? 0) + 1 },
  };
}

export function resolveNarrativeItemOffer(
  offer: NarrativeItemOffer | undefined,
  expectedOfferVersion: number,
  decision: "accept" | "decline",
  source?: NarrativeItemStack,
  destination?: NarrativeItemStack,
) {
  // A transaction retry may see an already resolved offer. Refuse it before
  // reading or changing remaining inventory so it cannot duplicate a transfer.
  if (!offer || offer.status !== "pending" || offer.version !== expectedOfferVersion)
    throw new NarrativeItemConflict("Essa oferta mudou ou já foi respondida.");
  if (decision === "decline")
    return { offer: { ...offer, status: "declined" as const, version: offer.version + 1 }, movement: undefined };
  return {
    offer: { ...offer, status: "accepted" as const, version: offer.version + 1 },
    movement: transferNarrativeItemQuantity(source, destination, offer.quantity, offer.sourceVersion),
  };
}
