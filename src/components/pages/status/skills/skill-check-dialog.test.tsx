import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { Attribute, Skill } from "@/lib/types/character";
import type { CharacterSkillCheckOutcome } from "@/modules/skill-resolution";
import {
  SkillCheckDialog,
  parseSkillCheckDifficulty,
  presentSkillCheckOutcome,
} from "./skill-check-dialog";

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div data-testid="dialog">{children}</div> : null,
  DialogContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogDescription: ({ children }: { children: ReactNode }) => (
    <p>{children}</p>
  ),
  DialogFooter: ({ children }: { children: ReactNode }) => (
    <footer>{children}</footer>
  ),
  DialogHeader: ({ children }: { children: ReactNode }) => (
    <header>{children}</header>
  ),
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

const skill: Skill = {
  id: "INVESTIGACAO",
  name: "Investigação",
  attribute: "INT",
  value: 8,
  others: 2,
};

const attributes: Attribute[] = [
  {
    id: "INT",
    name: "Intelecto",
    abbreviation: "INT",
    color: "blue",
    value: 4,
    type: "attribute",
  },
];

function resolvedOutcome(
  outcome: "success" | "failure",
): CharacterSkillCheckOutcome {
  return {
    kind: "resolved",
    result: {
      request: {
        skillId: skill.id,
        skills: [skill],
        attributes,
        target: { label: "CD 20", value: 20, kind: "cd" },
      },
      skill: {
        request: {
          skillId: skill.id,
          modifiers: [
            { label: "Intelecto", value: 4 },
            { label: "Investigação", value: 8 },
            { label: "Outros", value: 2 },
          ],
          target: { label: "CD 20", value: 20, kind: "cd" },
        },
        check: {
          request: {
            kind: "pericia",
            d20: 12,
            modifiers: [
              { label: "Intelecto", value: 4 },
              { label: "Investigação", value: 8 },
              { label: "Outros", value: 2 },
            ],
            target: { label: "CD 20", value: 20, kind: "cd" },
          },
          modifierTotal: 14,
          total: outcome === "success" ? 26 : 18,
          margin: outcome === "success" ? 6 : -2,
          degree: outcome === "success" ? 2 : -1,
          outcome,
          naturalResult: "none",
          explanation: outcome === "success" ? "sucesso" : "falha",
        },
      },
    },
  };
}

describe("SkillCheckDialog", () => {
  it("renders an accessible CD form for the selected skill", () => {
    const markup = renderToStaticMarkup(
      <SkillCheckDialog
        open
        onOpenChange={() => undefined}
        skill={skill}
        attributes={attributes}
      />,
    );

    expect(markup).toContain("Teste de Investigação");
    expect(markup).toContain('name="skill-check-difficulty"');
    expect(markup).toContain('value="15"');
    expect(markup).toContain("Rolar perícia");
    expect(markup).toContain("A CD é definida pelo mestre");
  });

  it("normalizes only non-negative integer difficulties", () => {
    expect(parseSkillCheckDifficulty("20")).toBe(20);
    expect(parseSkillCheckDifficulty(" 0 ")).toBe(0);
    expect(parseSkillCheckDifficulty("")).toBeNull();
    expect(parseSkillCheckDifficulty("12.5")).toBeNull();
    expect(parseSkillCheckDifficulty("-1")).toBeNull();
  });

  it("presents resolved outcomes without recalculating the engine result", () => {
    const view = presentSkillCheckOutcome(resolvedOutcome("success"));

    expect(view).toEqual({
      status: "success",
      title: "Sucesso",
      d20: 12,
      modifierTotal: 14,
      total: 26,
      margin: 6,
      degree: 2,
      explanation: "sucesso",
    });
  });

  it("presents automatic failures without inventing a d20 result", () => {
    const view = presentSkillCheckOutcome({
      kind: "automatic-failure",
      request: {
        skillId: skill.id,
        skills: [skill],
        attributes,
        target: { label: "CD 20", value: 20, kind: "cd" },
      },
      skill: {
        skillId: skill.id,
        modifiers: [],
        target: { label: "CD 20", value: 20, kind: "cd" },
      },
      requiredAbilityId: "INT",
      outcome: "failure",
      explanation: "falha automática",
    });

    expect(view).toEqual({
      status: "automatic-failure",
      title: "Falha automática",
      explanation: "falha automática",
    });
  });
});
