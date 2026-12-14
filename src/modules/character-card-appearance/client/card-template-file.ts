import {
  CARD_TEMPLATE_LIMITS,
  parseCardTemplate,
  type CardTemplateV1,
} from "../domain/card-template";

type TemplateFileResult = ReturnType<typeof parseCardTemplate> |
  { ok: false; issue: { code: "encoding" | "read"; path: "$" } };

/** Read only the one user-selected file. Neither a successful read nor validation persists a draft. */
export async function readCardTemplateFile(
  file: Pick<Blob, "size" | "arrayBuffer">,
  signal?: AbortSignal,
): Promise<TemplateFileResult> {
  signal?.throwIfAborted();
  if (file.size > CARD_TEMPLATE_LIMITS.bytes) return { ok: false, issue: { code: "bytes", path: "$" } };
  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    signal?.throwIfAborted();
    return { ok: false, issue: { code: "read", path: "$" } };
  }
  signal?.throwIfAborted();
  if (bytes.byteLength > CARD_TEMPLATE_LIMITS.bytes) return { ok: false, issue: { code: "bytes", path: "$" } };
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, issue: { code: "encoding", path: "$" } };
  }
  return parseCardTemplate(text);
}

/** Normalize and emit just the standalone appearance schema, never sheet data. */
export function serializeCardTemplateFile(value: CardTemplateV1): string | null {
  const decoded = parseCardTemplate(JSON.stringify(value));
  // Use compact JSON so a valid near-budget template does not become oversized on export.
  return decoded.ok ? JSON.stringify(decoded.value) : null;
}

export function downloadCardTemplateFile(value: CardTemplateV1): boolean {
  const json = serializeCardTemplateFile(value);
  if (json === null) return false;
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
  try {
    link.href = url;
    link.download = "aparencia.midnight.json";
    link.click();
    return true;
  } finally {
    // A browser may start its download after this synchronous click handler has returned.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
