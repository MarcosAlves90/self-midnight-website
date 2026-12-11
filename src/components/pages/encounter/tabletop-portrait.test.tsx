// @vitest-environment jsdom
import type { ImgHTMLAttributes, Ref } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TabletopPortrait } from "./tabletop-portrait";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});

vi.mock("next/image", () => ({
  default: ({ src, className, onLoad, onError, ref }: ImgHTMLAttributes<HTMLImageElement> & {
    ref: Ref<HTMLImageElement>;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element -- The mock exposes native image events and cache fields.
    <img src={src} className={className} onLoad={onLoad} onError={onError} ref={ref} alt="" />
  ),
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const first = "https://res.cloudinary.com/demo/a.png";
const second = "https://res.cloudinary.com/demo/b.png";
const portrait = (src?: string) => <TabletopPortrait src={src} width={28} height={28} fallback={<span>PG</span>} />;

it("shows a loading tile, then the portrait, and starts fresh when the source changes", () => {
  const { container, rerender } = render(portrait(first));
  const status = () => container.querySelector("[data-tabletop-portrait]")!.getAttribute("data-tabletop-portrait");
  const img = () => container.querySelector("img")!;
  expect(status()).toBe("loading");
  expect(img().classList.contains("invisible")).toBe(true);
  fireEvent.load(img());
  expect(status()).toBe("loaded");
  const oldImage = img();

  rerender(portrait(second));
  expect(status()).toBe("loading");
  fireEvent.error(oldImage);
  expect(status()).toBe("loading");
  fireEvent.error(img());
  expect(status()).toBe("error");
  expect(container.textContent).toBe("PG");

  rerender(portrait());
  expect(status()).toBe("empty");
  expect(img()).toBeNull();
  expect(container.textContent).toBe("PG");
});

it("reveals a successful cached portrait even when no fresh load event is delivered", () => {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(128);
  const { container } = render(portrait(first));
  expect(container.querySelector('[data-tabletop-portrait="loaded"]')).not.toBeNull();
  expect(container.querySelector("img")!.classList.contains("invisible")).toBe(false);
});
