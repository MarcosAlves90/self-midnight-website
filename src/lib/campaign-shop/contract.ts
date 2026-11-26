export const shopUnit = "créditos";
export type ShopKind = "equipment" | "service";
export type ShopListingInput = {
  name: string;
  description: string;
  kind: ShopKind;
  price: number;
  stock: number | null;
  limitPerMember: number | null;
  published: boolean;
};
export type ShopListing = ShopListingInput & { id: string; version: number };

export function readShopInput(value: unknown): ShopListingInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Informe os dados do anúncio.");
  }
  const input = value as Record<string, unknown>;
  const allowed = ["name", "description", "kind", "price", "stock", "limitPerMember", "published"];
  if (!Object.keys(input).every((key) => allowed.includes(key))) throw new Error("O anúncio contém campos desconhecidos.");
  const { kind, published, name, description } = input;
  if ((kind !== "equipment" && kind !== "service") || typeof published !== "boolean") {
    throw new Error("Tipo ou visibilidade do anúncio inválidos.");
  }
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100 ||
    typeof description !== "string" || !description.trim() || description.trim().length > 1000) {
    throw new Error("Informe nome e descrição do anúncio.");
  }
  function count(value: unknown, allowZero: boolean, field: string): number {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < (allowZero ? 0 : 1)) {
      throw new Error(field + " deve ser um inteiro válido.");
    }
    return value;
  }
  return {
    name: name.trim(), description: description.trim(), kind, published,
    price: count(input.price, true, "Preço"),
    stock: input.stock === null ? null : count(input.stock, true, "Estoque"),
    limitPerMember: input.limitPerMember === null ? null : count(input.limitPerMember, false, "Limite"),
  };
}

export function readShopListing(id: string, data: Record<string, unknown>): ShopListing {
  const { version, name, description, kind, price, stock, limitPerMember, published } = data;
  if (typeof version !== "number" || version < 1 || !Number.isSafeInteger(version)) throw new Error("Versão do anúncio inválida.");
  return { id, version, ...readShopInput({ name, description, kind, price, stock, limitPerMember, published }) };
}

export function isShopId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
