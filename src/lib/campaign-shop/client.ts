"use client";

export class ShopRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "ShopRequestError";
  }
}

export type ShopActor = { getIdToken: () => Promise<string> };

export async function shopRequest<T>(actor: ShopActor, path: string, body?: object): Promise<T> {
  const token = await actor.getIdToken();
  const response = await fetch(path, {
    cache: "no-store",
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) {
    throw new ShopRequestError(
      response.status,
      json?.message ?? "Não foi possível acessar a loja.",
    );
  }
  return json as T;
}
