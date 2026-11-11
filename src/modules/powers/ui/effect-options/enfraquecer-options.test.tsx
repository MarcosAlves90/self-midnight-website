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

  it("offers the exact purchased-defense target IDs without changing effect option values", () => {
    const markup = renderToStaticMarkup(
      <EnfraquecerOptions
        options={{ enfraquecerAlvo: "esquiva" }}
        rank={5}
        onChange={vi.fn()}
      />,
    );

    expect(markup).toContain('list="enfraquecer-target-options"');
    for (const defenseId of [
      "aparar",
      "esquiva",
      "fortitude",
      "resistencia",
      "vontade",
    ]) {
      expect(markup).toContain(`value="${defenseId}"`);
    }
    expect(markup).toContain('placeholder="ex.: FOR"');
  });
});
