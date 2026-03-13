import { ImageResponse } from "next/og";

export const IMAGE_SIZE = { width: 1200, height: 630 } as const;
export const CONTENT_TYPE = "image/png" as const;

const DEFAULT_TITLE = "MidNight";
const DEFAULT_SUBTITLE =
  "Plataforma de fichas de RPG para o sistema The Mental World.";
const DEFAULT_BADGE = "CLEARANCE Ω";

const TAGS = ["Controle", "Equilíbrio", "Liberdade"];

const TITLE_MAX = 70;
const SUBTITLE_MAX = 120;
const BADGE_MAX = 30;

type OgText = {
  title: string;
  subtitle: string;
  badge: string;
};

function clampText(value: string, maxLength: number) {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength - 1)}…`;
}

function resolveText(
  value: string | undefined,
  fallback: string,
  maxLength: number,
) {
  if (!value) return fallback;
  return clampText(value, maxLength);
}

function readRecordValue(
  params: Record<string, string | string[] | undefined> | undefined,
  key: string,
) {
  if (!params) return undefined;
  const raw = params[key];
  return Array.isArray(raw) ? raw[0] : raw;
}

export function getOgTextFromRecord(
  params?: Record<string, string | string[] | undefined>,
): OgText {
  return {
    title: resolveText(
      readRecordValue(params, "title"),
      DEFAULT_TITLE,
      TITLE_MAX,
    ),
    subtitle: resolveText(
      readRecordValue(params, "subtitle"),
      DEFAULT_SUBTITLE,
      SUBTITLE_MAX,
    ),
    badge: resolveText(
      readRecordValue(params, "badge"),
      DEFAULT_BADGE,
      BADGE_MAX,
    ),
  };
}

export function getOgTextFromSearchParams(
  searchParams: URLSearchParams,
): OgText {
  return {
    title: resolveText(
      searchParams.get("title") ?? undefined,
      DEFAULT_TITLE,
      TITLE_MAX,
    ),
    subtitle: resolveText(
      searchParams.get("subtitle") ?? undefined,
      DEFAULT_SUBTITLE,
      SUBTITLE_MAX,
    ),
    badge: resolveText(
      searchParams.get("badge") ?? undefined,
      DEFAULT_BADGE,
      BADGE_MAX,
    ),
  };
}

export async function buildOgImage(text: OgText) {
  const [brevis, futura] = await Promise.all([
    fetch(new URL("../fonts/brevis.otf", import.meta.url)).then((res) =>
      res.arrayBuffer(),
    ),
    fetch(new URL("../fonts/futura-pro-book.ttf", import.meta.url)).then(
      (res) => res.arrayBuffer(),
    ),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          padding: "64px",
          flexDirection: "column",
          justifyContent: "space-between",
          background:
            "radial-gradient(circle at 20% 10%, rgba(70,140,255,0.35), transparent 50%), linear-gradient(140deg,#020617,#0b1120)",
          color: "#EAF2FF",
          fontFamily: "FuturaProBook",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* subtle grid */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(120,170,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(120,170,255,0.06) 1px, transparent 1px)",
            backgroundSize: "80px 80px",
          }}
        />

        {/* BRAND */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            fontSize: 18,
            letterSpacing: "0.25em",
            textTransform: "uppercase",
            color: "rgba(200,220,255,0.75)",
          }}
        >
          The Mental World: Ano 1
        </div>

        {/* TITLE BLOCK */}
        <div
          style={{
            maxWidth: 900,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              fontSize: 110,
              lineHeight: 0.9,
              fontFamily: "Brevis",
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              textShadow: "0 0 40px rgba(100,170,255,0.35)",
            }}
          >
            {text.title}
          </div>

          <div
            style={{
              marginTop: 20,
              fontSize: 30,
              lineHeight: 1.4,
              color: "rgba(210,225,255,0.85)",
            }}
          >
            {text.subtitle}
          </div>
        </div>

        {/* FOOTER */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          {/* TAGS */}
          <div style={{ display: "flex", gap: 12 }}>
            {TAGS.map((tag) => (
              <div
                key={tag}
                style={{
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: "1px solid rgba(140,190,255,0.25)",
                  background: "rgba(10,20,45,0.6)",
                  fontSize: 13,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: "rgba(200,220,255,0.85)",
                }}
              >
                {tag}
              </div>
            ))}
          </div>

          {/* BADGE */}
          <div
            style={{
              padding: "10px 18px",
              borderRadius: 999,
              border: "1px solid rgba(160,210,255,0.6)",
              background: "rgba(10,20,45,0.75)",
              fontSize: 13,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
            }}
          >
            {text.badge}
          </div>
        </div>
      </div>
    ),
    {
      width: IMAGE_SIZE.width,
      height: IMAGE_SIZE.height,
      fonts: [
        { name: "Brevis", data: brevis },
        { name: "FuturaProBook", data: futura },
      ],
    },
  );
}
