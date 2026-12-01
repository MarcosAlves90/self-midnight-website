import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const characterCardSource = readFileSync(
  fileURLToPath(new URL("./character-card.tsx", import.meta.url)),
  "utf8",
);

describe("character card primary interaction", () => {
  it("has a square portrait and stretches the visible sheet link over the card", () => {
    expect(characterCardSource).toContain("aspect-square");
    expect(characterCardSource).toContain("after:rounded-none");
    expect(characterCardSource).toContain("Abrir ficha");
    expect(characterCardSource).toContain("after:absolute after:inset-0 after:z-10");
    expect(characterCardSource).toContain('aria-label={`Acessar ficha de ${heroName}`}');
  });

  it("does not intercept modified clicks or navigate twice", () => {
    expect(characterCardSource).toContain("event.metaKey || event.ctrlKey || event.shiftKey || event.altKey");
    expect(characterCardSource).not.toContain("onClick={onSelect}");
  });

  it("keeps the always-visible card actions in an independent touch target", () => {
    expect(characterCardSource).toContain('className="relative z-20"');
    expect(characterCardSource).toContain("<CardActionsButton");
    expect(characterCardSource).toContain('className="size-11 opacity-100 sm:opacity-100"');
    expect(characterCardSource).toContain("isBusy={isDeleting}");
  });
});
