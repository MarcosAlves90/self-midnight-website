import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { ReactionTriggerDefinition } from "../../domain/types";
import { ReactionTriggerFields } from "./quick-options";

describe("ReactionTriggerFields", () => {
  it("offers catalogued occurrences and a custom event", () => {
    const markup = renderToStaticMarkup(
      <ReactionTriggerFields onChange={vi.fn()} />,
    );

    expect(markup).toContain("Gatilho da Reação");
    expect(markup).toContain("Ao ser atacado");
    expect(markup).toContain("Ao ser tocado");
    expect(markup).toContain("Ao sofrer dano");
    expect(markup).toContain("Outro evento...");
  });

  it("keeps custom legacy trigger data editable", () => {
    const trigger: ReactionTriggerDefinition = {
      kind: "someone-speaks",
      description: "Quando alguém diz a palavra-chave.",
    };
    const markup = renderToStaticMarkup(
      <ReactionTriggerFields trigger={trigger} onChange={vi.fn()} />,
    );

    expect(markup).toContain('value="someone-speaks"');
    expect(markup).toContain("Quando alguém diz a palavra-chave.");
    expect(markup).toContain("Identificador do evento");
  });
});
