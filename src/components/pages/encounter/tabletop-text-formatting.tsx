"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  defaultTabletopFontSize,
  tabletopFontSizes,
  type TabletopLabelStyle,
  type TabletopTextAlignment,
} from "@/lib/tabletop-text-style";
import { TabletopColorSwatches } from "./tabletop-color-swatches";

const palette = [
  ["Padrão", "", ""],
  ["Neutro", "#f8fafc", "#172033"],
  ["Vermelho", "#fca5a5", "#7f1d1d"],
  ["Âmbar", "#fde68a", "#78350f"],
  ["Verde", "#86efac", "#14532d"],
  ["Azul", "#93c5fd", "#1e3a8a"],
  ["Violeta", "#d8b4fe", "#581c87"],
] as const;
const alignments = [
  { value: "left", label: "Alinhar à esquerda", Icon: AlignLeft },
  { value: "center", label: "Centralizar", Icon: AlignCenter },
  { value: "right", label: "Alinhar à direita", Icon: AlignRight },
] as const;

export function TabletopTextFormatting<Style extends TabletopLabelStyle>({
  style,
  change,
  busy,
  onLightBackground = false,
  extra,
}: {
  style: Style;
  change: (value: Style) => void;
  busy: boolean;
  onLightBackground?: boolean;
  extra?: React.ReactNode;
}) {
  const update = (patch: Partial<TabletopLabelStyle>) =>
    change({ ...style, ...patch });
  const selectAlignment = (align: TabletopTextAlignment) =>
    update({ align: align === "left" ? undefined : align });
  const inks = palette.map(([label, light, dark]) => {
    const value = onLightBackground ? dark : light;
    return { label, value, color: value || undefined };
  });
  return (
    <div className="flex flex-wrap items-start gap-1">
      <Button
        type="button"
        variant={style.bold ? "secondary" : "ghost"}
        size="icon"
        className="size-11"
        aria-label="Negrito"
        title="Negrito"
        aria-pressed={!!style.bold}
        disabled={busy}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => update({ bold: !style.bold || undefined })}
      >
        <Bold aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant={style.italic ? "secondary" : "ghost"}
        size="icon"
        className="size-11"
        aria-label="Itálico"
        title="Itálico"
        aria-pressed={!!style.italic}
        disabled={busy}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => update({ italic: !style.italic || undefined })}
      >
        <Italic aria-hidden="true" />
      </Button>
      <details className="min-w-0 text-xs">
        <summary
          className="grid size-11 cursor-pointer list-none place-items-center rounded hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
          aria-label="Mais opções de formatação"
          title="Mais opções de formatação"
        >
          <SlidersHorizontal aria-hidden="true" className="size-4" />
        </summary>
        <fieldset disabled={busy} className="grid min-w-0 gap-2 p-1">
          <div
            role="group"
            aria-label="Alinhamento do texto"
            className="flex flex-wrap gap-1"
          >
            {alignments.map(({ value, label, Icon }) => {
              const selected = (style.align ?? "left") === value;
              return (
                <Button
                  key={value}
                  type="button"
                  variant={selected ? "secondary" : "ghost"}
                  size="icon"
                  className="size-11"
                  aria-label={label}
                  title={label}
                  aria-pressed={selected}
                  onClick={() => selectAlignment(value)}
                >
                  <Icon aria-hidden="true" />
                </Button>
              );
            })}
          </div>
          <TabletopColorSwatches
            label="Cor do texto"
            options={inks}
            value={style.color ?? ""}
            onChange={(color) => update({ color: color || undefined })}
          />
          <label className="grid gap-1">
            Tamanho da fonte
            <select
              className="min-h-11 rounded border bg-background p-1 text-foreground"
              value={style.fontSize ?? defaultTabletopFontSize}
              onChange={(event) =>
                update({ fontSize: Number(event.currentTarget.value) })
              }
            >
              {tabletopFontSizes.map((size) => (
                <option key={size} value={size}>
                  {size} px
                </option>
              ))}
            </select>
          </label>
          {extra}
        </fieldset>
      </details>
    </div>
  );
}
