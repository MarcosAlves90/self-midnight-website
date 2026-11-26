import type { CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";

export function listOmittedPowerImages(
  characters: readonly CharacterDocument[],
): string[] {
  return characters.flatMap((character) => {
    const label =
      character.identity.heroName ||
      character.identity.name ||
      "Ficha sem nome";
    function collect(power: Power, parents: string[]): string[] {
      const path = [...parents, power.name || "Poder sem nome"];
      return [
        ...(power.image !== undefined ? [path.join(" › ")] : []),
        ...(power.alternatives ?? []).flatMap((item) => collect(item, path)),
      ];
    }
    return character.powers.flatMap((power) => collect(power, [label]));
  });
}
