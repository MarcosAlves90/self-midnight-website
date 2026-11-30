import type { D20Roller } from "@/modules/check-resolution";
import type { LinkedOffensiveComponent } from "@/modules/powers/domain/linked-offensive-profile";

/**
 * Deluxe p. 194: Linked uses one resistance check for components with the
 * same defense. Give every such resolver the same base die while retaining
 * its own DC and contextual modifiers. Additional dice are not the base save
 * (e.g. a separate triggered recovery check). Immunity may bypass the roller
 * entirely and must not consume or reserve a die unnecessarily.
 */
export function createLinkedResistanceRolls(roll: D20Roller) {
  const shared = new Map<LinkedOffensiveComponent["defense"], number>();
  return (defense: LinkedOffensiveComponent["defense"]): D20Roller => {
    let first = true;
    return () => {
      if (!first) return roll();
      first = false;
      const frozen = shared.get(defense);
      if (frozen !== undefined) return frozen;
      const value = roll();
      shared.set(defense, value);
      return value;
    };
  };
}
