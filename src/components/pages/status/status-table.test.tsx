import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { attributeAccentStyle } from "./attribute-presentation";
import {
  StatusTable, StatusTableBody, StatusTableFooter, StatusTableHeader,
  StatusTableHeading, StatusTableNumber, StatusTableRow,
} from "./status-table";

describe("Status table presentation", () => {
  it("retains the canonical AttributeCard accents and its neutral fallback", () => {
    const expected = [
      ["red", "#ef6476"], ["green", "#45bb83"], ["amber", "#e9954d"],
      ["yellow", "#e4c759"], ["maroon", "#af526c"], ["blue", "#5caafb"],
      ["indigo", "#8792ff"], ["purple", "#be83ef"], ["unknown", "var(--muted-foreground)"],
    ];
    for (const [color, accent] of expected) {
      expect(attributeAccentStyle(color)).toEqual({
        "--attribute-accent": accent,
        "--attribute-tint": "color-mix(in oklab, var(--attribute-accent) 8%, var(--background))",
      });
    }
  });

  it("makes accent line and tint separate opt-ins and keeps neutral rows uncolored", () => {
    const row = (accent?: Parameters<typeof StatusTableRow>[0]["accent"]) =>
      renderToStaticMarkup(<StatusTableRow accent={accent}><td>Nome</td></StatusTableRow>);
    expect(row()).not.toMatch(/data-status-accent|--attribute-accent|border-l-2/);
    expect(row({ color: "amber", tint: true })).toContain("#e9954d");
    expect(row({ color: "amber", tint: true })).not.toContain("border-l-2");
    expect(row({ color: "yellow", line: true })).toContain("#e4c759");
    expect(row({ color: "yellow", line: true })).not.toContain("bg-(--attribute-tint)");
    expect(row({ line: true, tint: true })).toContain("--attribute-accent:var(--muted-foreground)");
    expect(row({ line: true, tint: true })).toContain("hover:bg-(--attribute-tint)");
  });

  it("keeps semantic headers, muted corners, numeric alignment and optional real footers", () => {
    const header = <StatusTableHeader sticky><StatusTableHeading numeric>PP</StatusTableHeading></StatusTableHeader>;
    const table = (footer?: React.ReactNode) => renderToStaticMarkup(
      <StatusTable aria-label="Exemplo">{header}
        <StatusTableBody><StatusTableRow><StatusTableNumber>−12</StatusTableNumber></StatusTableRow></StatusTableBody>
        {footer}
      </StatusTable>,
    );
    expect(table()).toMatch(/<thead[^>]*sticky[^>]*>.*rounded-tl-md.*rounded-tr-md.*<th[^>]*bg-muted\/50[^>]*text-center[^>]*scope="col">PP<\/th>/);
    expect(table()).toMatch(/<td[^>]*text-center[^>]*tabular-nums[^>]*>−12<\/td>/);
    expect(table()).not.toContain("<tfoot");
    expect(table(<StatusTableFooter sticky aria-label="Total" />)).toMatch(/<tfoot[^>]*sticky[^>]*bg-background[^>]*aria-label="Total"/);
  });
});
