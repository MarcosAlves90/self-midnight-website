"use client";

import { getClientAuth } from "@/lib/firebase-auth";
import { parseCardTemplate, type CardTemplateV1 } from "@/modules/character-card-appearance/domain/card-template";

const SHEET_ID = /^[a-z0-9_-]{1,200}$/i;
const EDIT_TAG = /^"[a-f0-9]{64}"$/;

export class CardAppearanceRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type Revision = { version: number; editTag: string };
type AppearanceRow = Revision & { id: string; appearance?: CardTemplateV1 };

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

function revision(value: unknown): Revision | undefined {
  const data = record(value);
  return typeof data?.version === "number" && Number.isSafeInteger(data.version) && data.version > 0 &&
    typeof data.editTag === "string" && EDIT_TAG.test(data.editTag)
    ? { version: data.version, editTag: data.editTag } : undefined;
}

async function request(
  expectedOwner: string, path: string, init: RequestInit,
): Promise<Record<string, unknown>> {
  const auth = getClientAuth();
  const owner = auth.currentUser;
  if (!owner || owner.uid !== expectedOwner) {
    throw new CardAppearanceRequestError(401, "A conta ativa mudou. Abra o cartão novamente.");
  }
  const verifyScope = () => {
    if (auth.currentUser !== owner) {
      throw new CardAppearanceRequestError(401, "A conta ativa mudou. Abra o cartão novamente.");
    }
    init.signal?.throwIfAborted();
  };
  verifyScope();
  const bearer = await owner.getIdToken();
  verifyScope();
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + bearer);
  const result = await fetch(path, { ...init, headers: Object.fromEntries(headers), cache: "no-store" });
  verifyScope();
  const body: unknown = await result.json().catch(() => undefined);
  verifyScope();
  const parsed = record(body);
  if (!result.ok || !parsed) throw new CardAppearanceRequestError(
    result.ok ? 502 : result.status,
    result.status === 412 ? "A ficha mudou. Confira a nova versão sem descartar o rascunho." :
      "Não foi possível consultar ou salvar o cartão.",
  );
  return parsed;
}

/** The caller supplies at most one visible batch; no per-card fetch. */
export async function readHostedCardAppearances(
  expectedOwner: string, characters: readonly string[], signal?: AbortSignal,
): Promise<Map<string, AppearanceRow>> {
  const ids = Array.from(new Set(characters));
  if (!ids.length) return new Map();
  if (ids.length > 24 || ids.some((id) => !SHEET_ID.test(id))) {
    throw new CardAppearanceRequestError(400, "Lote de fichas inválido.");
  }
  const query = new URLSearchParams();
  ids.forEach((id) => query.append("id", id));
  const result = await request(expectedOwner, "/api/account/character-appearances?" + query, { signal });
  const requested = new Set(ids);
  if (!Array.isArray(result.revisions) || !Array.isArray(result.appearances)) {
    throw new CardAppearanceRequestError(502, "Resposta de cartões indisponível.");
  }
  const output = new Map<string, AppearanceRow>();
  for (const raw of result.revisions) {
    const id = record(raw)?.id;
    const value = revision(raw);
    if (value && typeof id === "string" && requested.has(id) && !output.has(id)) output.set(id, { id, ...value });
  }
  for (const raw of result.appearances) {
    const value = record(raw);
    const id = value?.id;
    if (typeof id !== "string") continue;
    const row = output.get(id);
    if (!row || !value || row.appearance || row.version !== value.version || !record(value.appearance)) continue;
    const decoded = parseCardTemplate(JSON.stringify(value.appearance));
    if (decoded.ok) row.appearance = decoded.value;
  }
  return output;
}

export async function writeHostedCardAppearance(
  expectedOwner: string, character: string, editTag: string, template: string | null, signal?: AbortSignal,
): Promise<Revision> {
  if (!SHEET_ID.test(character) || !EDIT_TAG.test(editTag)) {
    throw new CardAppearanceRequestError(400, "Ficha ou versão inválida.");
  }
  const result = await request(expectedOwner, "/api/characters/" + encodeURIComponent(character) + "/appearance", {
    method: template === null ? "DELETE" : "PUT",
    headers: { "If-Match": editTag, ...(template === null ? {} : { "Content-Type": "application/json" }) },
    ...(template === null ? {} : { body: template }),
    signal,
  });
  const saved = revision(result);
  if (!saved) throw new CardAppearanceRequestError(502, "Resposta de salvamento indisponível.");
  return saved;
}
