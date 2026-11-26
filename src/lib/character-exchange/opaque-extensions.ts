/**
 * Unknown extensions are opaque JSON. An envelope may declare version, author
 * and payload. Older namespaced entries without an envelope remain opaque too.
 * No namespace is currently interpreted by Midnight.
 */
const namespace = /^[a-z][a-z0-9_-]*(?:[.:][a-z][a-z0-9_-]*)+$/i;
const maxBytes = 64_000;

export interface CharacterPackExtensionEnvelope {
  version: number | string;
  author: string;
  payload: unknown;
}

export function isExtensionEnvelope(
  value: unknown,
): value is CharacterPackExtensionEnvelope {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  const hasVersion =
    (typeof entry.version === "string" && !!entry.version.trim()) ||
    (typeof entry.version === "number" &&
      Number.isSafeInteger(entry.version) &&
      entry.version >= 1);
  return (
    hasVersion &&
    typeof entry.author === "string" &&
    !!entry.author.trim() &&
    Object.hasOwn(entry, "payload")
  );
}

export function serializeOpaqueExtensions(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Extensões devem ser um objeto por namespace.");
  }
  if (!Object.keys(value).every((key) => namespace.test(key))) {
    throw new Error("Use um namespace para cada extensão, como autor.recurso.");
  }
  const json = JSON.stringify(value);
  if (new TextEncoder().encode(json).length > maxBytes) {
    throw new Error("Extensões do pacote excedem 64 KB.");
  }
  return json;
}

export function readOpaqueExtensions(
  source: unknown,
): Record<string, unknown> | undefined {
  if (typeof source !== "string") return undefined;
  const data: unknown = JSON.parse(source);
  serializeOpaqueExtensions(data);
  return data as Record<string, unknown>;
}

function semanticValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(semanticValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([first], [second]) =>
          first < second ? -1 : first > second ? 1 : 0,
        )
        .map(([key, entry]) => [key, semanticValue(entry)]),
    );
  }
  return value;
}

export function mergeOpaqueExtensions(
  sources: readonly (string | undefined)[],
): Record<string, unknown> | undefined {
  const combined = new Map<string, unknown>();
  for (const source of sources) {
    for (const [key, value] of Object.entries(
      readOpaqueExtensions(source) ?? {},
    )) {
      if (
        combined.has(key) &&
        JSON.stringify(semanticValue(combined.get(key))) !==
          JSON.stringify(semanticValue(value))
      ) {
        throw new Error(
          `Extensões conflitantes: ${key}. Exporte as fichas separadamente.`,
        );
      }
      if (!combined.has(key)) combined.set(key, value);
    }
  }
  if (!combined.size) return undefined;
  const result = Object.fromEntries(combined);
  serializeOpaqueExtensions(result);
  return result;
}
