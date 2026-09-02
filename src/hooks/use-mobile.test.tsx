import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useIsMobile } from "./use-mobile";

function MobileStateProbe() {
  const isMobile = useIsMobile();

  return (
    <output>
      {isMobile === undefined ? "pending" : isMobile ? "mobile" : "desktop"}
    </output>
  );
}

describe("useIsMobile", () => {
  it("does not assume desktop before the viewport is resolved", () => {
    expect(renderToStaticMarkup(<MobileStateProbe />)).toContain("pending");
  });
});
