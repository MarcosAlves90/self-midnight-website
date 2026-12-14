/**
 * Standalone MidNight Card Format v1. The format carries decoration only;
 * no identity, permissions, network locations or renderer props.
 */
export const CARD_FRAME_IDS = [
  "egypt", "victorian", "corsair", "norse", "mesozoic", "medieval", "mafia",
  "western", "cyberpunk", "modern", "samurai", "primitive", "glacial",
] as const;
const LAYOUTS = ["classic", "title-top", "title-bottom"] as const;
const FITS = ["cover", "contain"] as const;
const SHAPES = ["line", "rect", "circle", "diamond"] as const;
const MOTIFS = ["rosette", "compass", "knot", "circuit"] as const;
const DIRECTIONS = ["top", "bottom", "left", "right"] as const;

export type CardFrameId = (typeof CARD_FRAME_IDS)[number];
type Accent = { mode: "favorite" } | { mode: "preset" } | { mode: "custom"; value: string };
type Geometry = { x: number; y: number; width: number; height: number; opacity: number };
type Ornament = Geometry & (
  | { type: "shape"; shape: (typeof SHAPES)[number]; color: string }
  | { type: "motif"; motif: (typeof MOTIFS)[number]; color: string }
  | { type: "gradient"; direction: (typeof DIRECTIONS)[number]; from: string; to: string }
);

export type CardTemplateV1 = {
  version: 1;
  name: string;
  frame: CardFrameId;
  accent: Accent;
  layout: (typeof LAYOUTS)[number];
  portrait: { fit: (typeof FITS)[number] };
  ornaments: Ornament[];
};

export const CARD_TEMPLATE_LIMITS = Object.freeze({
  bytes: 16 * 1024,
  depth: 8,
  name: 80,
  ornaments: 24,
  gradients: 4,
});

type IssueCode = "bytes" | "depth" | "json" | "duplicate" | "version" | "field" | "limit";
type Issue = { code: IssueCode; path: string };
type Result = { ok: true; value: CardTemplateV1 } | { ok: false; issue: Issue };

class InvalidCardTemplate extends Error {
  constructor(readonly issue: Issue) {
    super(issue.code);
  }
}

function reject(code: IssueCode, path: string): never {
  throw new InvalidCardTemplate({ code, path });
}

/**
 * Check nesting and duplicated decoded property names before JSON.parse.
 * Its strict grammar is still authoritative; this pass only walks strings
 * and structural delimiters. Seeing a following colon identifies key
 * strings. String parsing handles escaped quotes and equivalent key spelling.
 */
function checkJsonStructure(source: string) {
  const frames: Array<Set<string> | null> = [];
  const stringToken = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const whitespace = /[\u0009\u000a\u000d\u0020]*/y;
  for (let i = 0; i < source.length;) {
    const token = source[i];
    if (token === '"') {
      stringToken.lastIndex = i;
      const match = stringToken.exec(source);
      if (!match) reject("json", "$");
      i = stringToken.lastIndex;
      const frame = frames.at(-1);
      if (frame) {
        whitespace.lastIndex = i;
        whitespace.exec(source);
        if (source[whitespace.lastIndex] === ":") {
          const key = JSON.parse(match[0]) as string;
          // Never echo unknown property names back into a diagnostic.
          if (frame.has(key)) reject("duplicate", "$");
          frame.add(key);
        }
      }
      continue;
    }
    if (token === "{" || token === "[") {
      if (frames.length >= CARD_TEMPLATE_LIMITS.depth) reject("depth", "$");
      frames.push(token === "{" ? new Set<string>() : null);
    } else if (token === "}" || token === "]") {
      const frame = frames.pop();
      if (frame === undefined || (token === "]") !== (frame === null)) reject("json", "$");
    }
    i += 1;
  }
  if (frames.length) reject("json", "$");
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) reject("field", path);
  return value as Record<string, unknown>;
}

function fields(value: Record<string, unknown>, allowed: readonly string[], path: string) {
  if (Object.keys(value).some((key) => !allowed.includes(key))) reject("field", path);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  if (typeof value !== "string" || !allowed.some((entry) => entry === value)) reject("field", path);
  return value as T;
}

function hex(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) reject("field", path);
  return value.toUpperCase();
}

function number(value: unknown, max: number, path: string, positive = false): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max || (positive && value === 0)) reject("field", path);
  return value === 0 ? 0 : value;
}

function accent(raw: unknown): Accent {
  const path = "$.accent";
  const value = record(raw, path);
  const mode = oneOf(value.mode, ["favorite", "preset", "custom"], path + ".mode");
  if (mode === "custom") {
    fields(value, ["mode", "value"], path);
    return { mode, value: hex(value.value, path + ".value") };
  }
  fields(value, ["mode"], path);
  return { mode };
}

function ornament(raw: unknown, index: number): Ornament {
  const path = `$.ornaments[${index}]`;
  const value = record(raw, path);
  const type = oneOf(value.type, ["shape", "motif", "gradient"], path + ".type");
  const x = number(value.x, 100, path + ".x");
  const y = number(value.y, 100, path + ".y");
  const width = number(value.width, 100, path + ".width", true);
  const height = number(value.height, 100, path + ".height", true);
  const opacity = number(value.opacity, 1, path + ".opacity");
  if (x + width > 100 || y + height > 100) reject("field", path);
  const geometry = { x, y, width, height, opacity };
  const allowed = ["type", "x", "y", "width", "height", "opacity"];
  if (type === "shape") {
    fields(value, [...allowed, "shape", "color"], path);
    return { ...geometry, type, shape: oneOf(value.shape, SHAPES, path + ".shape"), color: hex(value.color, path + ".color") };
  }
  if (type === "motif") {
    fields(value, [...allowed, "motif", "color"], path);
    return { ...geometry, type, motif: oneOf(value.motif, MOTIFS, path + ".motif"), color: hex(value.color, path + ".color") };
  }
  fields(value, [...allowed, "direction", "from", "to"], path);
  return {
    ...geometry, type, direction: oneOf(value.direction, DIRECTIONS, path + ".direction"),
    from: hex(value.from, path + ".from"), to: hex(value.to, path + ".to"),
  };
}

function validate(raw: unknown): CardTemplateV1 {
  const value = record(raw, "$");
  if (value.version !== 1) reject("version", "$.version");
  fields(value, ["version", "name", "frame", "accent", "layout", "portrait", "ornaments"], "$");
  if (typeof value.name !== "string") reject("field", "$.name");
  const name = value.name.trim();
  if (!name || /[\u0000-\u001f\u007f]/u.test(name)) reject("field", "$.name");
  if (Array.from(name).length > CARD_TEMPLATE_LIMITS.name) reject("limit", "$.name");
  const portrait = record(value.portrait, "$.portrait");
  fields(portrait, ["fit"], "$.portrait");
  if (!Array.isArray(value.ornaments)) reject("field", "$.ornaments");
  if (value.ornaments.length > CARD_TEMPLATE_LIMITS.ornaments) reject("limit", "$.ornaments");
  const ornaments = value.ornaments.map(ornament);
  if (ornaments.filter((item) => item.type === "gradient").length > CARD_TEMPLATE_LIMITS.gradients) reject("limit", "$.ornaments");
  return {
    version: 1, name,
    frame: oneOf(value.frame, CARD_FRAME_IDS, "$.frame"),
    accent: accent(value.accent),
    layout: oneOf(value.layout, LAYOUTS, "$.layout"),
    portrait: { fit: oneOf(portrait.fit, FITS, "$.portrait.fit") },
    ornaments,
  };
}

export function parseCardTemplate(source: string): Result {
  try {
    if (source.length > CARD_TEMPLATE_LIMITS.bytes || new TextEncoder().encode(source).length > CARD_TEMPLATE_LIMITS.bytes) reject("bytes", "$");
    checkJsonStructure(source);
    const raw: unknown = JSON.parse(source);
    return { ok: true, value: validate(raw) };
  } catch (error) {
    if (error instanceof InvalidCardTemplate) return { ok: false, issue: error.issue };
    if (error instanceof SyntaxError) return { ok: false, issue: { code: "json", path: "$" } };
    throw error;
  }
}
