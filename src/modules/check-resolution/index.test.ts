import { describe, expect, it } from "vitest";

import { rerollCheck, resolveCheck } from ".";
import type { RerollCheckRequest } from ".";

describe("check-resolution public barrel", () => {
  it("exports the reroll operation and its public contract", () => {
    const request: RerollCheckRequest = {
      previous: resolveCheck({
        kind: "pericia",
        d20: 4,
        modifiers: [{ label: "Perícia", value: 5 }],
        target: { label: "CD", value: 15, kind: "cd" },
      }),
    };

    expect(rerollCheck(request, () => 18).result.total).toBe(23);
  });
});
