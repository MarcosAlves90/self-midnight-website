import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const galleryGridSource = readFileSync(
  fileURLToPath(new URL("./gallery-grid.tsx", import.meta.url)),
  "utf8",
);
const characterCardSource = readFileSync(
  fileURLToPath(new URL("./character-card.tsx", import.meta.url)),
  "utf8",
);

describe("gallery mobile character actions", () => {
  it("keeps the shared actions menu available on touch layouts", () => {
    expect(characterCardSource).toContain('className="min-h-9 touch-manipulation');
    expect(characterCardSource).toContain("Mais ações");
    expect(characterCardSource).toContain('data-character-context-trigger="true"');
  });

  it("passes folder actions to the shared menu", () => {
    expect(galleryGridSource).toContain("allFolders={allFolders}");
    expect(galleryGridSource).toContain("canMoveToFolder={");
    expect(characterCardSource).toContain("Mover para...");
  });
});
