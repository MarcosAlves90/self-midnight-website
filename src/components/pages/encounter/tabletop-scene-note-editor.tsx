"use client";

import type { Ref } from "react";
import {
  maxSceneNoteTextLength, NOTE_COLORS, sceneNoteSizes, sceneNoteStyle,
  type NoteColor, type SceneMapPosition, type SceneNote, type SceneNoteStyle, type TabletopSceneAssetCommand,
} from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { parseTabletopPlainText, tabletopFontPixels, tabletopFontSizes } from "@/lib/tabletop-text-style";
import type { MapArtPoint } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { TabletopInlineTextEditor } from "./tabletop-inline-text-editor";
import { TabletopColorSwatches } from "./tabletop-color-swatches";
import { NOTE_PRESENTATION } from "./tabletop-scene-assets";

export type SceneNoteDraft = {
  tableId: string; authorId: string; expectedVersion: number; position: SceneMapPosition; color: NoteColor;
  original?: SceneNote; restoreFocus: () => void;
};
type DraftStyle = SceneNoteStyle & { color: NoteColor };
const colors = NOTE_COLORS.map((value) => ({
  value, label: NOTE_PRESENTATION[value].name, color: NOTE_PRESENTATION[value].style.backgroundColor,
}));

export function TabletopSceneNoteEditor({ draft, view, anchor, mapPlane, stale, close, commit, cancelRef }: {
  draft: SceneNoteDraft; view: MapArtView; anchor: MapArtPoint; mapPlane?: HTMLElement | null;
  stale: boolean; close: () => void; cancelRef?: Ref<() => void>;
  commit: (command: TabletopSceneAssetCommand) => Promise<void>;
}) {
  const initial = { color: draft.color, ...sceneNoteStyle(draft.original ?? {}) };
  const sizeFor = (style: DraftStyle) => Math.max(44, Math.min(style.size * view.cellSize,
    (view.viewport?.width ?? 480) - 34));
  return <TabletopInlineTextEditor<DraftStyle>
    label={draft.original ? "Editar anotação no mapa" : "Adicionar anotação ao mapa"}
    fieldLabel="Texto da anotação" saveLabel="Salvar anotação" original={draft.original?.text} initialStyle={initial}
    active stale={stale} close={(returnFocus) => { close(); if (returnFocus) draft.restoreFocus(); }} view={view} anchor={anchor} mapPlane={mapPlane} cancelRef={cancelRef}
    maxLength={maxSceneNoteTextLength}
    parseText={(text) => parseTabletopPlainText(text, maxSceneNoteTextLength, !!draft.original)}
    sameStyle={(a, b) => a.size === b.size && a.fontSize === b.fontSize && a.color === b.color}
    editorWidth={(style) => Math.max(226, sizeFor(style) + 18)}
    fieldStyle={(style) => ({
      ...NOTE_PRESENTATION[style.color].style,
      width: sizeFor(style), height: sizeFor(style), maxWidth: "100%", fontSize: Math.max(16, tabletopFontPixels(style.fontSize, view.cellSize)),
    })}
    renderStyle={(style, change, busy) => <details className="text-xs">
      <summary className="cursor-pointer rounded py-1 focus-visible:outline-2">Estilo da anotação</summary>
      <fieldset disabled={busy} className="grid gap-2 p-1">
        <TabletopColorSwatches label="Cor da anotação" options={colors} value={style.color}
          onChange={(color) => {
            const next = colors.find(({ value }) => color === value);
            if (next) change({ ...style, color: next.value });
          }} />
        <label className="grid gap-1">Tamanho da anotação
          <select className="min-h-11 rounded border bg-background p-1 text-foreground" value={style.size}
            onChange={(event) => change({ ...style, size: Number(event.currentTarget.value) })}>
            {sceneNoteSizes.map((size) => <option key={size} value={size}>{size.toLocaleString("pt-BR")} casas</option>)}
          </select>
        </label>
        <label className="grid gap-1">Tamanho da fonte
          <select className="min-h-11 rounded border bg-background p-1 text-foreground" value={style.fontSize}
            onChange={(event) => change({ ...style, fontSize: Number(event.currentTarget.value) })}>
            {tabletopFontSizes.map((size) => <option key={size} value={size}>{size} px</option>)}
          </select>
        </label>
      </fieldset>
    </details>}
    commit={(text, { color, ...style }) => commit(draft.original
      ? { type: "edit-scene-note", markerId: draft.original.id, expectedVersion: draft.expectedVersion, text, color, style }
      : { type: "place-scene-note", expectedVersion: draft.expectedVersion, position: draft.position, text, color, style })} />;
}
