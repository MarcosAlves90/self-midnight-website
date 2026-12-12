// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Stage from "./tabletop-dice-stage";

// Match the existing component harness: Moto's Node exposes a partial
// navigator before ReactDOM imports, while stock desktop jsdom has both.
vi.hoisted(() => {
  const original = globalThis.navigator;
  if (typeof original?.userAgent !== "string") {
    Object.defineProperty(globalThis, "navigator", {
      value: { ...original, userAgent: "Node.js", get onLine() { return original?.onLine ?? true; } },
      configurable: true,
    });
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("real tabletop dice stage", () => {
  it.each([7, 25, 128])("renders all %s authorized faces without increasing animation work", (count) => {
    // The live Firefox smoke exercises positioning, styles and canvas pixels.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const faces = Array.from({ length: count }, (_, i) => ((i * 7) % 20) + 1);
    const { container } = render(<Stage faces={faces} />);
    const staticFaces = Array.from(container.querySelectorAll("[data-static-dice] [data-die-face]"))
      .map((chip) => Number(chip.textContent));
    expect(staticFaces).toEqual(faces.slice(6));
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
    expect(container.querySelector("canvas")?.getAttribute("height")).toBe("112");
  });
});
