import { describe, expect, it } from "vitest";
import { buildTechnologyDifficulty, defaultTechnologyOptions } from "./technology-context";

describe("Technology contexts (Handbook pp. 11, 127)", () => {
  it("applies the construction and repair difficulty and time tables", () => {
    for (const [complexity, buildDc, buildTime, repairDc, repairTime] of [
      [0, 15, "2 horas", 10, "30 minutos"],
      [1, 20, "8 horas", 15, "2 horas"],
      [2, 25, "24 horas", 20, "8 horas"],
      [3, 30, "4 dias", 25, "24 horas"],
    ] as const) {
      const opts = { ...defaultTechnologyOptions, complexity };
      expect(buildTechnologyDifficulty("build-item", opts)).toEqual({ dc: buildDc, time: buildTime, modifiers: [] });
      expect(buildTechnologyDifficulty("repair-item", opts)).toEqual({ dc: repairDc, time: repairTime, modifiers: [] });
    }
  });

  it("reduces time, but not DC, for hurrying; tool and haste penalties are separate", () => {
    const options = { complexity: 2, hurry: true, noTools: true } as const;
    expect(buildTechnologyDifficulty("build-item", options)).toMatchObject({
      dc: 25, time: "16 horas", modifiers: [{ value: -5 }, { value: -5 }],
    });
    expect(buildTechnologyDifficulty("operate-device", options)).toMatchObject({
      dc: 20, modifiers: [{ value: -5 }],
    });
    expect(buildTechnologyDifficulty("operate-device", options)).not.toHaveProperty("time");
  });
});
