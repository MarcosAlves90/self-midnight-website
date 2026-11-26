import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Power } from "../domain/types";
import { StaticArrayReadiness } from "./static-array-readiness";

const damage = EFFECTS.find(({ id }) => id === "dano")!;
const power: Power = {
  id: "base",
  name: "Principal",
  effects: [damage],
  rank: 6,
  descriptors: [],
  modifiers: [],
};

describe("static array review panel", () => {
  it("offers only a preview and distinguishes the array limit from total cost", () => {
    const markup = renderToStaticMarkup(
      <StaticArrayReadiness
        power={{
          ...power,
          alternatives: [{ ...power, id: "alt", name: "Variante", rank: 4 }],
        }}
      />,
    );
    expect(markup).toContain('value="alt"');
    expect(markup).toContain("6 PP");
    expect(markup).toContain("7 PP");
    expect(markup).toContain("não ativa nem troca poderes");
  });

  it("does not offer choices for a permanent alternate or for an ordinary power", () => {
    const markup = renderToStaticMarkup(
      <StaticArrayReadiness
        power={{
          ...power,
          alternatives: [
            {
              ...power,
              id: "alt",
              effects: [{ ...damage, duration: "permanente" }],
            },
          ],
        }}
      />,
    );
    expect(markup).not.toContain("<select");
    expect(markup).toContain("não elegível");
    expect(renderToStaticMarkup(<StaticArrayReadiness power={power} />)).toBe(
      "",
    );
  });
});
