export type ShopServiceDecision = "complete" | "cancel";

export type ShopServiceFulfillment = {
  status: "completed" | "canceled";
  decidedBy: string;
  decidedAt: string;
  requestKey: string;
  refundedCredits: number;
  restoredStock: number;
  stockNeedsReview?: true;
};

export type ShopServiceReceipt = {
  kind: "service";
  buyerId: string;
  listingId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  createdAt: string;
  /** Absent on old receipts: stock may have been unlimited at purchase time. */
  reservedStock?: number;
  serviceFulfillment?: ShopServiceFulfillment;
};

export type ShopServiceRecord = {
  id: string;
  name: string;
  buyerId: string;
  quantity: number;
  total: number;
  createdAt: string;
  status: "pending" | "completed" | "canceled";
  decidedAt?: string;
  refundedCredits?: number;
  stockNeedsReview?: true;
};

export function shopServiceRecord(id: string, receipt: ShopServiceReceipt): ShopServiceRecord {
  const { name, buyerId, quantity, total, createdAt, serviceFulfillment } = receipt;
  return {
    id, name, buyerId, quantity, total, createdAt,
    status: serviceFulfillment?.status ?? "pending",
    ...(serviceFulfillment ? {
      decidedAt: serviceFulfillment.decidedAt,
      refundedCredits: serviceFulfillment.refundedCredits,
      ...(serviceFulfillment.stockNeedsReview ? { stockNeedsReview: true as const } : {}),
    } : {}),
  };
}

const whole = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function readServiceReceipt(input: unknown): ShopServiceReceipt {
  if (!input || typeof input !== "object") throw new Error("Pedido de serviço inválido.");
  const receipt = input as Partial<ShopServiceReceipt>;
  if (receipt.kind !== "service" ||
      typeof receipt.buyerId !== "string" || !receipt.buyerId ||
      typeof receipt.listingId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(receipt.listingId) ||
      typeof receipt.name !== "string" || !receipt.name ||
      typeof receipt.createdAt !== "string" || !Number.isFinite(Date.parse(receipt.createdAt)) ||
      !whole(receipt.quantity) || receipt.quantity === 0 ||
      !whole(receipt.unitPrice) || !whole(receipt.total) ||
      receipt.total !== receipt.quantity * receipt.unitPrice ||
      (receipt.reservedStock !== undefined &&
        receipt.reservedStock !== 0 && receipt.reservedStock !== receipt.quantity))
    throw new Error("Pedido de serviço inválido.");
  const saved = receipt.serviceFulfillment;
  if (saved !== undefined && (!saved ||
      (saved.status !== "completed" && saved.status !== "canceled") ||
      typeof saved.requestKey !== "string" || !saved.requestKey ||
      typeof saved.decidedBy !== "string" || !saved.decidedBy ||
      typeof saved.decidedAt !== "string" || !Number.isFinite(Date.parse(saved.decidedAt)) ||
      saved.refundedCredits !== (saved.status === "canceled" ? receipt.total : 0) ||
      (saved.stockNeedsReview !== undefined && saved.stockNeedsReview !== true) ||
      (saved.status === "completed" && (saved.restoredStock !== 0 || saved.stockNeedsReview !== undefined)) ||
      (saved.restoredStock !== 0 && saved.restoredStock !== receipt.quantity)))
    throw new Error("O registro de conclusão deste serviço é inválido.");
  return receipt as ShopServiceReceipt;
}

export function calculateShopServiceCancellation(
  receipt: ShopServiceReceipt,
  current: { credits: unknown; quantity: unknown; listing?: { stock: number | null; kind: string } },
) {
  const { credits, quantity, listing } = current;
  if (!whole(credits) || !whole(quantity) || quantity < receipt.quantity ||
      !Number.isSafeInteger(credits + receipt.total))
    throw new Error("O saldo ou limite deste pedido precisa ser conciliado antes do estorno.");
  const limited = listing?.kind === "service" && listing.stock !== null;
  const restoredStock = limited ? receipt.reservedStock ?? 0 : 0;
  const stock = restoredStock > 0 && listing && listing.stock !== null ? listing.stock + restoredStock : undefined;
  if (stock !== undefined && !whole(stock)) throw new Error("O estoque excede o limite.");
  return {
    credits: credits + receipt.total, quantity: quantity - receipt.quantity, restoredStock, stock,
    // Legacy records cannot prove a reservation; never manufacture stock.
    stockNeedsReview: (limited && receipt.reservedStock === undefined) ||
      ((listing === undefined || listing.kind !== "service") && receipt.reservedStock !== 0),
  };
}
