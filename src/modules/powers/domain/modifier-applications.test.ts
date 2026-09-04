import { describe, expect, it } from "vitest";

import type { ModifierInstance } from "./types";
import {
  countModifierApplications,
  getAfflictionMaximumDegree,
} from "./modifier-applications";

const modifier = {
  id: "condicao-extra",
  name: "Condição Extra",
  type: "extra" as const,
  costPerRank: 1,
  appliesTo: ["aflicao"],
  description: "Adiciona uma condição por aplicação",
};

function instance(
  id: string,
  options?: Record<string, unknown>,
): ModifierInstance {
  return {
    id,
    modifierId: modifier.id,
    modifier,
    options,
  };
}

describe("modifier applications", () => {
  it("uses the configured modifier rank as the number of applications", () => {
    expect(
      countModifierApplications(
        [instance("extra", { rank: 2 })],
        "aflicao",
        "condicao-extra",
      ),
    ).toBe(2);
  });

  it("counts only modifier instances scoped to the requested effect", () => {
    expect(
      countModifierApplications(
        [
          instance("aflicao-extra"),
          {
            ...instance("dano-extra"),
            appliesTo: ["dano"],
          },
        ],
        "aflicao",
        "condicao-extra",
      ),
    ).toBe(1);
  });

  it.each([
    [0, 3],
    [1, 2],
    [2, 1],
    [4, 1],
  ] as const)(
    "caps an affliction at %s limited-degree applications",
    (applications, expectedMaximum) => {
      expect(getAfflictionMaximumDegree(applications)).toBe(expectedMaximum);
    },
  );
});
