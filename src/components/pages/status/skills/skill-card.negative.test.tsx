import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { Skill } from "@/lib/types/character";
import SkillCard from "./skill-card";

vi.mock("@/contexts/AttributesContext", () => ({
  useAttributesContext: () => ({
    attributes: [
      { id: "INT", name: "Intelecto", abbreviation: "INT", color: "blue", value: 4, type: "attribute" },
    ],
  }),
}));

vi.mock("@/contexts/StatusContext", () => ({
  useStatusContext: () => ({ powerLevel: 10 }),
}));

vi.mock("@/contexts/SkillsContext", () => ({
  useSkillsContext: () => ({ markFieldDirty: vi.fn() }),
}));

const baseSkill: Skill = {
  id: "INVESTIGACAO",
  name: "Investigação",
  attribute: "INT",
  value: -2,
  others: 0,
  onlyTrained: false,
};

function renderCard(skill: Skill = baseSkill): string {
  return renderToStaticMarkup(
    <SkillCard
      id={skill.id}
      name={skill.name}
      attribute={skill.attribute}
      value={skill.value}
      others={skill.others ?? 0}
      description={skill.description}
      onlyTrained={skill.onlyTrained}
      action={skill.action}
      onChange={vi.fn()}
      onRoll={vi.fn()}
    />,
  );
}

describe("NEGATIVE_SKILL_HOUSE_RULE", () => {
  it("exibe valor negativo na célula de valor", () => {
    const markup = renderCard();
    expect(markup).toContain("-2");
  });

  it("exibe aviso acessível com texto 'regra da casa' para valor negativo", () => {
    const markup = renderCard();
    expect(markup).toContain("regra da casa");
  });

  it("não bloqueia entrada de valores negativos no campo de valor", () => {
    const markup = renderCard();
    // O input deve estar presente e habilitado para aceitar valor negativo
    expect(markup).toContain('id="INVESTIGACAO-value"');
    expect(markup).not.toContain('disabled=""');
  });

  it("valor zero não dispara aviso de regra da casa", () => {
    const markup = renderCard({ ...baseSkill, value: 0 });
    expect(markup).not.toContain("regra da casa");
  });
});