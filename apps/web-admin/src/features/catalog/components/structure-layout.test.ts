import { describe, expect, it } from "vitest";
import {
  ADD_HEIGHT,
  NODE_HEIGHT,
  layoutColumns,
  routeWires,
  tailId,
  type Family,
} from "./structure-layout";

const node = (id: string, depth: number, childCount = 0) => ({
  id,
  depth,
  childCount,
});
const root = node("root", 1, 3);
const a = node("a", 2, 80),
  b = node("b", 2, 60),
  c = node("c", 2, 2);
const family = (
  parent: typeof root,
  children: (typeof root)[],
  showTail = true,
): Family => ({ parent, children, showTail });
const roots = family(root, [a, b, c]);
const third = family(c, [node("c1", 3), node("c2", 3)]);
const first = family(a, [node("a1", 3)]);
const bottom = (top: number, tail = false) =>
  top + (tail ? ADD_HEIGHT : NODE_HEIGHT);

describe("catalog canvas columns", () => {
  it("opening only the third parent reserves no rows for its closed siblings and centers every visible stack", () => {
    const closed = layoutColumns(root, [roots]);
    const { slots, height } = layoutColumns(root, [roots, third]);
    for (const [id, pos] of closed.slots) expect(slots.get(id)).toEqual(pos);
    const y = (id: string) => slots.get(id)!.y;
    expect(y("root")).toBe(-NODE_HEIGHT / 2);
    expect(y("a") + bottom(y(tailId(root.id)), true)).toBe(0);
    expect(y("c1") + bottom(y(tailId(c.id)), true)).toBe(0);
    expect(slots.has(tailId("a")) || slots.has(tailId("b"))).toBe(false);
    expect(height).toBe(-2 * y("a"));
    expect(y("c1")).toBeLessThan(y("c"));
  });

  it("keeps families disjoint and ordered by parent in every expansion order, and reclaims space on collapse", () => {
    const second = family(b, []);
    const packed = layoutColumns(root, [roots, first, second, third]);
    for (const order of [
      [first, second, third],
      [first, third, second],
      [second, first, third],
      [second, third, first],
      [third, first, second],
      [third, second, first],
    ])
      expect(layoutColumns(root, [roots, ...order])).toEqual(packed);
    const y = (id: string) => packed.slots.get(id)!.y;
    expect(bottom(y("a1"))).toBeLessThan(y(tailId("a")));
    expect(bottom(y(tailId("a")), true)).toBeLessThan(y(tailId("b")));
    expect(bottom(y(tailId("b")), true)).toBeLessThan(y("c1"));
    // The cached grandchildren of a collapsed branch do not participate.
    const grand = family(node("a1", 3), [node("a11", 4)]);
    expect(layoutColumns(root, [roots, third, grand])).toEqual(
      layoutColumns(root, [roots, third]),
    );
    expect(layoutColumns(root, [roots, third]).height).toBeLessThan(
      packed.height,
    );
  });

  it("uses configured columns for nested roots and measures only rendered rows, including a loading or add slot", () => {
    const nested = node("section", 5, 1),
      leaf = node("part", 6);
    const viewOnly = layoutColumns(nested, [family(nested, [leaf], false)]);
    expect(viewOnly.slots.get(nested.id)).toEqual({
      column: 4,
      y: -NODE_HEIGHT / 2,
    });
    expect(viewOnly.slots.get(leaf.id)).toEqual({
      column: 5,
      y: -NODE_HEIGHT / 2,
    });
    expect(viewOnly.height).toBe(NODE_HEIGHT);
    expect(viewOnly.slots.has(tailId(nested.id))).toBe(false);
    const pending = layoutColumns(nested, [family(nested, [])]);
    expect(pending.slots.get(tailId(nested.id))).toEqual({
      column: 5,
      y: -ADD_HEIGHT / 2,
    });
    const added = layoutColumns(nested, [family(nested, [leaf])]);
    expect(added.slots.get(leaf.id)!.y).toBeLessThan(
      added.slots.get(tailId(nested.id))!.y,
    );
    expect(added.slots.has(tailId(leaf.id))).toBe(false);
  });

  it("routes solid children and dashed add slots to the actual position of the next column", () => {
    const edges = [false, true].map((ghost, i) => ({
      from: { x: 0, y: -40.5 },
      to: { x: 700, y: i * 100 - 60 },
      parent: "root",
      ghost,
      active: !ghost,
    }));
    const wires = routeWires(edges);
    expect(wires.filter((w) => w.d.endsWith("H700"))).toEqual([
      expect.objectContaining({ dashed: false, active: true }),
      expect.objectContaining({ dashed: true, active: false }),
    ]);
  });
});
