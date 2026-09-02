import { CharacterPackVersionError } from "./errors";
import { migrateCharacterPack } from "./migrations";
import { toCharacterImportPlan, validateCharacterPack } from "./validate";
import type { CharacterImportPlan, CharacterPack } from "./types";
import type { CharacterPackError } from "./validate";

export type CharacterPackParseResult =
  | { ok: true; pack: CharacterPack; plan: CharacterImportPlan }
  | { ok: false; errors: CharacterPackError[] };

export function parseCharacterPack(source: string): CharacterPackParseResult {
  const normalized = source.replace(/^\uFEFF/, "").trim();
  const fenced = /^```json\s*\n([\s\S]*?)\n?```$/i.exec(normalized);
  const json = fenced ? fenced[1] : normalized;
  if (normalized.includes("```") && !fenced) {
    return { ok: false, errors: [{ path: "$", message: "use apenas um bloco JSON sem texto adicional" }] };
  }
  try {
    const validation = validateCharacterPack(migrateCharacterPack(JSON.parse(json)));
    if (!validation.ok) return validation;
    return { ok: true, pack: validation.pack, plan: toCharacterImportPlan(validation.pack) };
  } catch (error) {
    if (error instanceof CharacterPackVersionError) return { ok: false, errors: [{ path: "version", message: error.message }] };
    return { ok: false, errors: [{ path: "$", message: "JSON inválido" }] };
  }
}

export function formatCharacterPackErrors(errors: CharacterPackError[]): string {
  return errors.map((error) => `${error.path}: ${error.message}`).join("\n");
}
