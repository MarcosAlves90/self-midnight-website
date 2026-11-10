/**
 * @vitest-environment jsdom
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { Skill } from "@/lib/types/character";
import SkillCard from "./skill-card";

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

function parseMarkup(markup: string): Document {
  return new DOMParser().parseFromString(markup, "text/html");
}

describe("ACCESSIBLE_NEGATIVE_WARNING", () => {
  it("value input has aria-describedby pointing to DOM element with house rule text", () => {
    const markup = renderCard();
    const doc = parseMarkup(markup);

    const valueInput = doc.querySelector('input[id="INVESTIGACAO-value"]');
    expect(valueInput).not.toBeNull();

    const describedby = valueInput!.getAttribute("aria-describedby");
    expect(describedby).not.toBeNull();

    const target = doc.getElementById(describedby!);
    expect(target).not.toBeNull();
    expect(target!.textContent).toContain("regra da casa");
    expect(target!.textContent).toContain("sem crédito de PP");
  });

  it("others field has no aria-describedby for house rule warning", () => {
    const markup = renderCard();
    const doc = parseMarkup(markup);

    const othersInput = doc.querySelector('input[id="INVESTIGACAO-others"]');
    expect(othersInput).not.toBeNull();

    const describedby = othersInput!.getAttribute("aria-describedby");
    if (describedby) {
      const target = doc.getElementById(describedby);
      if (target) {
        expect(target.textContent).not.toContain("regra da casa");
      }
    }
  });

  it("positive value input has no aria-describedby pointing to house rule warning", () => {
    const markup = renderCard({ ...baseSkill, value: 2 });
    const doc = parseMarkup(markup);

    const valueInput = doc.querySelector('input[id="INVESTIGACAO-value"]');
    expect(valueInput).not.toBeNull();

    const describedby = valueInput!.getAttribute("aria-describedby");
    if (describedby) {
      const target = doc.getElementById(describedby);
      if (target) {
        expect(target.textContent).not.toContain("regra da casa");
      }
    }
  });
});
