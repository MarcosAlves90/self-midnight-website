import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const characterCardSource = readFileSync(
  fileURLToPath(new URL("./character-card.tsx", import.meta.url)),
  "utf8",
);

const surfaceSource = readFileSync(new URL("./character-card-surface.tsx", import.meta.url), "utf8");

describe("character card primary interaction", () => {
  it("stretches the visible sheet link over the card", () => {
    expect(characterCardSource).toContain("after:rounded-none");
    expect(characterCardSource).toContain("Abrir ficha");
    expect(characterCardSource).toContain("after:absolute after:inset-0 after:z-10");
    expect(characterCardSource).toContain('aria-label={`Acessar ficha de ${heroName}`}');
  });

  it("lets the portrait fill the art panel, even with a square source image", () => {
    const styles = readFileSync(new URL("./character-card.module.css", import.meta.url), "utf8");
    expect(surfaceSource).toContain('className="relative min-h-0 w-full flex-1 overflow-hidden"');
    expect(surfaceSource).not.toContain("aspect-square");
    expect(styles).not.toContain(".portraitPhoto");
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

describe("character card hover motion", () => {
  it("only tilts the inner surface on fine-pointer hover and respects reduced motion", () => {
    const styles = readFileSync(new URL("./character-card.module.css", import.meta.url), "utf8");
    expect(styles).toContain("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    expect(styles).toContain(':not(:focus-within):not(:has([data-card-actions-trigger][data-state="open"])) .surface');
    expect(surfaceSource).toContain("data-character-card-surface");
  });
});


describe("character card sizing", () => {
  it("sizes cards from the available width without depending on row height or deferred layout", () => {
    const styles = readFileSync(new URL("./character-card.module.css", import.meta.url), "utf8");
    expect(styles).toMatch(/\.card\s*\{[^}]*inline-size:\s*100%[^}]*aspect-ratio:\s*5\s*\/\s*7/);
    expect(styles).not.toMatch(/min-block-size:[^;]*cqi/);
    expect(characterCardSource).not.toContain("relative flex h-full");
    expect(characterCardSource).not.toContain("mobile-deferred-card");
  });

  it("shares hover motion across interactive cards without tilting the identity export", () => {
    const styles = readFileSync(new URL("./character-card.module.css", import.meta.url), "utf8");
    const identityPreview = readFileSync(
      new URL("../individual/identity-card/identity-card-preview.tsx", import.meta.url),
      "utf8",
    );
    expect(characterCardSource).toContain("data-interactive-card");
    expect(identityPreview).not.toContain("data-interactive-card");
    expect(styles).toContain(".card[data-interactive-card]:hover");
    expect(styles).toContain("transition: transform");
    expect(styles).not.toContain(":not(.recentGrid .card)");
  });

  it("limits phone typography to interactive cards, not the fixed-width PNG surface", () => {
    const styles = readFileSync(new URL("./character-card.module.css", import.meta.url), "utf8");
    const compactRules = styles.split("@media (width < 48rem) {")[1];
    expect(compactRules).toContain(".card[data-interactive-card] .heroName");
    expect(compactRules).toContain(".card[data-interactive-card] .powerValue");
    expect(compactRules).toContain(".card[data-interactive-card] .railIcon");
    expect(styles).toMatch(/@container card \(min-width: 12rem\) \{\s*\.railIcon/);
  });

  it("uses the same footer row and container-based styling on every surface", () => {
    const styles = readFileSync(new URL("./character-card.module.css", import.meta.url), "utf8");
    expect(styles).toMatch(/\.frame::before \{[^}]*right: 0;[^}]*height: 62%;[^}]*clip-path:/);
    expect(styles).toMatch(/\.footer \{\s*grid-area: 2 \/ 1;/);
    expect(styles).toMatch(/\.foilCorner \{\s*grid-area: 2 \/ 1;/);
    expect(styles).not.toMatch(/\.(?:galleryGrid|recentGrid) (?:\.card|\.railLabel)/);
    expect(surfaceSource).not.toContain("sm:");
  });
});
