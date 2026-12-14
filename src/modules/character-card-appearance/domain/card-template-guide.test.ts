import { expect, it } from "vitest";
import { parseCardTemplate } from "./card-template";
import { CARD_TEMPLATE_AUTHORING_GUIDE, CARD_TEMPLATE_GUIDE_EXAMPLE } from "./card-template-guide";
import { resolvePilotCardPresentation } from "./card-presentation";

it("copies fictional instructions that embed a current valid previewable example", () => {
  const raw = CARD_TEMPLATE_AUTHORING_GUIDE.split("Exemplo de forma e valores:\n")[1];
  const result = parseCardTemplate(raw);
  expect(result).toEqual({ ok: true, value: CARD_TEMPLATE_GUIDE_EXAMPLE });
  expect(result.ok && resolvePilotCardPresentation(result.value)).not.toBeNull();
  expect(CARD_TEMPLATE_AUTHORING_GUIDE).not.toContain("https://");
});
