import { describe, expect, it } from "vitest";
import { parseCardTemplate } from "./card-template";

const template = {
  version: 1,
  name: "Corsário de bronze",
  frame: "corsair",
  accent: { mode: "custom", value: "#c3a179" },
  layout: "title-bottom",
  portrait: { fit: "cover" },
  ornaments: [
    { type: "motif", motif: "compass", x: 4, y: 4, width: 12, height: 8, opacity: 0.8, color: "#c3a179" },
  ],
};

describe("character card template import", () => {
  it("accepts and normalizes a valid standalone appearance without identity data", () => {
    expect(parseCardTemplate(JSON.stringify(template))).toEqual({
      ok: true,
      value: {
        ...template,
        accent: { mode: "custom", value: "#C3A179" },
        ornaments: [{ ...template.ornaments[0], color: "#C3A179" }],
      },
    });
  });
});

describe("card template constraints", () => {
  it("distinguishes an unsupported format version from malformed JSON", () => {
    expect(parseCardTemplate(JSON.stringify({ ...template, version: 2 })))
      .toEqual({ ok: false, issue: { code: "version", path: "$.version" } });
    expect(parseCardTemplate('{"version":1,}'))
      .toEqual({ ok: false, issue: { code: "json", path: "$" } });
  });

  it("does not confuse JSON punctuation in a quoted name with structural delimiters", () => {
    const name = 'Teste "[retrato]": versão {2}';
    const actual = parseCardTemplate(JSON.stringify({ ...template, name }));
    expect(actual.ok && actual.value.name).toBe(name);
  });

  it("rejects duplicate property names without applying a last-value default", () => {
    const serialized = JSON.stringify(template);
    expect(parseCardTemplate(serialized.replace('"fit":"cover"', '"fit":"cover","fit":"contain"')))
      .toEqual({ ok: false, issue: { code: "duplicate", path: "$" } });
    expect(parseCardTemplate(serialized.replace('"fit":"cover"', '"fit":"cover","f\\u0069t":"contain"')))
      .toEqual({ ok: false, issue: { code: "duplicate", path: "$" } });
  });

  it("rejects an unknown decorative option at the relevant object path", () => {
    const value = { ...template, portrait: { fit: "cover", alignment: "middle" } };
    expect(parseCardTemplate(JSON.stringify(value)))
      .toEqual({ ok: false, issue: { code: "field", path: "$.portrait" } });
  });

  it("counts Unicode code points in the name and bytes in the source", () => {
    expect(parseCardTemplate(JSON.stringify({ ...template, name: "🪐".repeat(80) })).ok).toBe(true);
    expect(parseCardTemplate(JSON.stringify({ ...template, name: "🪐".repeat(81) })))
      .toEqual({ ok: false, issue: { code: "limit", path: "$.name" } });
    expect(parseCardTemplate(JSON.stringify({ ...template, name: "🪐".repeat(4100) })))
      .toEqual({ ok: false, issue: { code: "bytes", path: "$" } });
  });

  it("rejects excessive nesting before attempting to interpret a template", () => {
    expect(parseCardTemplate(JSON.stringify({ ...template, ornaments: [[[[[[[[[]]]]]]]]] })))
      .toEqual({ ok: false, issue: { code: "depth", path: "$" } });
  });

  it("accepts geometry on the boundary but rejects a protruding or empty ornament", () => {
    const item = { ...template.ornaments[0], x: 88 };
    expect(parseCardTemplate(JSON.stringify({ ...template, ornaments: [item] })).ok).toBe(true);
    for (const ornament of [{ ...item, x: 88.01 }, { ...item, height: 0 }, { ...item, opacity: 1.01 }]) {
      expect(parseCardTemplate(JSON.stringify({ ...template, ornaments: [ornament] })).ok).toBe(false);
    }
  });

  it("enforces independent ornament and gradient limits", () => {
    const shape = { ...template.ornaments[0] };
    const gradient = { type: "gradient", direction: "bottom", x: 0, y: 0, width: 10, height: 10, opacity: 1, from: "#000000", to: "#FFFFFF" };
    expect(parseCardTemplate(JSON.stringify({ ...template, ornaments: Array(24).fill(shape) })).ok).toBe(true);
    expect(parseCardTemplate(JSON.stringify({ ...template, ornaments: Array(25).fill(shape) })).ok).toBe(false);
    expect(parseCardTemplate(JSON.stringify({ ...template, ornaments: Array(4).fill(gradient) })).ok).toBe(true);
    expect(parseCardTemplate(JSON.stringify({ ...template, ornaments: Array(5).fill(gradient) })))
      .toEqual({ ok: false, issue: { code: "limit", path: "$.ornaments" } });
  });

  it("does not infer colors or layout from unsupported values", () => {
    expect(parseCardTemplate(JSON.stringify({ ...template, accent: { mode: "custom", value: "blue" } })))
      .toEqual({ ok: false, issue: { code: "field", path: "$.accent.value" } });
    expect(parseCardTemplate(JSON.stringify({ ...template, layout: "center" })))
      .toEqual({ ok: false, issue: { code: "field", path: "$.layout" } });
  });
});

describe("JSON preflight boundaries", () => {
  it("accepts standard whitespace and escaped spelling of a single property", () => {
    const source = JSON.stringify(template).replace('"fit"', '"f\\u0069t"');
    expect(parseCardTemplate(" \r\n\t" + source).ok).toBe(true);
  });

  it.each(['{"version":1]', '{"version":1', '{"name":"\\q"}'])(
    "rejects malformed JSON without returning a partially validated value",
    (source) => expect(parseCardTemplate(source)).toEqual({ ok: false, issue: { code: "json", path: "$" } }),
  );

  it("applies the UTF-8 limit inclusively", () => {
    const source = JSON.stringify({ ...template, name: "Órbita 🪐" });
    const padded = source.padEnd(source.length + 16384 - new TextEncoder().encode(source).length);
    expect(parseCardTemplate(padded).ok).toBe(true);
    expect(parseCardTemplate(padded + " ")).toEqual({ ok: false, issue: { code: "bytes", path: "$" } });
  });

  it("leaves schema validation responsible for data within the nesting bound", () => {
    const source = (depth: number) => '{"version":1,"ornaments":' + "[".repeat(depth) + "]".repeat(depth) + "}";
    expect(parseCardTemplate(source(7))).toMatchObject({ ok: false, issue: { code: "field" } });
    expect(parseCardTemplate(source(8))).toEqual({ ok: false, issue: { code: "depth", path: "$" } });
  });

  it("scopes duplicate checking per object and normalizes signed zero", () => {
    const item = JSON.stringify({ ...template.ornaments[0], y: 0 }).replace('"y":0', '"y":-0');
    const source = JSON.stringify({ ...template, ornaments: [] }).replace("[]", "[" + item + "," + item + "]");
    const parsed = parseCardTemplate(source);
    expect(parsed.ok && parsed.value.ornaments.map((ornament) => ornament.y)).toEqual([0, 0]);
  });
});
