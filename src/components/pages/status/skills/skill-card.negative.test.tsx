/**
 * @vitest-environment jsdom
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi, afterEach } from "vitest";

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

// vi.hoisted runs before @testing-library/react import, so navigator.userAgent
// is set as a plain string before vitest.setup.ts redefines navigator and the
// spread loses the non-enumerable getter. Locks are preserved via the setup.
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
});

import { render, fireEvent, act, cleanup } from "@testing-library/react";

function SkillCardWrapper({
  ...props
}: React.ComponentProps<typeof SkillCard>) {
  return (
    <table>
      <tbody>
        <SkillCard {...props} />
      </tbody>
    </table>
  );
}

describe("OUTSIDE_OFFICIAL_LIMITS", () => {
  afterEach(() => {
    cleanup();
  });

  it("negative -10000 accepted without clamp and emits exact onChange with house-rule warning", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <SkillCardWrapper
        id="INVESTIGACAO"
        name="Investigação"
        attribute="INT"
        value={0}
        others={0}
        onlyTrained={false}
        onChange={onChange}
        onRoll={vi.fn()}
      />,
    );

    const input = container.querySelector('input[id="INVESTIGACAO-value"]') as HTMLInputElement;
    expect(input).toBeTruthy();

    await act(async () => {
      fireEvent.change(input, { target: { value: "-10000" } });
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    await act(async () => {
      fireEvent.blur(input);
    });

    expect(onChange).toHaveBeenCalledWith("INVESTIGACAO", "value", -10000);

    // house-rule negative warning present
    const negWarning = container.querySelector('[id="INVESTIGACAO-value-negative-warning"]');
    expect(negWarning).toBeTruthy();
    expect(negWarning!.textContent).toContain("regra da casa");
  });

  it("positive 10000 accepted without clamp and emits exact onChange with PL skill-limit warning", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <SkillCardWrapper
        id="INVESTIGACAO"
        name="Investigação"
        attribute="INT"
        value={0}
        others={0}
        onlyTrained={false}
        onChange={onChange}
        onRoll={vi.fn()}
      />,
    );

    const input = container.querySelector('input[id="INVESTIGACAO-value"]') as HTMLInputElement;
    expect(input).toBeTruthy();

    await act(async () => {
      fireEvent.change(input, { target: { value: "10000" } });
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    await act(async () => {
      fireEvent.blur(input);
    });

    expect(onChange).toHaveBeenCalledWith("INVESTIGACAO", "value", 10000);

    // PL skill-limit warning present (total bonus 9999 + 4 > 20)
    const plWarning = container.querySelector('[aria-label*="Limite de Perícia Excedido"]');
    expect(plWarning).toBeTruthy();
  });
});