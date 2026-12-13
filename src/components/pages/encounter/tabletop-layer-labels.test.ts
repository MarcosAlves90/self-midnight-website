import { describe, expect, it } from "vitest";
import { describeLayerRows, layerRowKey, orderLayerRows, type LayerDescription } from "./tabletop-layer-labels";

const row = (kind: LayerDescription["kind"], id: string, label?: string, typeLabel?: string): LayerDescription =>
  ({ kind, id, label, typeLabel, location: { column: 2, row: 3 } });

describe("tabletop layer labels", () => {
  it("names drawings by inventory order and keeps the names when the displayed stack changes", () => {
    const a = row("stroke", "private-drawing-a");
    const b = row("stroke", "private-drawing-b");
    const image = row("image", "private-image");
    const rows = describeLayerRows([a, b, image]);
    expect(orderLayerRows([a, b, image], rows).map(({ label }) => label)).toEqual(["Imagem 1", "Desenho 2", "Desenho 1"]);
    expect(orderLayerRows([image, b, a], rows).map(({ label }) => label)).toEqual(["Desenho 1", "Desenho 2", "Imagem 1"]);
    expect(describeLayerRows([a, b, image])).toEqual(rows); // fresh projection has the same labels
  });

  it("drops unavailable and duplicate entries and distinguishes display names without ids", () => {
    const a = row("participant", "internal-a", "Fantasma");
    const b = row("participant", "internal-b", "Fantasma");
    const otherKind = row("remote-vehicle", "internal-a", "Fantasma");
    const unavailable = row("participant", "unplaced-sheet", "Não colocar na lista");
    const rows = describeLayerRows([a, b, b, otherKind]);
    const ordered = orderLayerRows([a, unavailable, b, b, otherKind], rows);
    expect(ordered.map(item => [item.typeLabel, item.label])).toEqual([
      ["Veículo remoto", "Fantasma"], ["Token", "Fantasma (2)"], ["Token", "Fantasma (1)"],
    ]);
    expect(ordered.map(layerRowKey)).toEqual(["remote-vehicle:internal-a", "participant:internal-b", "participant:internal-a"]);
  });

  it("normalizes and clips text without leaking hidden fallback ids", () => {
    const text = row("text", "secret-source-identifier", "  Olá\n   " + "😀".repeat(90));
    const blank = row("text", "secret-blank-id", " \n ");
    const rows = describeLayerRows([text, blank]);
    expect(rows[0].label).toMatch(/^Olá 😀+…$/u);
    expect(Array.from(rows[0].label)).toHaveLength(48);
    expect(rows[1].label).toBe("Texto 1");
  });
});
