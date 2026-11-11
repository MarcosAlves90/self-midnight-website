import { serializeCharacterPack } from "./serialize";
import type { CharacterPack } from "./types";

export function downloadCharacterPack(
  pack: CharacterPack,
  filename = "personagem.midnight.json",
): void {
  const url = URL.createObjectURL(
    new Blob([serializeCharacterPack(pack)], {
      type: "application/json;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
