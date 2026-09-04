import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { EnfraquecerOptions } from "./enfraquecer-options";
import { EFFECT_OPTIONS_REGISTRY } from "./registry";

describe("EnfraquecerOptions", () => {
  it("is registered and explains the configured resistance and recovery", () => {
    expect(EFFECT_OPTIONS_REGISTRY.enfraquecer.component).toBe(
      EnfraquecerOptions,
    );

    const markup = renderToStaticMarkup(
      <EnfraquecerOptions options={{}} rank={5} onChange={vi.fn()} />,
    );

    expect(markup).toContain("Fortitude");
    expect(markup).toContain("Vontade");
    expect(markup).toContain("CD 15");
    expect(markup).toContain('placeholder="ex.: FOR"');
    expect(markup).toContain("1 ponto retorna no fim de cada turno do alvo");
  });
});
