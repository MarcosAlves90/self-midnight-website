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
  canUseSkillRoutine,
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
    expect(markup).toContain("Teste sob pressão");
  });

  it("offers a labeled optional opponent name for passive opposition", () => {
    const markup = renderToStaticMarkup(
      <>
        <SkillCheckDialog
          open
          onOpenChange={() => undefined}
          skill={skill}
          attributes={attributes}
        />
        <SkillCheckDialog
          open
          onOpenChange={() => undefined}
          skill={skill}
          attributes={attributes}
        />
      </>,
    );
    const passiveControlIds = Array.from(
      markup.matchAll(/<(?:select|input)\b([^>]*)>/g),
      ([, attributes]) => {
        if (
          !/name="skill-check-(?:target-mode|opponent-label|opposition-modifier)"/.test(
            attributes,
          )
        ) {
          return undefined;
        }
        return attributes.match(/\bid="([^"]+)"/)?.[1];
      },
    ).filter((id): id is string => id !== undefined);

    expect(markup).toContain("Tipo de alvo");
    expect(markup).toContain("Oponente passivo (opcional)");
    expect(markup).toContain("Modificador passivo do oponente");
    expect(passiveControlIds).toHaveLength(6);
    expect(new Set(passiveControlIds).size).toBe(6);
    passiveControlIds.forEach((id) => expect(markup).toContain(`for="${id}"`));
  });

  it("keeps pressure and task routine eligibility checkbox IDs unique across mounted dialogs", () => {
    const markup = renderToStaticMarkup(
      <>
        <SkillCheckDialog
          open
          onOpenChange={() => undefined}
          skill={skill}
          attributes={attributes}
          initialUnderPressure
          masteredSkillIds={[skill.id]}
        />
        <SkillCheckDialog
          open
          onOpenChange={() => undefined}
          skill={skill}
          attributes={attributes}
          initialUnderPressure
          masteredSkillIds={[skill.id]}
        />
      </>,
    );
    const checkboxIds = Array.from(
      markup.matchAll(/<button\b([^>]*)>/g),
      ([, attributes]) => attributes,
    )
      .filter((attributes) => attributes.includes('role="checkbox"'))
      .map((attributes) => attributes.match(/\bid="([^"]+)"/)?.[1])
      .filter((id): id is string => id !== undefined);

    expect(checkboxIds).toHaveLength(4);
    expect(new Set(checkboxIds).size).toBe(4);
    checkboxIds.forEach((id) => expect(markup).toContain(`for="${id}"`));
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

  it("requires context and GM approval for untrained Expertise", () => {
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

    expect(markup).toContain('name="skill-check-expertise-task-context"');
    expect(markup).toContain(
      "O mestre autoriza tentar esta tarefa sem treinamento",
    );
    expect(markup).toContain("CD 10–15");
    expect(markup).toContain("Rolar perícia");
    expect(markup).toContain('min="10"');
    expect(markup).toContain('max="15"');
    expect(markup).toContain('disabled=""');
    expect(markup).not.toContain("Testar como rotina");
    expect(markup).not.toContain("Usar Maestria em Perícia");
    expect(markup).toMatch(
      /<div class="grid gap-2" hidden="">[\s\S]*?name="skill-check-target-mode"[\s\S]*?Oposição passiva/,
    );
    expect(markup).toMatch(
      /<div class="hidden" hidden="">[\s\S]*?Oponente passivo[\s\S]*?name="skill-check-opponent-label"/,
    );
    expect(markup).toMatch(
      /<div class="rounded-md border border-border\/60 bg-muted\/20 p-3" hidden="">[\s\S]*?Teste sob pressão/,
    );
    expect(markup).toContain(
      "Algumas tarefas básicas de Especialidade podem ser feitas sem treinamento",
    );
  });

  it("never enables routine or Skill Mastery for untrained Expertise", () => {
    const eligibility = {
      skillId: "ESPECIALIDADE-1",
      canAttemptCheck: true,
      underPressure: false,
      taskNormallyAllowsRoutine: true,
      masteredSkillIds: ["ESPECIALIDADE-1"],
      untrainedExpertise: true,
    } as Parameters<typeof canUseSkillRoutine>[0];

    expect(canUseSkillRoutine(eligibility)).toBe(false);
    expect(canUseSkillRoutine({ ...eligibility, underPressure: true })).toBe(
      false,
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

  it("parses signed integer modifiers for passive opposition", async () => {
    type ModifierParser = (value: string) => number | null;
    const modifierHelpers =
      (await import("./skill-check-dialog")) as unknown as {
        parseSkillCheckOppositionModifier?: ModifierParser;
      };
    const parse = modifierHelpers.parseSkillCheckOppositionModifier;

    expect(typeof parse).toBe("function");
    if (!parse)
      throw new Error("passive-opposition modifier parser is missing");

    expect(parse("+5")).toBe(5);
    expect(parse("-2")).toBe(-2);
    expect(parse("0")).toBe(0);
    expect(parse("")).toBeNull();
    expect(parse("1.5")).toBeNull();
  });

  it("uses an optional opponent label without changing the passive target", async () => {
    type PassiveTargetBuilder = (
      opponentLabel: string,
      modifier: number,
    ) => {
      label: string;
      modifierTotal: number;
      total: number;
      mode: "routine";
    };
    const dialogHelpers = (await import("./skill-check-dialog")) as unknown as {
      buildSkillCheckPassiveTarget?: PassiveTargetBuilder;
    };
    const build = dialogHelpers.buildSkillCheckPassiveTarget;

    expect(typeof build).toBe("function");
    if (!build) throw new Error("passive target builder is missing");

    expect(build("Sentinela", 5)).toMatchObject({
      label: "Sentinela",
      total: 15,
    });
    expect(build(" ", 5)).toMatchObject({
      label: "Oposição passiva",
      total: 15,
    });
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

  it("presents the task context from the adjudicated skill request", () => {
    const outcome = resolvedOutcome("success");
    if (outcome.kind !== "resolved")
      throw new Error("expected a resolved check");
    outcome.result.request = {
      ...outcome.result.request,
      expertiseUntrainedAdjudication: {
        taskContext: "Identificar um fato científico comum",
        gmApproved: true,
      },
    };

    expect(presentSkillCheckOutcome(outcome)).toMatchObject({
      taskContext: "Identificar um fato científico comum",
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

  it("requires ordinary routine eligibility and mastery for under-pressure checks", async () => {
    const request = {
      skillId: skill.id,
      skills: [skill],
      attributes,
      target: { label: "CD 20", value: 20, kind: "cd" as const },
    };
    type EligibilityInput = {
      skillId: string;
      canAttemptCheck: boolean;
      underPressure: boolean;
      taskNormallyAllowsRoutine: boolean;
      masteredSkillIds: readonly string[];
    };
    type ResolutionInput = EligibilityInput & { request: typeof request };
    type RoutineHelpers = {
      canUseSkillRoutine?: (input: EligibilityInput) => boolean;
      resolveSkillRoutineCheck?: (input: ResolutionInput) => unknown;
    };
    const loadedModule =
      (await import("./skill-check-dialog")) as unknown as RoutineHelpers;
    const canUse = loadedModule.canUseSkillRoutine;
    const resolve = loadedModule.resolveSkillRoutineCheck;
    expect(typeof canUse).toBe("function");
    expect(typeof resolve).toBe("function");
    if (!canUse || !resolve) {
      throw new Error("expected Skill Mastery routine helpers to exist");
    }

    const base = {
      skillId: skill.id,
      canAttemptCheck: true,
      underPressure: true,
      taskNormallyAllowsRoutine: true,
      masteredSkillIds: [skill.id],
    };
    expect(canUse({ ...base, masteredSkillIds: [] })).toBe(false);
    expect(canUse({ ...base, taskNormallyAllowsRoutine: false })).toBe(false);
    expect(canUse(base)).toBe(true);
    expect(
      canUse({
        ...base,
        underPressure: false,
        taskNormallyAllowsRoutine: false,
        masteredSkillIds: [],
      }),
    ).toBe(true);
    expect(canUse({ ...base, canAttemptCheck: false })).toBe(false);

    const masteredOutcome = resolve({ ...base, request });
    expect(masteredOutcome).not.toBeNull();
    expect(
      presentSkillCheckOutcome(
        masteredOutcome as Parameters<typeof presentSkillCheckOutcome>[0],
      ),
    ).toMatchObject({
      methodLabel:
        "Teste de rotina sob pressão (Maestria em Perícia; d20 = 10)",
      d20: 10,
    });
    expect(
      resolve({ ...base, taskNormallyAllowsRoutine: false, request }),
    ).toBeNull();
    expect(resolve({ ...base, masteredSkillIds: [], request })).toBeNull();

    const normalOutcome = resolve({
      ...base,
      underPressure: false,
      masteredSkillIds: [],
      request,
    });
    expect(normalOutcome).not.toBeNull();
    expect(
      presentSkillCheckOutcome(
        normalOutcome as Parameters<typeof presentSkillCheckOutcome>[0],
      ),
    ).toMatchObject({ methodLabel: "Teste de rotina (d20 = 10)", d20: 10 });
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

it("offers the investigation contexts alongside the unchanged generic check", () => {
  const markup = renderToStaticMarkup(
    <SkillCheckDialog
      open
      onOpenChange={() => {}}
      skill={skill}
      attributes={attributes}
    />,
  );
  expect(markup).toContain('value="gather-local-rumors"');
  expect(markup).toContain('value="gather-evidence"');
  expect(markup).toContain("Teste genérico");
  expect(markup).not.toContain('value="diagnose"');
});

it("only offers the Quickness duration estimator for a sheet with the effect", () => {
  const baseline = { open: true, onOpenChange: () => undefined, skill, attributes };
  expect(renderToStaticMarkup(<SkillCheckDialog {...baseline} />)).not.toContain("Estimar duração com Rapidez");
  const result = renderToStaticMarkup(<SkillCheckDialog {...baseline} powers={[{
    id: "quicker", name: "Ação rápida", rank: 9, descriptors: [], modifiers: [],
    effects: [{ id: "rapidez", name: "Rapidez", description: "", baseCost: 1, category: "movimento",
      action: "livre", range: "pessoal", duration: "sustentado" }],
    effectOptions: { rapidez: { rank: 7 } },
  }]} />);
  expect(result).toContain("Estimar duração com Rapidez");
  expect(result).toContain("graduação 7");
  expect(result).not.toContain("graduação 9");
});
