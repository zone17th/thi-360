import { describe, expect, it } from "vitest";
import {
  emptyLayout,
  placeFamilies,
  routeWires,
  tailId,
  type Family,
  type LayoutNode,
} from "./structure-layout";

const node = (id: string, depth: number, childCount: number): LayoutNode => ({
  id,
  depth,
  childCount,
});
const root = node("root", 1, 3);
const a = node("a", 2, 1),
  b = node("b", 2, 3),
  c = node("c", 2, 0);
const parent: Family = { parent: root, children: [a, b, c] };
const children: Family[] = [
  { parent: a, children: [node("a1", 3, 0)] },
  {
    parent: b,
    children: [node("b1", 3, 0), node("b2", 3, 0), node("b3", 3, 0)],
  },
  { parent: c, children: [] },
];

describe("catalog canvas", () => {
  it("allocates sibling families in parent order for all six expansion orders, without moving visible nodes", () => {
    let expected;
    for (const order of [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 1, 0],
      [2, 0, 1],
    ]) {
      let memory = placeFamilies(emptyLayout(), root, 5, [parent]);
      const open = [parent];
      for (const index of order) {
        const before = memory.slots;
        open.push(children[index]!);
        memory = placeFamilies(memory, root, 5, open);
        for (const [id, slot] of before)
          expect(memory.slots.get(id)).toEqual(slot);
      }
      const slots = Object.fromEntries(memory.slots);
      if (expected) expect(slots).toEqual(expected);
      else expected = slots;
      expect(slots[tailId("a")]!.y).toBeLessThan(slots.b1!.y);
      expect(slots[tailId("b")]!.y).toBeLessThan(slots[tailId("c")]!.y);
    }
  });
  it("replaces the add slot with the new child and separates crossing wires when a band grows", () => {
    const family = children[0]!,
      others = children.slice(1);
    const before = placeFamilies(emptyLayout(), root, 5, [
      parent,
      family,
      ...others,
    ]);
    const insert = node("new", 3, 0);
    const after = placeFamilies(before, root, 5, [
      parent,
      { ...family, children: [...family.children, insert] },
      ...others,
    ]);
    expect(after.slots.get("new")).toEqual(before.slots.get(tailId("a")));
    for (const [id, slot] of before.slots)
      if (!id.startsWith("tail:")) expect(after.slots.get(id)).toEqual(slot);
    const wires = routeWires(
      ["a", "b", "c"].map((id) => ({
        parent: id,
        from: after.slots.get(id)!,
        to: after.slots.get(tailId(id))!,
        ghost: true,
        active: false,
      })),
    );
    expect(wires.some((w) => w.cuts?.length)).toBe(true);
  });
  it("uses absolute configured columns for nested roots and never reserves a level beyond the last", () => {
    const scoped = node("section", 5, 1),
      leaf = node("part", 6, 0);
    const layout = placeFamilies(emptyLayout(), scoped, 6, [
      { parent: scoped, children: [leaf] },
    ]);
    expect(layout.slots.get(scoped.id)!.x).toBeGreaterThan(0);
    expect(layout.slots.get(leaf.id)!.x).toBeGreaterThan(
      layout.slots.get(scoped.id)!.x,
    );
    expect(layout.bands.has(leaf.id)).toBe(false);
  });
});
