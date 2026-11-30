import { describe, expect, it } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import {
  buildContextualSkillTarget,
  describeContextualSkillResult,
  listContextualSkillUses,
  listAdjudicationSkillUses,
} from "./contextual-skill-uses";
import { resolveCharacterSkillCheckOutcome } from "./resolve-character-skill";

describe("contextual skill uses", () => {
  it("lists distinct task-specific DCs without assigning a preset to Expertise or attack skills", () => {
    expect(listContextualSkillUses("INVESTIGACAO").map(({ dc }) => dc)).toEqual(
      [10, 15, 15, 10],
    );
    expect(listContextualSkillUses("ESPECIALIDADE")).toEqual([]);
    expect(listContextualSkillUses("COMBATE_CORPO_A_CORPO")).toEqual([]);
    expect(() => buildContextualSkillTarget("PERSUASAO", "diagnose")).toThrow();
    expect(
      buildContextualSkillTarget("INTUICAO", "evaluate-mood").target.value,
    ).toBe(20);
  });

  it("reuses the resolver's trained-only requirement and counts the medical supplies penalty", () => {
    const skill = INITIAL_SKILLS.find(({ id }) => id === "TRATAMENTO")!;
    const context = buildContextualSkillTarget(skill.id, "diagnose", {
      withoutSupplies: true,
    });
    const request = {
      skillId: skill.id,
      skills: [{ ...skill, value: 0 }],
      attributes: [
        {
          id: "INT",
          name: "Intelecto",
          abbreviation: "INT",
          color: "blue",
          value: 2,
          type: "attribute" as const,
        },
      ],
      ...context,
    };
    expect(() => resolveCharacterSkillCheckOutcome(request, () => 12)).toThrow(
      /requires training/,
    );
    const result = resolveCharacterSkillCheckOutcome(
      { ...request, skills: [{ ...skill, value: 1 }] },
      () => 12,
    );
    expect(result).toMatchObject({
      kind: "resolved",
      result: { skill: { check: { total: 10, outcome: "success" } } },
    });
  });

  it.each([
    ["success", 1, "sem modificador"],
    ["success", 2, "+2"],
    ["success", 5, "+2"],
    ["failure", -1, "−5"],
    ["failure", -2, "não pode ser analisada"],
    ["failure", -5, "não pode ser analisada"],
  ] as const)(
    "distinguishes evidence that can be analyzed (%s, %i)",
    (outcome, degree, message) => {
      expect(
        describeContextualSkillResult("gather-evidence", outcome, degree),
      ).toContain(message);
    },
  );

  it("warns that inquiries attract attention only at two or more degrees of failure", () => {
    expect(
      describeContextualSkillResult("gather-local-rumors", "failure", -1),
    ).not.toContain("alerta");
    expect(
      describeContextualSkillResult("gather-local-rumors", "failure", -2),
    ).toContain("alerta alguém");
  });

  it("derives advice, not an NPC mutation, from confirmed degree thresholds", () => {
    expect(
      describeContextualSkillResult("influence-attitude", "success", 1),
    ).toContain("1 passo");
    expect(
      describeContextualSkillResult("influence-attitude", "success", 3),
    ).toContain("2 passo");
    expect(
      describeContextualSkillResult("influence-attitude", "failure", -1),
    ).toMatch(/não indica mudança/);
    expect(
      describeContextualSkillResult("influence-attitude", "failure", -2),
    ).toMatch(/piorar um passo/);
    expect(
      describeContextualSkillResult("evaluate-mood", "failure", -2),
    ).toMatch(/mestre/);
  });
});

describe("contextual evidence analysis", () => {
  it("passes analysis DC and collection quality to the existing skill resolver", () => {
    const context = buildContextualSkillTarget(
      "INVESTIGACAO",
      "analyze-evidence",
      {
        evidenceAnalysis: {
          daysSinceEvent: 2,
          outdoors: true,
          disturbance: "disturbed",
          collection: "well-collected",
        },
      },
    );
    expect(context).toEqual({
      target: { kind: "cd", label: "Analisar uma evidência", value: 26 },
      modifiers: [{ value: 2, label: "Evidência bem coletada" }],
    });
    expect(
      describeContextualSkillResult("analyze-evidence", "failure", -1),
    ).not.toContain("enganosa");
    expect(
      describeContextualSkillResult("analyze-evidence", "failure", -2),
    ).toContain("enganosa");
  });
});

it("provides long-term-care guidance and applies the separate self-treatment and supplies circumstances", () => {
  const context = buildContextualSkillTarget("TRATAMENTO", "long-term-care", {
    selfTreatment: true,
    withoutSupplies: true,
  });
  expect(context.target.value).toBe(15);
  expect(context.modifiers).toEqual([
    { value: -5, label: "Sem suprimentos médicos" },
    { value: -5, label: "Tratamento em si mesmo" },
  ]);
  expect(
    describeContextualSkillResult("long-term-care", "success", 1),
  ).toContain("tempo de recuperação em uma graduação");
  expect(
    describeContextualSkillResult("long-term-care", "failure", -1),
  ).toContain("não acelera");
});

describe("contextual adjudication for opposed checks", () => {
  it("classifies a feint without offering or calculating a fictitious fixed DC", () => {
    expect(listContextualSkillUses("ENGANACAO")).toEqual([]);
    expect(listAdjudicationSkillUses("ENGANACAO")).toContainEqual(expect.objectContaining({ id: "feint-opposed", skillId: "ENGANACAO" }));
    expect(() => buildContextualSkillTarget("ENGANACAO", "feint-opposed")).toThrow();
  });

  it("retains distinct fixed and opposed uses of a trained skill", () => {
    expect(listContextualSkillUses("PRESTIDIGITACAO").map(({dc}) => dc)).toEqual([10, 30]);
    expect(listAdjudicationSkillUses("PRESTIDIGITACAO").map(({id}) => id)).toContain("observed-trick");
  });
});


describe("Ferramentas Improvisadas (Deluxe p. 137)", () => {
  const advantage = { id: "improvised-1", advantageId: "ferramentas_improvisadas", ranks: 1 };

  it.each([
    ["ATLETISMO", "climb-surface"],
    ["TECNOLOGIA", "operate-device"],
    ["TECNOLOGIA", "build-item"],
    ["TECNOLOGIA", "repair-item"],
    ["TRATAMENTO", "diagnose"],
    ["TRATAMENTO", "long-term-care"],
  ])("applies only the tools circumstance to %s / %s", (skillId, useId) => {
    const get = (tools: "adequate" | "improvised" | "none", ranks?: number) =>
      buildContextualSkillTarget(skillId, useId, {
        tools,
        advantages: ranks === undefined ? [] : [{ ...advantage, ranks }],
      });
    expect(get("adequate", 1).modifiers).toEqual([]);
    expect(get("improvised").modifiers.map(({ value }) => value)).toEqual([-5]);
    expect(get("improvised", 0).modifiers.map(({ value }) => value)).toEqual([-5]);
    expect(get("improvised", 1).modifiers).toEqual([]);
    expect(get("none", 1).modifiers.map(({ value }) => value)).toEqual([-2]);
  });

  it("does not discard other penalties, affect an unrelated use or change the DC", () => {
    const options = { tools: "none" as const, selfTreatment: true, advantages: [advantage] };
    expect(buildContextualSkillTarget("TRATAMENTO", "diagnose", options)).toMatchObject({
      target: { value: 10 },
      modifiers: [{ value: -2 }, { label: "Tratamento em si mesmo", value: -5 }],
    });
    expect(buildContextualSkillTarget("ATLETISMO", "ordinary-jump", options).modifiers).toEqual([]);
  });
});
