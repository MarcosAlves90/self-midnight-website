import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const individualSource = readFileSync(
  fileURLToPath(new URL("./individual.tsx", import.meta.url)),
  "utf8",
);
const lazySectionsSource = readFileSync(
  fileURLToPath(new URL("./lazy-sections.tsx", import.meta.url)),
  "utf8",
);

describe("individual page performance contract", () => {
  it("defers the image capture dependency until the user saves the card", () => {
    expect(individualSource).toContain('import("@/lib/image-utils")');
    expect(individualSource).not.toContain('from "@/lib/image-utils"');
  });

  it("does not preload below-the-fold sections on the initial viewport", () => {
    expect(lazySectionsSource).toContain('rootMargin: "0px 0px"');
  });
});
