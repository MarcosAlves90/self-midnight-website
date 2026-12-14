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
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "blue",
        value: 4,
        type: "attribute",
      },
    ],
  }),
}));

vi.mock("@/contexts/StatusContext", () => ({
  useStatusContext: () => ({ powerLevel: 10 }),
}));

vi.mock("@/contexts/SkillsContext", () => ({
  useSkillsContext: () => ({
    markFieldDirty: vi.fn(),
    updateSkill: updateSkillMock,
    lastPrecisionViolation: null,
  }),
}));

const updateSkillMock = vi.hoisted(() => vi.fn());

const baseSkill: Skill = {
  id: "INVESTIGACAO",
  name: "Investigação",
  attribute: "INT",
  value: -2,
  others: 0,
  onlyTrained: false,
};

function renderCard(skill: Skill = baseSkill, disabled = false): string {
  return renderToStaticMarkup(
    <SkillCard
      id={skill.id}
      disabled={disabled}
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

  it("preserva o valor e o aviso de regra da casa no modo somente leitura", () => {
    const markup = renderCard({ ...baseSkill, value: -12345 }, true);
    expect(markup).toContain(">-12345</span>");
    expect(markup).toContain('aria-label="regra da casa: valor negativo de perícia fora das regras oficiais, sem crédito de PP"');
    expect(markup).not.toContain('name="INVESTIGACAO-value"');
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

    const input = container.querySelector(
      'input[id="INVESTIGACAO-value"]',
    ) as HTMLInputElement;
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
    const negWarning = container.querySelector(
      '[id="INVESTIGACAO-value-negative-warning"]',
    );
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

    const input = container.querySelector(
      'input[id="INVESTIGACAO-value"]',
    ) as HTMLInputElement;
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
    const plWarning = container.querySelector(
      '[aria-label*="Limite de Perícia Excedido"]',
    );
    expect(plWarning).toBeTruthy();
  });
});

describe("PRECISION_OVERFLOW", () => {
  afterEach(() => {
    cleanup();
  });

  it("MAX_SAFE_INTEGER with INT=4 rejects onChange, restores input, shows precision status", async () => {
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

    const input = container.querySelector(
      'input[id="INVESTIGACAO-value"]',
    ) as HTMLInputElement;
    expect(input).toBeTruthy();

    // Type MAX_SAFE_INTEGER (9007199254740991)
    const maxSafe = Number.MAX_SAFE_INTEGER.toString();
    await act(async () => {
      fireEvent.change(input, { target: { value: maxSafe } });
    });
    // Wait for debounce (600ms)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    // Blur to trigger final validation
    await act(async () => {
      fireEvent.blur(input);
    });

    // onChange should NOT be called because attribute (4) + skill (MAX_SAFE_INTEGER) overflows precision
    expect(onChange).not.toHaveBeenCalled();

    // Input should be restored to previous value (0)
    expect(input.value).toBe("0");

    // role=status should explain precision overflow
    const status = container.querySelector('[role="status"]');
    expect(status).toBeTruthy();
    expect(status!.textContent).toContain("indisponível");
    expect(status!.textContent).toContain("precisão");
  });

  it("legacy sheet with skill value MAX_SAFE_INTEGER shows total unavailable (not rounded zero)", () => {
    const { container } = render(
      <SkillCardWrapper
        id="INVESTIGACAO"
        name="Investigação"
        attribute="INT"
        value={Number.MAX_SAFE_INTEGER}
        others={0}
        onlyTrained={false}
        onChange={vi.fn()}
        onRoll={vi.fn()}
      />,
    );

    // Total should show unavailable message, not "0" or rounded value
    const status = container.querySelector('[role="status"]');
    expect(status).toBeTruthy();
    expect(status!.textContent).toContain("indisponível");
    expect(status!.textContent).toContain("precisão");
    // Should NOT show "0" as total
    expect(status!.textContent).not.toBe("0");
    expect(status!.textContent).not.toContain("— 0");
  });

  it("normal value -50 continues saving and emits onChange", async () => {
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

    const input = container.querySelector(
      'input[id="INVESTIGACAO-value"]',
    ) as HTMLInputElement;
    expect(input).toBeTruthy();

    await act(async () => {
      fireEvent.change(input, { target: { value: "-50" } });
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    await act(async () => {
      fireEvent.blur(input);
    });

    expect(onChange).toHaveBeenCalledWith("INVESTIGACAO", "value", -50);

    // House rule warning should appear for negative value
    const negWarning = container.querySelector(
      '[id="INVESTIGACAO-value-negative-warning"]',
    );
    expect(negWarning).toBeTruthy();
    expect(negWarning!.textContent).toContain("regra da casa");
  });
});

describe("DOUBLE_CALL_DETECTION", () => {
  afterEach(() => {
    cleanup();
    updateSkillMock.mockClear();
  });

  it("shared onChange/updateSkill spy called exactly once after valid edit via debounce", async () => {
    const { container } = render(
      <SkillCardWrapper
        id="INVESTIGACAO"
        name="Investigação"
        attribute="INT"
        value={0}
        others={0}
        onlyTrained={false}
        onChange={updateSkillMock}
        onRoll={vi.fn()}
      />,
    );

    const input = container.querySelector(
      'input[id="INVESTIGACAO-value"]',
    ) as HTMLInputElement;
    expect(input).toBeTruthy();

    await act(async () => {
      fireEvent.change(input, { target: { value: "-50" } });
    });
    // Wait for debounce; no blur — blur would force validateAndEmit again
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });

    expect(updateSkillMock).toHaveBeenCalledTimes(1);
    expect(updateSkillMock).toHaveBeenCalledWith("INVESTIGACAO", "value", -50);
  });
});
