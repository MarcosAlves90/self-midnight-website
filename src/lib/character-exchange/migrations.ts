import { CURRENT_CHARACTER_PACK_VERSION } from "./constants";
import { CharacterPackVersionError } from "./errors";

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function migrateCharacterPack(value: unknown): unknown {
  if (!isObject(value)) return value;

  const version = value.version;
  if (typeof version !== "number" || !Number.isInteger(version)) return structuredClone(value);
  if (version > CURRENT_CHARACTER_PACK_VERSION) {
    throw new CharacterPackVersionError(version);
  }

  switch (version) {
    case 1:
      return structuredClone(value);
    default:
      return structuredClone(value);
  }
}
