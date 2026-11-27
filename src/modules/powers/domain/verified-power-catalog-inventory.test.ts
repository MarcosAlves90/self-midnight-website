import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import {
  COMMON_EXTRAS,
  COMMON_FLAWS,
  EFFECT_SPECIFIC_EXTRAS,
  EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers/modifiers";

const document = readFileSync(new URL("../../../../docs/verified-power-profiles.md", import.meta.url), "utf8");
const rows = (section: string) => new Set(
  section.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\|\s*`([^`]+)`\s*\|/);
    return match ? [match[1]] : [];
  }),
);

describe("verified power catalog inventory", () => {
  it("labels every current sheet effect in the model inventory", () => {
    const section = document.split("## Inventário do catálogo da ficha")[1].split("## Inventário de extras e falhas")[0];
    const indexed = rows(section);
    expect(EFFECTS.filter((effect) => !indexed.has(effect.id)).map((effect) => effect.id)).toEqual([]);
  });

  it("labels every current modifier without implying all combinations run", () => {
    const section = document.split("## Inventário de extras e falhas")[1];
    const indexed = rows(section);
    const catalog = new Set([
      ...COMMON_EXTRAS, ...COMMON_FLAWS, ...EFFECT_SPECIFIC_EXTRAS, ...EFFECT_SPECIFIC_FLAWS,
    ].map(({ id }) => id));
    expect([...catalog].filter((id) => !indexed.has(id))).toEqual([]);
    expect(document).toContain("O inventário não certifica cruzar qualquer extra ou falha");
  });
});
