"use client";

import type { Ref } from "react";
import {
  maxSceneNoteTextLength, NOTE_COLORS, sceneNoteSizes, sceneNoteStyle,
  type NoteColor, type SceneMapPosition, type SceneNote, type SceneNoteStyle, type TabletopSceneAssetCommand,
} from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { equalTabletopLabelStyle, parseTabletopPlainText, tabletopFontPixels, tabletopTextPresentation } from "@/lib/tabletop-text-style";
import type { MapArtPoint } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { TabletopInlineTextEditor } from "./tabletop-inline-text-editor";
import { TabletopColorSwatches } from "./tabletop-color-swatches";
import { TabletopTextFormatting } from "./tabletop-text-formatting";
import { NOTE_PRESENTATION } from "./tabletop-scene-assets";

export type SceneNoteDraft = {
  tableId: string; authorId: string; expectedVersion: number; position: SceneMapPosition; color: NoteColor;
  original?: SceneNote; restoreFocus: () => void;
};
type DraftStyle = SceneNoteStyle & { background: NoteColor };
const colors = NOTE_COLORS.map((value) => ({
  value, label: NOTE_PRESENTATION[value].name, color: NOTE_PRESENTATION[value].style.backgroundColor,
}));

export function TabletopSceneNoteEditor({ draft, view, anchor, mapPlane, stale, close, commit, cancelRef }: {
  draft: SceneNoteDraft; view: MapArtView; anchor: MapArtPoint; mapPlane?: HTMLElement | null;
  stale: boolean; close: () => void; cancelRef?: Ref<() => void>;
  commit: (command: TabletopSceneAssetCommand) => Promise<void>;
}) {
  const initial = { background: draft.color, ...sceneNoteStyle(draft.original ?? {}) };
  const sizeFor = (style: DraftStyle) => style.size * view.cellSize;
  return <TabletopInlineTextEditor<DraftStyle>
    label={draft.original ? "Editar anotação no mapa" : "Adicionar anotação ao mapa"}
    contextLabel={draft.original ? "Anotação · " + draft.original.text : "Nova anotação"}
    fieldLabel="Texto da anotação" saveLabel="Salvar anotação" original={draft.original?.text} initialStyle={initial}
    active stale={stale} close={(returnFocus) => { close(); if (returnFocus) draft.restoreFocus(); }} view={view} anchor={anchor} mapPlane={mapPlane} cancelRef={cancelRef}
    maxLength={maxSceneNoteTextLength}
    parseText={(text) => parseTabletopPlainText(text, maxSceneNoteTextLength, !!draft.original)}
    sameStyle={(a, b) => a.size === b.size && a.background === b.background && equalTabletopLabelStyle(a, b)}
    fieldSize={(style) => ({ width: sizeFor(style), height: sizeFor(style) })}
    fieldClassName="rounded-sm border-border p-2 text-left font-medium shadow-md [overflow-wrap:anywhere]"
    fieldStyle={(style) => ({
      ...NOTE_PRESENTATION[style.background].style, ...tabletopTextPresentation(style),
      fontSize: tabletopFontPixels(style.fontSize, view.cellSize),
    })}
    renderStyle={(style, change, busy, formatting) => <TabletopTextFormatting style={style} change={change} busy={busy} {...formatting} onLightBackground
      paper={<TabletopColorSwatches label="Cor da anotação" options={colors} value={style.background}
          onChange={(color) => {
            const next = colors.find(({ value }) => color === value);
            if (next) change({ ...style, background: next.value });
          }} />}
      dimensions={<label className="grid gap-1">Tamanho da anotação
          <select className="min-h-11 rounded border bg-background p-1 text-foreground" value={style.size}
            onChange={(event) => change({ ...style, size: Number(event.currentTarget.value) })}>
            {sceneNoteSizes.map((size) => <option key={size} value={size}>{size.toLocaleString("pt-BR")} casas</option>)}
          </select>
        </label>} />}
    commit={(text, { background: color, ...style }) => commit(draft.original
      ? { type: "edit-scene-note", markerId: draft.original.id, expectedVersion: draft.expectedVersion, text, color, style }
      : { type: "place-scene-note", expectedVersion: draft.expectedVersion, position: draft.position, text, color, style })} />;
}
