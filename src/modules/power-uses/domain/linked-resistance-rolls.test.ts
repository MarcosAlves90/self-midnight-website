import { expect, it, vi } from "vitest";
import { createLinkedResistanceRolls } from "./linked-resistance-rolls";

it("shares only the primary die of the same defense and lazily skips an immune component", () => {
  const roll = vi.fn().mockReturnValueOnce(16).mockReturnValueOnce(9).mockReturnValueOnce(3);
  const forEffect = createLinkedResistanceRolls(roll);
  const immune = forEffect("fortitude");
  const weaken = forEffect("fortitude");
  const damage = forEffect("resistencia");
  expect(roll).not.toHaveBeenCalled();
  expect(weaken()).toBe(16);
  expect(damage()).toBe(9);
  expect(forEffect("fortitude")()).toBe(16);
  expect(damage()).toBe(3);
  expect(immune()).toBe(16);
  expect(roll).toHaveBeenCalledTimes(3);
});
