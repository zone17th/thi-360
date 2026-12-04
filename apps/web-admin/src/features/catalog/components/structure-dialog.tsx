"use client";

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@thi360/ui";
import {
  ChevronRight,
  Eye,
  FolderTree,
  Maximize,
  Minus,
  Move,
  Plus,
  Trash2,
} from "lucide-react";
import {
  catalogQueryKeys,
  type CatalogApi,
  type CatalogGroupResponse,
  type CatalogItemResponse,
  type CatalogTreeNodeResponse,
} from "../api";
import { pickName, resolveTreeLevelLabel } from "../utils";
import {
  ADD_HEIGHT,
  COLUMN_PITCH,
  NODE_HEIGHT,
  NODE_WIDTH,
  emptyLayout,
  placeFamilies,
  routeWires,
  tailId,
  type Edge,
  type Slot,
} from "./structure-layout";
import { useStructureCamera } from "./use-structure-camera";
import { StructureNodeDetails } from "./structure-node-details";
import styles from "./structure-canvas.module.css";

type Node = CatalogTreeNodeResponse;
type Branch = {
  parent: Node;
  children: Node[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
};
type Props = {
  root: Node | CatalogItemResponse;
  group: CatalogGroupResponse;
  api: CatalogApi;
  canModify: boolean;
  onClose: () => void;
  onAdd: (
    parent: Node,
    onCreated: (created: CatalogItemResponse) => void,
  ) => void;
  onEdit: (node: Node) => void;
  onDelete: (node: Node) => void;
};
const at = (p: Slot) => ({ left: p.x, top: p.y });
const colStyle = (x: number) => ({ "--col-x": x + "px" }) as CSSProperties;
const idsInPath = (path: string) => path.split("/").filter(Boolean);

export function StructureDialog({
  root,
  group,
  api,
  canModify,
  onClose,
  onAdd,
  onEdit,
  onDelete,
}: Props) {
  const t = useTranslations("catalog"),
    common = useTranslations("common"),
    locale = useLocale();
  const name = (v: Node | CatalogItemResponse) => pickName(v, locale);
  const levels = (group.levels ?? []).map((level, index) =>
    resolveTreeLevelLabel(level, {
      isSystemGroup: group.system || group.type === "SYSTEM",
      groupCode: group.code,
      levelIndex: index,
      translateLevel: (k) => t(`tree.systemLevels.${k}`),
    }),
  );
  const [expanded, setExpanded] = useState(
    () => new Set<string>(root.depth < levels.length ? [root.id] : []),
  );
  const [selected, setSelected] = useState(root.id),
    [info, setInfo] = useState<string | null>(null),
    [created, setCreated] = useState<string | null>(null);
  const visibleButtons = useRef(new Map<string, HTMLButtonElement>());
  const rootQuery = useQuery({
    queryKey: catalogQueryKeys.item(root.id),
    queryFn: () => api.getItem(root.id),
  });
  const current = rootQuery.data ?? root;
  const rootNode: Node = {
    ...current,
    hasChildren: current.childCount > 0,
    matched: false,
  };
  const ancestorIds = idsInPath(current.path).slice(0, -1);
  const ancestorQueries = useQueries({
    queries: ancestorIds.map((id) => ({
      queryKey: catalogQueryKeys.item(id),
      queryFn: () => api.getItem(id),
      staleTime: 30_000,
    })),
  });
  const ancestors = ancestorIds.map((id, i) => ({
    id,
    x: i * COLUMN_PITCH,
    y: 0,
    name: ancestorQueries[i]?.data
      ? name(ancestorQueries[i].data!)
      : (levels[i] ?? "—"),
    code: ancestorQueries[i]?.data?.code,
  }));
  const openIds = [...expanded];
  const queries = useQueries({
    queries: openIds.map((parentId) => ({
      queryKey: catalogQueryKeys.tree(group.id, { parentId }),
      queryFn: () => api.listTree(group.id, { parentId }),
      staleTime: 30_000,
    })),
  });
  const byParent = new Map(openIds.map((id, i) => [id, queries[i]!]));
  const nodes = new Map<string, Node>(),
    families: Branch[] = [];
  function visit(n: Node) {
    if (nodes.has(n.id)) return;
    nodes.set(n.id, n);
    const result = byParent.get(n.id);
    if (!result || n.depth >= levels.length) return;
    const children = (result.data ?? []).filter(
      (c) => c.parentId === n.id && c.depth === n.depth + 1,
    );
    families.push({
      parent: n,
      children,
      loading: result.isPending,
      failed: result.isError,
      retry: () => void result.refetch(),
    });
    children.forEach(visit);
  }
  visit(rootNode);
  const signature = JSON.stringify([
    rootNode.id,
    rootNode.childCount,
    levels.length,
    ...families.map((f) => [
      f.parent.id,
      ...f.children.map((n) => [n.id, n.childCount]),
    ]),
  ]);
  const [layout, setLayout] = useState(() => ({
    signature,
    memory: placeFamilies(emptyLayout(), rootNode, levels.length, families),
  }));
  let memory = layout.memory;
  if (signature !== layout.signature) {
    memory = placeFamilies(memory, rootNode, levels.length, families);
    setLayout({ signature, memory });
  }
  const slot = (id: string) => memory.slots.get(id)!;
  const active = nodes.get(selected) ?? rootNode,
    path = idsInPath(active.path),
    route = new Set(path);
  const names = new Map([
    ...ancestors.map((a) => [a.id, a.name] as const),
    ...[...nodes.values()].map((n) => [n.id, name(n)] as const),
  ]);
  const canExtend = (n: Node) =>
    n.depth < levels.length && (n.hasChildren || canModify);
  const showTail = (f: Branch) => canModify || f.loading || f.failed;
  const edges: Edge[] = [];
  let height = NODE_HEIGHT;
  for (let i = 0; i < ancestors.length; i++) {
    const p = ancestors[i]!;
    edges.push({
      from: p,
      to: ancestors[i + 1] ?? slot(root.id),
      parent: p.id,
      context: true,
      active: false,
      ghost: false,
    });
  }
  const tailCounts = new Map<number, number>();
  for (const f of families) {
    const from = slot(f.parent.id);
    for (const n of f.children) {
      const to = slot(n.id);
      height = Math.max(height, to.y + NODE_HEIGHT);
      edges.push({
        from,
        to,
        parent: f.parent.id,
        active: route.has(n.id),
        ghost: false,
      });
    }
    if (showTail(f)) {
      const to = slot(tailId(f.parent.id));
      height = Math.max(height, to.y + ADD_HEIGHT);
      edges.push({ from, to, parent: f.parent.id, active: false, ghost: true });
      tailCounts.set(f.parent.depth, (tailCounts.get(f.parent.depth) ?? 0) + 1);
    }
  }
  const width = (levels.length - 1) * COLUMN_PITCH + NODE_WIDTH,
    { viewport, percent, auto, zoom, fit, stop, reveal } = useStructureCamera(
      width,
      height,
    ),
    wires = routeWires(edges),
    maskPrefix = useId().replace(/:/g, "");
  function toggle(n: Node) {
    setSelected(n.id);
    if (canExtend(n))
      setExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(n.id)) next.delete(n.id);
        else next.add(n.id);
        return next;
      });
  }
  useEffect(() => {
    if (!created) return;
    const button = visibleButtons.current.get(created),
      p = memory.slots.get(created);
    if (!button || !p) return;
    // Dialog close restores focus asynchronously; reveal the new node afterwards.
    const frame = requestAnimationFrame(() => {
      reveal(p);
      button.focus({ preventScroll: true });
      setCreated(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [created, memory, reveal]);
  const details = info ? nodes.get(info) : undefined;
  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <DialogContent
          size="xl"
          closeLabel={t("close")}
          className={styles.dialog}
        >
          <DialogTitle className="sr-only">
            {t("tree.structureTitle", { name: name(rootNode) })}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("canvas.instructions")}
          </DialogDescription>
          <header className={styles.head}>
            <FolderTree aria-hidden />
            <span>{t("groupsTitle")}</span>
            <ChevronRight aria-hidden />
            <strong>{pickName(group, locale)}</strong>
            <ChevronRight aria-hidden />
            <span>{t("tree.viewStructure")}</span>
            <span className={styles.badge}>
              {t("canvas.levels", { count: levels.length })}
            </span>
          </header>
          <div className={styles.bar}>
            <span className={styles.hint}>
              <Move aria-hidden />
              {t("canvas.drag")}
            </span>
            <label className={styles.auto}>
              <input
                type="checkbox"
                ref={auto}
                defaultChecked
                onChange={(e) => {
                  if (e.target.checked) fit(true);
                  else stop();
                }}
              />
              {t("canvas.autoFit")}
            </label>
            <div
              className={styles.zoomGroup}
              role="group"
              aria-label={t("canvas.zoom")}
            >
              <button
                type="button"
                className={styles.icon}
                aria-label={t("canvas.zoomOut")}
                onClick={() => zoom(0.8)}
              >
                <Minus aria-hidden />
              </button>
              <output ref={percent}>100%</output>
              <button
                type="button"
                className={styles.icon}
                aria-label={t("canvas.zoomIn")}
                onClick={() => zoom(1.25)}
              >
                <Plus aria-hidden />
              </button>
            </div>
            <button
              type="button"
              className={styles.groupAction}
              onClick={() => fit(true)}
            >
              <Maximize aria-hidden />
              {t("canvas.fit")}
            </button>
          </div>
          <div
            ref={viewport}
            role="region"
            tabIndex={0}
            aria-label={t("canvas.instructions")}
            className={styles.view}
          >
            {levels.slice(1).map((_, i) => (
              <div
                key={i}
                aria-hidden
                className={styles.lane}
                style={colStyle(
                  (i + 1) * COLUMN_PITCH - (COLUMN_PITCH - NODE_WIDTH) / 2,
                )}
              />
            ))}
            <ol
              className={styles.rail}
              aria-label={t("groupDialog.levelsLabel")}
            >
              {levels.map((l, i) => (
                <li
                  key={i}
                  className={styles.heading}
                  style={colStyle(i * COLUMN_PITCH)}
                  title={l}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {l}
                </li>
              ))}
            </ol>
            <div className={styles.world}>
              <svg className={styles.edges} aria-hidden>
                {wires.map((w, i) => {
                  const id = maskPrefix + "-w" + i;
                  return (
                    <Fragment key={i}>
                      {!!w.cuts?.length && (
                        <defs>
                          <mask
                            id={id}
                            maskUnits="userSpaceOnUse"
                            x={-4}
                            y={-4}
                            width={width + 8}
                            height={height + 8}
                          >
                            <rect
                              x={-4}
                              y={-4}
                              width={width + 8}
                              height={height + 8}
                              fill="white"
                            />
                            {w.cuts.map((c, j) => (
                              <circle
                                key={j}
                                cx={c.x}
                                cy={c.y}
                                r={5}
                                fill="black"
                              />
                            ))}
                          </mask>
                        </defs>
                      )}
                      <path
                        d={w.d}
                        fill="none"
                        stroke={
                          w.active
                            ? "var(--color-primary-600)"
                            : "var(--color-text-placeholder)"
                        }
                        opacity={w.active ? 1 : 0.68}
                        strokeWidth={w.active ? 1.8 : 1.2}
                        strokeDasharray={w.dashed ? "4 4" : undefined}
                        strokeLinecap="round"
                        mask={w.cuts?.length ? `url(#${id})` : undefined}
                      />
                    </Fragment>
                  );
                })}
              </svg>
              {ancestors.map((a) => (
                <div key={a.id} style={at(a)} className={styles.ancestor}>
                  <span className={styles.code}>{a.code}</span>
                  <strong>{a.name}</strong>
                </div>
              ))}
              {[...nodes.values()].map((n) => {
                const p = slot(n.id),
                  label = name(n),
                  open = expanded.has(n.id),
                  branch = canExtend(n);
                return (
                  <article
                    key={n.id}
                    data-node-id={n.id}
                    data-world-x={p.x}
                    data-world-y={p.y}
                    data-route={route.has(n.id)}
                    data-selected={n.id === active.id}
                    style={at(p)}
                    className={styles.node}
                  >
                    <div className={styles.nodeTop}>
                      <span className={styles.code}>{n.code}</span>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.icon + " " + styles.tool}
                          aria-label={t("detailItem", { name: label })}
                          title={t("detailItem", { name: label })}
                          onClick={() => setInfo(n.id)}
                        >
                          <Eye aria-hidden />
                        </button>
                        {canModify && (
                          <button
                            type="button"
                            className={styles.icon + " " + styles.tool}
                            aria-label={t("deleteItem", { name: label })}
                            title={
                              n.hasChildren
                                ? t("tree.deleteBlockedChildren")
                                : t("tree.deleteAction")
                            }
                            disabled={n.hasChildren}
                            onClick={() => onDelete(n)}
                          >
                            <Trash2 aria-hidden />
                          </button>
                        )}
                        {branch && (
                          <button
                            type="button"
                            className={styles.icon + " " + styles.exp}
                            tabIndex={-1}
                            aria-expanded={open}
                            aria-label={t(
                              open ? "tree.collapseNode" : "tree.expandNode",
                              { name: label },
                            )}
                            onClick={() => toggle(n)}
                          >
                            <ChevronRight aria-hidden />
                          </button>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) visibleButtons.current.set(n.id, el);
                        else visibleButtons.current.delete(n.id);
                      }}
                      className={styles.name}
                      aria-expanded={branch ? open : undefined}
                      aria-label={n.code + " " + label}
                      title={label}
                      onClick={() => toggle(n)}
                    >
                      {label}
                    </button>
                  </article>
                );
              })}
              {families.filter(showTail).map((f) => {
                const n = f.parent,
                  p = slot(tailId(n.id)),
                  label = levels[n.depth]!,
                  pos = {
                    "data-world-x": p.x,
                    "data-world-y": p.y,
                    style: at(p),
                    className: styles.tail,
                  };
                if (f.failed)
                  return (
                    <button
                      key={n.id}
                      type="button"
                      {...pos}
                      aria-label={
                        t("tree.childrenLoadError") +
                        " · " +
                        name(n) +
                        " · " +
                        common("retry")
                      }
                      onClick={f.retry}
                    >
                      {t("tree.childrenLoadError")} · {common("retry")}
                    </button>
                  );
                if (f.loading)
                  return (
                    <div key={n.id} {...pos} role="status">
                      {common("loading")}
                    </div>
                  );
                return (
                  <button
                    key={n.id}
                    {...pos}
                    type="button"
                    disabled={
                      n.effectiveStatus !== "ACTIVE" ||
                      group.status !== "ACTIVE"
                    }
                    aria-label={t("tree.addChildLabel", {
                      levelName: label,
                      name: name(n),
                    })}
                    onClick={() =>
                      onAdd(n, (item) => {
                        setSelected(item.id);
                        setCreated(item.id);
                      })
                    }
                  >
                    <Plus aria-hidden />
                    {t("tree.addChildAction", { levelName: label })}
                    {(tailCounts.get(n.depth) ?? 0) > 1 && (
                      <small>{n.code}</small>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <footer className={styles.footer}>
            <ol className={styles.crumbs} aria-label={t("canvas.path")}>
              {path.map((id, i) => (
                <li key={id} aria-current={id === active.id ? "location" : undefined}>
                  {i > 0 && <ChevronRight aria-hidden />}
                  {names.get(id)}
                </li>
              ))}
            </ol>
          </footer>
        </DialogContent>
      </Dialog>
      {details && (
        <StructureNodeDetails
          node={details}
          name={name(details)}
          group={pickName(group, locale)}
          level={levels[details.depth - 1] ?? ""}
          total={levels.length}
          parent={names.get(details.parentId ?? "")}
          path={idsInPath(details.path).map((id) => names.get(id) ?? "—")}
          canModify={canModify}
          onClose={() => setInfo(null)}
          onEdit={() => onEdit(details)}
        />
      )}
    </>
  );
}
