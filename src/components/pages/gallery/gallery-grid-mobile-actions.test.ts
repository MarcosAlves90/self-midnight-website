import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const galleryGridSource = readFileSync(
  fileURLToPath(new URL("./gallery-grid.tsx", import.meta.url)),
  "utf8",
);

describe("gallery mobile character actions", () => {
  it("keeps the move-to-folder action visible on touch layouts", () => {
    expect(galleryGridSource).toContain(
      'className="absolute top-2 left-2 z-30 opacity-100 sm:left-auto sm:right-2 sm:opacity-0 sm:group-hover:opacity-100',
    );
  });

  it("gives the move control an accessible name", () => {
    expect(galleryGridSource).toContain(
      'aria-label={`Mover ficha ${character.identity.heroName || character.identity.name || "sem nome"} de pasta`}',
    );
  });
});
