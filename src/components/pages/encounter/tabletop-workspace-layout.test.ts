// @vitest-environment jsdom
import { assert, describe, expect, it } from "vitest";
import { focusTabletopControl, placeWorkspaceDice, placeWorkspaceRect, type WorkspaceBox } from "./tabletop-workspace-layout";

function clear(rect: WorkspaceBox, other: WorkspaceBox) {
  return rect.right <= other.left || other.right <= rect.left ||
    rect.bottom <= other.top || other.bottom <= rect.top;
}

const box = (left: number, top: number, right: number, bottom: number): WorkspaceBox => ({ left, top, right, bottom });

describe("shared tabletop dock clearance", () => {
  it("keeps an available preferred handle position and clamps an out-of-view position", () => {
    const viewport = { width: 320, height: 568 }, handle = { width: 44, height: 44 };
    expect(placeWorkspaceRect(handle, viewport, [], { x: 130, y: 160 })).toEqual({ x: 130, y: 160 });
    expect(placeWorkspaceRect(handle, viewport, [], { x: 900, y: -30 })).toEqual({ x: 270, y: 6 });
  });

  it("keeps a lower-left dice overlay above the closest useful room without covering docks", () => {
    const occupied = [box(12, 12, 70, 267), box(78, 342, 252, 490), box(106, 498, 308, 556),
      box(260, 108, 320, 491), box(161, 68, 252, 158)];
    const result = placeWorkspaceDice({ width: 122, height: 66 }, { width: 320, height: 568 }, occupied);
    assert(result);
    expect(result.scale).toBe(1);
    const dice = box(result.x, result.y, result.x + 122, result.y + 66);
    expect(dice.top).toBeGreaterThan(150);
    expect(dice.left).toBeLessThan(140);
    expect(dice.right).toBeLessThanOrEqual(314);
    expect(dice.bottom).toBeLessThanOrEqual(562);
    expect(occupied.every((dock) => clear(dice, dock))).toBe(true);
  });

  it("avoids the previously placed handle and the upper rail on a narrow viewport", () => {
    const viewport = { width: 320, height: 568 }, size = { width: 44, height: 44 };
    const rail = box(260, 108, 320, 491);
    const first = placeWorkspaceRect(size, viewport, [rail], { x: 310, y: 180 });
    const firstBox = box(first.x, first.y, first.x + 44, first.y + 44);
    const next = placeWorkspaceRect(size, viewport, [firstBox, rail], { x: 310, y: 180 });
    expect(clear(box(next.x, next.y, next.x + 44, next.y + 44), firstBox)).toBe(true);
    expect(clear(box(next.x, next.y, next.x + 44, next.y + 44), rail)).toBe(true);
  });

  it("relaxes ink avoidance before letting a grip cross any dock or earlier grip", () => {
    const view = { width: 320, height: 568 }, handle = { width: 44, height: 44 };
    const ink = box(-100, -100, 400, 650);
    const dock = box(100, 485, 308, 556);
    const preferred = { x: -100, y: 650 };
    const first = placeWorkspaceRect(handle, view, [dock], preferred, [ink]);
    const previous = box(first.x, first.y, first.x + 44, first.y + 44);
    const second = placeWorkspaceRect(handle, view, [dock, previous], preferred, [ink]);
    const secondBox = box(second.x, second.y, second.x + 44, second.y + 44);
    expect(clear(secondBox, previous)).toBe(true);
    expect(clear(secondBox, dock)).toBe(true);
  });

  it("uses a bounded fallback when every candidate is obscured", () => {
    expect(placeWorkspaceRect({ width: 44, height: 44 }, { width: 100, height: 100 },
      [box(0, 0, 100, 100)], { x: 120, y: 103 })).toEqual({ x: 50, y: 50 });
  });
  it("only scales the dice presentation when a normal-size overlay cannot fit", () => {
    const occupied = [box(0, 0, 116, 264), box(124, 324, 240, 478), box(94, 486, 296, 544),
      box(248, 96, 308, 479), box(149, 56, 240, 146)];
    const result = placeWorkspaceDice({ width: 122, height: 66 }, { width: 296, height: 544 }, occupied);
    assert(result);
    expect(result.scale).toBeLessThan(1);
    const dice = box(result.x, result.y, result.x + 122 * result.scale, result.y + 66 * result.scale);
    expect(occupied.every((dock) => clear(dice, dock))).toBe(true);
  });

  it("omits the optional dice stage rather than covering the only control area", () => {
    const viewport = { width: 320, height: 568 };
    const busy = [box(0, 0, 320, 560)];
    expect(placeWorkspaceDice({ width: 112, height: 66 }, viewport, busy)).toBeUndefined();
  });

  it("restores focus to the tray instead of an inert rail and to the map if no tray remains", () => {
    const root = document.createElement("section");
    root.innerHTML = `<aside inert><button>Tools</button></aside>
      <section data-tabletop-zone="pieces"><button aria-controls="table-pieces-body">Tray</button></section>
      <div data-map-viewport tabindex="0">Board</div>`;
    document.body.append(root);
    const tool = root.querySelector<HTMLElement>("aside button");
    const tray = root.querySelector<HTMLElement>('[aria-controls="table-pieces-body"]');
    const board = root.querySelector<HTMLElement>("[data-map-viewport]");
    try {
      focusTabletopControl(root, tool);
      expect(document.activeElement).toBe(tray);
      tray?.remove();
      focusTabletopControl(root, tool);
      expect(document.activeElement).toBe(board);
      tool?.parentElement?.removeAttribute("inert");
      focusTabletopControl(root, tool);
      expect(document.activeElement).toBe(tool);
    } finally {
      root.remove();
    }
  });

});
