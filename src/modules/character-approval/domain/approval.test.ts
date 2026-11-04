import { describe, expect, it } from "vitest";
import { evaluateCharacterApproval } from "./approval";
import type { Complication } from "@/lib/types/character";

function complication(
  id: string,
  name: string,
  description = "Descrição suficiente",
): Complication {
  return { id, name, description };
}

describe("evaluateCharacterApproval", () => {
  it("aprova duas complicações distintas e válidas, incluindo uma Motivação", () => {
    const report = evaluateCharacterApproval([
      complication("motivation", "Motivação: Justiça"),
      complication("identity", "Identidade", "A identidade civil é protegida."),
    ]);

    expect(report).toMatchObject({
      status: "approved",
      isApproved: true,
      validComplicationCount: 2,
      hasMotivation: true,
      missing: [],
    });
  });

  it("reconhece Motivação sem depender de acento ou caixa", () => {
    const report = evaluateCharacterApproval([
      complication("motivation", "  motivacao: justica  "),
      complication("enemy", "Inimigo"),
    ]);

    expect(report.isApproved).toBe(true);
    expect(report.hasMotivation).toBe(true);
  });

  it("mantém a ficha pendente quando faltam duas complicações válidas", () => {
    const report = evaluateCharacterApproval([
      complication("motivation", "Motivação: Responsabilidade"),
      complication("incomplete", "Identidade", "  "),
    ]);

    expect(report).toMatchObject({
      status: "pending",
      isApproved: false,
      validComplicationCount: 1,
      hasMotivation: true,
      missing: ["minimum-complications"],
    });
  });

  it("mantém a ficha pendente quando não há uma Motivação válida", () => {
    const report = evaluateCharacterApproval([
      complication("identity", "Identidade"),
      complication("enemy", "Inimigo"),
    ]);

    expect(report).toMatchObject({
      status: "pending",
      isApproved: false,
      validComplicationCount: 2,
      hasMotivation: false,
      missing: ["motivation"],
    });
  });

  it("não conta duas vezes o mesmo id de complicação", () => {
    const report = evaluateCharacterApproval([
      complication("same", "Motivação: Justiça"),
      complication("same", "Inimigo"),
    ]);

    expect(report.validComplicationCount).toBe(1);
    expect(report.isApproved).toBe(false);
  });
});
