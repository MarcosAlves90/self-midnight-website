import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { Attribute, Skill } from "@/lib/types/character";
import {
  resolveCharacterRoutineSkillCheckOutcome,
  type CharacterSkillCheckOutcome,
} from "@/modules/skill-resolution";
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
  onlyTrained: true,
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

  it("offers a routine action for an eligible trained skill", () => {
    const markup = renderToStaticMarkup(
      <SkillCheckDialog
        open
        onOpenChange={() => undefined}
        skill={skill}
        attributes={attributes}
      />,
    );

    expect(markup).toContain("Testar como rotina");
    expect(markup).toContain("Rolar perícia");
    expect(markup).toContain("sem pressão");
    expect(markup).toContain("ainda pode fazer uma rolagem normal");
  });

  it("explains Expertise's untrained exception without offering roll actions", () => {
    const expertise: Skill = {
      ...skill,
      id: "ESPECIALIDADE-1",
      parentId: "ESPECIALIDADE",
      specialization: "Ciência",
      name: "Especialidade: Ciência",
      value: 0,
    };
    const markup = renderToStaticMarkup(
      <SkillCheckDialog
        open
        onOpenChange={() => undefined}
        skill={expertise}
        attributes={attributes}
      />,
    );

    expect(markup).not.toContain("Testar como rotina");
    expect(markup).not.toContain("Rolar perícia");
    expect(markup).toContain(
      "Algumas tarefas básicas de Especialidade podem ser feitas sem treinamento",
    );
    expect(markup).toContain(
      "Este diálogo não tem contexto de tarefa para aplicar essa exceção.",
    );
  });

  it("explains why Acrobatics cannot be rolled without training", () => {
    const acrobatics: Skill = {
      ...skill,
      id: "ACROBACIA",
      name: "Acrobacia",
      value: 0,
    };
    const markup = renderToStaticMarkup(
      <SkillCheckDialog
        open
        onOpenChange={() => undefined}
        skill={acrobatics}
        attributes={attributes}
      />,
    );

    expect(markup).toContain("Esta perícia exige pelo menos uma graduação.");
    expect(markup).not.toContain("Testar como rotina");
    expect(markup).not.toContain("Rolar perícia");
  });

  it("offers a routine action for a skill usable untrained", () => {
    const intimidation: Skill = {
      ...skill,
      id: "INTIMIDACAO",
      name: "Intimidação",
      attribute: "PRE",
      value: 0,
      onlyTrained: false,
    };
    const markup = renderToStaticMarkup(
      <SkillCheckDialog
        open
        onOpenChange={() => undefined}
        skill={intimidation}
        attributes={[
          ...attributes,
          {
            ...attributes[0],
            id: "PRE",
            name: "Presença",
            abbreviation: "PRE",
          },
        ]}
      />,
    );

    expect(markup).toContain("Testar como rotina");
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

  it("presents routine outcomes with the engine's fixed d20 result", () => {
    const outcome = resolveCharacterRoutineSkillCheckOutcome({
      skillId: skill.id,
      skills: [skill],
      attributes,
      target: { label: "CD 20", value: 20, kind: "cd" },
    });

    expect(presentSkillCheckOutcome(outcome)).toMatchObject({
      status: "success",
      methodLabel: "Teste de rotina (d20 = 10)",
      d20: 10,
      total: 24,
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
