// Coordinates are in graph space. Changing the camera never mutates a slot.
export const NODE_WIDTH = 228;
export const NODE_HEIGHT = 81;
export const COLUMN_PITCH = 306;
export const ROW_PITCH = 98;
export const ADD_HEIGHT = 45;
export const HEADER_HEIGHT = 40;
export const tailId = (parent: string) => "tail:" + parent;

export type LayoutNode = { id: string; depth: number; childCount: number };
export type Slot = { x: number; y: number };
type Band = { first: number; size: number };
export interface LayoutMemory {
  slots: Map<string, Slot>;
  bands: Map<string, Band>;
  next: number[];
}
export const emptyLayout = (): LayoutMemory => ({
  slots: new Map(),
  bands: new Map(),
  next: [],
});
export interface Family {
  parent: LayoutNode;
  children: readonly LayoutNode[];
}

// Reserve each sibling's next column from its direct-child count, even if that
// sibling hasn't been expanded. No descendant fetch is needed for this.
export function placeFamilies(
  previous: LayoutMemory,
  root: LayoutNode,
  levels: number,
  families: Family[],
): LayoutMemory {
  const slots = new Map(previous.slots),
    bands = new Map(previous.bands),
    next = [...previous.next];
  const place = (id: string, depth: number, row: number) => {
    slots.set(id, { x: (depth - 1) * COLUMN_PITCH, y: row * ROW_PITCH });
  };
  const reserve = (n: LayoutNode) => {
    if (n.depth >= levels || bands.has(n.id)) return;
    const col = n.depth,
      row = slots.get(n.id)!.y / ROW_PITCH;
    const first = Math.max(next[col] ?? 0, row - Math.floor(n.childCount / 2));
    const size = n.childCount + 1;
    bands.set(n.id, { first, size });
    next[col] = first + size;
  };
  place(root.id, root.depth, 0);
  reserve(root);
  // Families arrive in parent-before-child order.
  for (const { parent, children } of families) {
    const band = bands.get(parent.id);
    if (!band) continue;
    const key = tailId(parent.id),
      level = parent.depth + 1;
    let row = slots.get(key)?.y;
    row = row === undefined ? band.first : row / ROW_PITCH;
    for (const child of children) {
      if (slots.has(child.id)) continue;
      place(child.id, level, row);
      row =
        row + 1 < band.first + band.size
          ? row + 1
          : (next[level - 1] ?? row + 1);
      next[level - 1] = Math.max(next[level - 1] ?? 0, row + 1);
    }
    place(key, level, row);
    for (const child of children) reserve(child);
  }
  return { slots, bands, next };
}

export type Edge = {
  from: Slot;
  to: Slot;
  parent: string;
  ghost: boolean;
  active: boolean;
  context?: boolean;
};
export type Wire = {
  d: string;
  active?: boolean;
  dashed?: boolean;
  cuts?: { x: number; y: number }[];
};
const center = (e: Edge) => e.to.y + (e.ghost ? ADD_HEIGHT : NODE_HEIGHT) / 2;
export function routeWires(edges: Edge[]): Wire[] {
  const columns = new Map<number, Map<string, Edge[]>>();
  for (const e of edges) {
    let groups = columns.get(e.from.x);
    if (!groups) columns.set(e.from.x, (groups = new Map()));
    let family = groups.get(e.parent);
    if (!family) groups.set(e.parent, (family = []));
    family.push(e);
  }
  const wires: Wire[] = [];
  for (const [col, groups] of columns) {
    const x = col + NODE_WIDTH,
      end = col + COLUMN_PITCH,
      spine = end - 18;
    const families = [...groups.values()].sort(
      (a, b) => a[0]!.from.y - b[0]!.from.y,
    );
    for (const family of families) family.sort((a, b) => center(a) - center(b));
    if (
      families.every(
        (f, i) => i === 0 || center(families[i - 1]!.at(-1)!) < center(f[0]!),
      )
    ) {
      for (const family of families) {
        const e = family[0]!,
          y = e.from.y + NODE_HEIGHT / 2,
          top = center(e),
          bottom = center(family.at(-1)!);
        const joint = Math.min(bottom, Math.max(y, top)),
          gap = (spine - x) * 0.48;
        wires.push({
          d: `M${x} ${y}C${x + gap} ${y} ${spine - gap} ${joint} ${spine} ${joint}`,
          active: family.some((c) => c.active),
          dashed: family.every((c) => c.ghost || c.context),
        });
        const solid = family.filter((c) => !c.ghost),
          split = solid.length ? Math.max(joint, center(solid.at(-1)!)) : top;
        if (split > top) wires.push({ d: `M${spine} ${top}V${split}` });
        if (bottom > split)
          wires.push({ d: `M${spine} ${split}V${bottom}`, dashed: true });
        for (const c of family)
          wires.push({
            d: `M${spine} ${center(c)}H${end}`,
            active: c.active,
            dashed: c.ghost || c.context,
          });
      }
    } else {
      // A new child can spill beyond its original band. Keep node positions:
      // interrupt the lower-priority curve at true crossings rather than reflowing.
      const curves = families
        .flat()
        .sort(
          (a, b) =>
            Number(a.active) - Number(b.active) ||
            Number(b.ghost) - Number(a.ghost),
        );
      for (let i = 0; i < curves.length; i++) {
        const e = curves[i]!,
          y = e.from.y + NODE_HEIGHT / 2,
          ey = center(e),
          dx = (end - x) / 3,
          cuts: NonNullable<Wire["cuts"]> = [];
        for (let j = i + 1; j < curves.length; j++) {
          const v = curves[j]!,
            a = e.from.y - v.from.y,
            b = ey - center(v);
          if (a * b >= 0) continue;
          const blend = a / (a - b);
          let lo = 0,
            hi = 1;
          for (let k = 0; k < 18; k++) {
            const t = (lo + hi) / 2;
            if (t * t * (3 - 2 * t) < blend) lo = t;
            else hi = t;
          }
          cuts.push({
            x: x + ((end - x) * (lo + hi)) / 2,
            y: y + (ey - y) * blend,
          });
        }
        wires.push({
          d: `M${x} ${y}C${x + dx} ${y} ${end - dx} ${ey} ${end} ${ey}`,
          active: e.active,
          dashed: e.ghost || e.context,
          cuts,
        });
      }
    }
  }
  return wires;
}
