import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const characterCardSource = readFileSync(
  fileURLToPath(new URL("./character-card.tsx", import.meta.url)),
  "utf8",
);

describe("character card primary interaction", () => {
  it("keeps visual layers out of the primary link hit target", () => {
    const portrait = characterCardSource.slice(
      characterCardSource.indexOf("function MugshotArea"),
      characterCardSource.indexOf("function CharacterInfo"),
    );
    expect(portrait).toContain("pointer-events-none relative");
    expect(portrait).toContain('? "aspect-[4/3]" : "h-16"');
    expect(characterCardSource).toContain(
      'className="p-3 sm:p-4 flex flex-col flex-1 gap-3 sm:gap-4 relative z-10 pointer-events-none"',
    );
  });

  it("keeps the accessible link above visuals without bubbling a duplicate selection", () => {
    expect(characterCardSource).toContain('className="absolute inset-0 z-10"');
    expect(characterCardSource).toContain("e.stopPropagation();");
    expect(characterCardSource).toContain(
      "aria-label={`Acessar ficha de ${heroName}`}",
    );
  });

  it("keeps the card-actions control in its independent layer", () => {
    expect(characterCardSource).toContain(
      'className="absolute top-2 left-2 right-2 z-20',
    );
    expect(characterCardSource).toContain("<CardActionsButton");
    expect(characterCardSource).toContain("actions={actions}");
    expect(characterCardSource).toContain("isBusy={isDeleting}");
  });
});
