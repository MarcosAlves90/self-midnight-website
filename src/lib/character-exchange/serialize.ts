import type { CharacterPack } from "./types";

export function serializeCharacterPack(pack: CharacterPack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}
