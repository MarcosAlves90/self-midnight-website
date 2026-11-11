/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Skill } from "@/lib/types/character";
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

const mocks = vi.hoisted(() => ({
  rollDice: vi.fn(),
  markFieldDirty: vi.fn(),
}));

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
    markFieldDirty: mocks.markFieldDirty,
    lastPrecisionViolation: null,
  }),
}));
vi.mock("@/lib/dice-system", () => ({ rollDice: mocks.rollDice }));

import SkillCard from "./skill-card";

const skill: Skill = {
  id: "INVESTIGACAO",
  name: "Investigação",
  attribute: "INT",
  value: 8,
  others: 2,
  onlyTrained: false,
};

function renderCard(overrides: Partial<Skill> = {}) {
  const onRoll = vi.fn();
  render(
    <table>
      <tbody>
        <SkillCard
          {...skill}
          {...overrides}
          onChange={vi.fn()}
          onRoll={onRoll}
          rollMode="direct"
        />
      </tbody>
    </table>,
  );
  return onRoll;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SKILL_CARD_ROLL_MODE", () => {
  it("direct mode rolls without opening the skill setup dialog", () => {
    const onRoll = renderCard();
    fireEvent.click(
      screen.getByRole("button", { name: "Rolar perícia Investigação" }),
    );

    expect(mocks.rollDice).toHaveBeenCalledWith({
      count: 1,
      faces: 20,
      modifiers: [4, 8, 2],
      notify: true,
      color: "blue",
    });
    expect(onRoll).not.toHaveBeenCalled();
  });

  it("untrained Expertise retains the adjudication dialog in direct mode", () => {
    const onRoll = renderCard({
      id: "ESPECIALIDADE-1",
      name: "Especialidade: Ciência",
      parentId: "ESPECIALIDADE",
      specialization: "Ciência",
      onlyTrained: true,
      value: 0,
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: "Rolar perícia Especialidade: Ciência",
      }),
    );

    expect(onRoll).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "ESPECIALIDADE-1",
        parentId: "ESPECIALIDADE",
        specialization: "Ciência",
      }),
    );
    expect(mocks.rollDice).not.toHaveBeenCalled();
  });
});
