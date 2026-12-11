import { describe, expect, it } from "vitest";
import {
  getTabletopLayerCommands, normalizeTabletopLayerOrder, reorderTabletopLayer,
  type TabletopLayerCommand, type TabletopLayerObject,
} from "./tabletop-layer-order";

const image = { kind: "image", id: "shared" } as const;
const stroke = { kind: "stroke", id: "shared" } as const;
const participant = { kind: "participant", id: "shared" } as const;
const marker = { kind: "marker", id: "new" } as const;
const vehicle = { kind: "remote-vehicle", id: "shared" } as const;
const deleted = { kind: "stroke", id: "removed" } as const;

describe("normalizeTabletopLayerOrder", () => {
  it("uses supplied legacy order and doesn't collide across kinds even with the same ID", () => {
    expect(normalizeTabletopLayerOrder([image, stroke, participant, vehicle, stroke, marker]))
      .toEqual([image, stroke, participant, vehicle, marker]);
  });

  it("keeps first valid stored appearances; changes, stale references and duplicates do not hide pieces", () => {
    const inventory = [image, stroke, participant, marker];
    const recorded = [deleted, participant, participant, image, deleted];
    const ordered = normalizeTabletopLayerOrder(inventory, recorded);
    expect(ordered).toEqual([participant, image, stroke, marker]);
    expect(normalizeTabletopLayerOrder(inventory, ordered)).toEqual(ordered);
    expect(normalizeTabletopLayerOrder([marker, image, vehicle], ordered)).toEqual([image, marker, vehicle]);
  });

  it("projects hidden and absent targets away completely, including menu availability", () => {
    const full = normalizeTabletopLayerOrder([image, stroke, participant]);
    const scope = normalizeTabletopLayerOrder([image, participant], full);
    expect(scope).toEqual([image, participant]);
    expect(getTabletopLayerCommands(scope, image)).toEqual(["forward"]);
    expect(getTabletopLayerCommands(scope, stroke)).toEqual([]);
    expect(reorderTabletopLayer(scope, stroke, "forward")).toEqual({ status: "unknown-target" });
    expect(reorderTabletopLayer(scope, deleted, "forward")).toEqual({ status: "unknown-target" });
    expect(reorderTabletopLayer(scope, image, "forward")).toEqual({ status: "changed", order: [participant, image] });
    expect(full).toEqual([image, stroke, participant]);
  });

  it("retains plain identity data only, never visibility metadata or unrelated state", () => {
    const withFlags = { ...image, hidden: false, x: 9, positionLocked: true };
    const withPrivateData = { ...image, privateNotes: "not an ordering field" };
    const normalized = normalizeTabletopLayerOrder([withFlags], [withPrivateData]);
    expect(normalized).toEqual([image]);
    expect(normalized[0]).not.toBe(withFlags);
    expect(normalized[0]).not.toBe(withPrivateData);
  });
});

describe("relative stack commands", () => {
  it("has no choices for an empty or single-object scene", () => {
    const empty = normalizeTabletopLayerOrder([]);
    const one = normalizeTabletopLayerOrder([image]);
    expect(getTabletopLayerCommands(empty, image)).toEqual([]);
    expect(getTabletopLayerCommands(one, image)).toEqual([]);
    expect(reorderTabletopLayer(empty, image, "to-back")).toEqual({ status: "unknown-target" });
    expect(reorderTabletopLayer(one, image, "forward")).toEqual({ status: "not-available" });
  });

  it("shows only distinct gestures in two and three-element stacks", () => {
    const two = normalizeTabletopLayerOrder([image, stroke]);
    expect(getTabletopLayerCommands(two, image)).toEqual(["forward"]);
    expect(getTabletopLayerCommands(two, stroke)).toEqual(["backward"]);
    expect(reorderTabletopLayer(two, stroke, "to-back")).toEqual({ status: "not-available" });
    const three = normalizeTabletopLayerOrder([image, stroke, participant]);
    expect(getTabletopLayerCommands(three, image)).toEqual(["forward", "to-front"]);
    expect(getTabletopLayerCommands(three, stroke)).toEqual(["forward", "backward"]);
    expect(getTabletopLayerCommands(three, participant)).toEqual(["backward", "to-back"]);
    expect(reorderTabletopLayer(three, image, "forward")).toEqual({ status: "changed", order: [stroke, image, participant] });
    expect(reorderTabletopLayer(three, image, "to-front")).toEqual({ status: "changed", order: [stroke, participant, image] });
    expect(reorderTabletopLayer(three, participant, "backward")).toEqual({ status: "changed", order: [image, participant, stroke] });
    expect(reorderTabletopLayer(three, participant, "to-back")).toEqual({ status: "changed", order: [participant, image, stroke] });
  });

  it("rejects a non-command passed by an untyped caller without producing a mutation", () => {
    const order = normalizeTabletopLayerOrder([image, stroke]);
    expect(reorderTabletopLayer(order, image, "toString" as TabletopLayerCommand))
      .toEqual({ status: "not-available" });
    expect(order).toEqual([image, stroke]);
  });

  it("offers only unique results and preserves every other neighbor across positions and scene sizes", () => {
    for (const size of [2, 3, 4, 9, 64]) {
      const order = normalizeTabletopLayerOrder(Array.from({ length: size }, (_, id) =>
        ({ kind: "marker", id: String(id) } as const)));
      for (const target of order) {
        const accepted = new Set<number>();
        for (const command of getTabletopLayerCommands(order, target)) {
          const result = reorderTabletopLayer(order, target, command);
          if (result.status !== "changed") throw new Error("Offered an unavailable command");
          const index = result.order.indexOf(target);
          expect(index).not.toEqual(order.indexOf(target));
          expect(accepted.has(index)).toBe(false);
          accepted.add(index);
          expect(result.order.filter((entry) => entry !== target)).toEqual(order.filter((entry) => entry !== target));
        }
      }
    }
  });

  it("handles a large dense stack without a fixed maximum or hidden rank gaps", () => {
    const inventory = Array.from({ length: 20_000 }, (_, id): TabletopLayerObject =>
      ({ kind: "marker", id: String(id) }));
    const ordered = normalizeTabletopLayerOrder(inventory, [inventory[30], deleted, inventory[30]]);
    expect(ordered).toHaveLength(inventory.length);
    const target = ordered[1];
    const next = reorderTabletopLayer(ordered, target, "to-front");
    if (next.status !== "changed") throw new Error("Unexpected large stack boundary");
    expect(next.order.at(-1)).toBe(target);
    expect(next.order.slice(0, -1)).toEqual(ordered.filter((entry) => entry !== target));
  });
});
