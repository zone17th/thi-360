// Graph y = 0 is the common centerline. Column indices refer to the configured levels.
export const NODE_WIDTH = 228;
export const NODE_HEIGHT = 81;
export const COLUMN_PITCH = 306;
const ROW_GAP = 17;
export const ADD_HEIGHT = 45;
export const HEADER_HEIGHT = 40;
export const tailId = (parent: string) => "tail:" + parent;

type LayoutNode = { id: string; depth: number };
export type Slot = { x: number; y: number };
export type ColumnSlot = { column: number; y: number };
export const project = (p: ColumnSlot, pitch: number): Slot => ({
  x: p.column * pitch,
  y: p.y,
});

export interface Family {
  parent: LayoutNode;
  children: readonly LayoutNode[];
  showTail: boolean;
}

// Traverse visible families in sibling order. A closed family has no rows;
// adding rows to one level never displaces the stacks in the other levels.
export function layoutColumns(root: LayoutNode, families: Family[]) {
  const open = new Map(families.map((f) => [f.parent.id, f]));
  const slots = new Map<string, ColumnSlot>();
  let rows = [{ id: root.id, height: NODE_HEIGHT }];
  let height = NODE_HEIGHT;
  for (let column = root.depth - 1; rows.length; column++) {
    const stack = rows.reduce(
      (sum, row) => sum + row.height + ROW_GAP,
      -ROW_GAP,
    );
    height = Math.max(height, stack);
    let y = -stack / 2;
    const next: typeof rows = [];
    for (const row of rows) {
      slots.set(row.id, { column, y });
      y += row.height + ROW_GAP;
      const family = open.get(row.id);
      if (!family) continue;
      for (const child of family.children)
        next.push({ id: child.id, height: NODE_HEIGHT });
      if (family.showTail)
        next.push({ id: tailId(row.id), height: ADD_HEIGHT });
    }
    rows = next;
  }
  return { slots, height };
}

export type Edge = {
  from: Slot;
  to: Slot;
  parent: string;
  ghost: boolean;
  active: boolean;
  context?: boolean;
};
export type Wire = { d: string; active?: boolean; dashed?: boolean };
const center = (e: Edge) => e.to.y + (e.ghost ? ADD_HEIGHT : NODE_HEIGHT) / 2;

// Children are packed in parent order, so each family's trunk has its own
// disjoint vertical interval; no crossing detection or masks are needed.
export function routeWires(edges: Edge[]): Wire[] {
  const families = new Map<string, Edge[]>();
  for (const e of edges) {
    let family = families.get(e.parent);
    if (!family) families.set(e.parent, (family = []));
    family.push(e);
  }
  const wires: Wire[] = [];
  for (const family of families.values()) {
    const first = family[0]!,
      last = family.at(-1)!;
    const x = first.from.x + NODE_WIDTH,
      end = first.to.x,
      spine = end - 18;
    const y = first.from.y + NODE_HEIGHT / 2,
      top = center(first),
      bottom = center(last);
    const joint = Math.min(bottom, Math.max(y, top)),
      gap = (spine - x) * 0.48;
    wires.push({
      d: `M${x} ${y}C${x + gap} ${y} ${spine - gap} ${joint} ${spine} ${joint}`,
      active: family.some((e) => e.active),
      dashed: family.every((e) => e.ghost || e.context),
    });
    const lastSolid = last.ghost ? family.at(-2) : last;
    const split = lastSolid ? Math.max(joint, center(lastSolid)) : top;
    if (split > top) wires.push({ d: `M${spine} ${top}V${split}` });
    if (bottom > split)
      wires.push({ d: `M${spine} ${split}V${bottom}`, dashed: true });
    for (const e of family)
      wires.push({
        d: `M${spine} ${center(e)}H${end}`,
        active: e.active,
        dashed: e.ghost || e.context === true,
      });
  }
  return wires;
}
