"use client";

import { useId, useRef, type ReactNode } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Italic, Palette, Square, StickyNote, Type,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  defaultTabletopFontSize,
  tabletopFontSizes,
  type TabletopLabelStyle,
} from "@/lib/tabletop-text-style";
import { TabletopColorSwatches } from "./tabletop-color-swatches";
import type { TabletopTextProperty } from "./tabletop-inline-text-editor";
import styles from "./encounter-tabletop.module.css";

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

/** The commands affect the entire object. The editor, not this view, owns the
 * draft and the native text selection for eventual range-aware formatting. */
export function TabletopTextFormatting<Style extends TabletopLabelStyle>({
  style, change, busy, onLightBackground = false, docked, property, setProperty, refocusField, paper, dimensions,
}: {
  style: Style;
  change: (value: Style) => void;
  busy: boolean;
  onLightBackground?: boolean;
  docked: boolean;
  property: TabletopTextProperty | null;
  setProperty: (value: TabletopTextProperty | null) => void;
  refocusField: () => void;
  paper?: ReactNode;
  dimensions?: ReactNode;
}) {
  const panelId = useId();
  const panel = useRef<HTMLFieldSetElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const update = (patch: Partial<TabletopLabelStyle>) => change({ ...style, ...patch });
  const inks = palette.map(([label, light, dark]) => {
    const value = onLightBackground ? dark : light;
    return { label, value, color: value || undefined };
  });
  const properties = [
    { key: "size", name: "Tamanho da fonte", Icon: Type },
    { key: "color", name: "Cor do texto", Icon: Palette },
    { key: "align", name: "Alinhamento do texto", Icon: AlignCenter },
    ...(paper ? [{ key: "paper" as const, name: "Cor da anotação", Icon: StickyNote }] : []),
    ...(dimensions ? [{ key: "dimensions" as const, name: "Tamanho da anotação", Icon: Square }] : []),
  ] as const satisfies ReadonlyArray<{ key: TabletopTextProperty; name: string; Icon: typeof Type }>;
  const current = properties.find(({ key }) => key === property);
  return (
    <div className="min-w-0">
      <div ref={strip} role="group" aria-label="Formatação do objeto inteiro" className={docked ? styles.textFormattingStrip : "flex flex-wrap items-center"}>
        {([{ styleKey: "bold", label: "Negrito", Icon: Bold }, { styleKey: "italic", label: "Itálico", Icon: Italic }] as const)
          .map(({ styleKey, label, Icon }) => <Button key={styleKey} type="button" size="icon"
            variant={style[styleKey] ? "secondary" : "ghost"} className="size-11 shrink-0"
            aria-label={label} title={label} aria-pressed={!!style[styleKey]} disabled={busy}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => update({ [styleKey]: !style[styleKey] || undefined })}>
            <Icon aria-hidden="true" />
          </Button>)}
        {properties.map(({ key, name, Icon }) => <Button key={key} type="button" size="icon"
          variant={property === key ? "secondary" : "ghost"} className="size-11 shrink-0"
          aria-label={"Opções: " + name} title={name} aria-expanded={property === key}
          aria-controls={property === key ? panelId : undefined} disabled={busy}
          data-text-property-trigger={key}
          onPointerDown={(event) => event.preventDefault()}
          onClick={(event) => {
            const oldPanel = panel.current;
            if (event.detail > 0 && oldPanel?.contains(oldPanel.ownerDocument.activeElement)) {
              // Pointer presses deliberately do not move focus to the trigger.
              // Return to the field before this click removes the focused property.
              refocusField();
            }
            if (property === key) return setProperty(null);
            setProperty(key);
            if (event.detail === 0) {
              requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(
                "select, input:checked, input, button[aria-pressed=true], button",
              )?.focus({ preventScroll: true }));
            }
          }}>
          <Icon aria-hidden="true" />
        </Button>)}
      </div>
      {current && <fieldset key={current.key} ref={panel} id={panelId} disabled={busy}
        aria-label={current.name} data-tabletop-zone={docked ? "text-property" : undefined}
        className={docked ? styles.mobileTextProperty : "min-w-0 p-1 text-xs"}
        onPointerDown={(event) => {
          const target = event.target;
          if (target instanceof Element && target.closest("button,input[type=radio]")) event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.stopPropagation();
          event.preventDefault();
          setProperty(null);
          const previous = strip.current?.querySelector<HTMLButtonElement>('[data-text-property-trigger="' + current.key + '"]');
          if (previous && !previous.disabled) previous.focus({ preventScroll: true });
          else refocusField();
        }}>
        {property === "size" && <label className="grid gap-1">Tamanho da fonte
          <select className="min-h-11 rounded border bg-background p-1 text-foreground"
            value={style.fontSize ?? defaultTabletopFontSize}
            onChange={(event) => update({ fontSize: Number(event.currentTarget.value) })}>
            {tabletopFontSizes.map((size) => <option key={size} value={size}>{size} px</option>)}
          </select>
        </label>}
        {property === "color" && <TabletopColorSwatches label="Cor do texto"
          options={inks} value={style.color ?? ""} onChange={(color) => update({ color: color || undefined })} />}
        {property === "align" && <div className="flex flex-wrap gap-1">
          {alignments.map(({ value, label, Icon }) => {
            const selected = (style.align ?? "left") === value;
            return <Button key={value} type="button" size="icon" className="size-11"
              variant={selected ? "secondary" : "ghost"} aria-label={label} title={label}
              aria-pressed={selected} onClick={() => update({ align: value === "left" ? undefined : value })}>
              <Icon aria-hidden="true" />
            </Button>;
          })}
        </div>}
        {property === "paper" && paper}
        {property === "dimensions" && dimensions}
      </fieldset>}
    </div>
  );
}
