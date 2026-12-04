"use client";

import { useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  TreeView,
} from "@thi360/ui";
import type { TreeViewItem } from "@thi360/ui";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  catalogQueryKeys,
  type CatalogApi,
  type CatalogGroupResponse,
  type CatalogItemResponse,
  type CatalogTreeNodeResponse,
} from "../api";
import { pickName, resolveTreeLevelLabel } from "../utils";

type Node = CatalogTreeNodeResponse;
export function StructureDialog({
  root,
  group,
  api,
  canModify,
  onClose,
  onAdd,
  onEdit,
  onDelete,
}: {
  root: Node | CatalogItemResponse;
  group: CatalogGroupResponse;
  api: CatalogApi;
  canModify: boolean;
  onClose: () => void;
  onAdd: (parent: Node, onCreated: (node: CatalogItemResponse) => void) => void;
  onEdit: (node: Node) => void;
  onDelete: (node: Node) => void;
}) {
  const t = useTranslations("catalog");
  const common = useTranslations("common");
  const locale = useLocale();
  const [expanded, setExpanded] = useState(
    () => new Set(root.childCount ? [root.id] : []),
  );
  const [selected, setSelected] = useState(root.id);
  const [revealItemId, setRevealItemId] = useState<string | null>(null);
  const detail = useQuery({
    queryKey: catalogQueryKeys.item(root.id),
    queryFn: () => api.getItem(root.id),
  });
  const current = detail.data ?? root;
  const rootNode: Node = {
    ...current,
    hasChildren: current.childCount > 0,
    matched: false,
  };
  const ids = useMemo(() => [...expanded], [expanded]);
  const lists = useQueries({
    queries: ids.map((parentId) => ({
      queryKey: catalogQueryKeys.tree(group.id, { parentId }),
      queryFn: () => api.listTree(group.id, { parentId }),
      staleTime: 30_000,
    })),
  });
  const byParent = new Map(ids.map((id, i) => [id, lists[i]!]));
  const nodes = new Map<string, Node>();
  const items: TreeViewItem[] = [];
  const loading = new Set<string>();
  const failures: { node: Node; retry: () => void }[] = [];
  function visit(node: Node, depth: number) {
    nodes.set(node.id, node);
    items.push({
      id: node.id,
      parentId: depth === 1 ? null : node.parentId,
      depth,
      code: node.code,
      name: pickName(node, locale),
      hasChildren: node.hasChildren,
      inactive: node.effectiveStatus === "INACTIVE",
    });
    const list = byParent.get(node.id);
    if (list?.isPending) loading.add(node.id);
    if (list?.isError)
      failures.push({ node, retry: () => void list.refetch() });
    for (const child of list?.data ?? []) visit(child, depth + 1);
  }
  visit(rootNode, 1);
  const active = nodes.get(selected) ?? rootNode;
  const levels = group.levels ?? [];
  const nextLevel = levels[active.depth];
  const disabledAdd =
    group.status !== "ACTIVE" || active.effectiveStatus !== "ACTIVE";
  const name = pickName(active, locale);
  const addLabel = resolveTreeLevelLabel(nextLevel, {
    isSystemGroup: group.system || group.type === "SYSTEM",
    groupCode: group.code,
    levelIndex: active.depth,
    translateLevel: (key) => t(`tree.systemLevels.${key}`),
  });
  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="lg" closeLabel={t("close")}>
        <DialogHeader>
          <DialogTitle>
            {t("tree.structureTitle", { name: pickName(rootNode, locale) })}
          </DialogTitle>
          <DialogDescription>{t("tree.structureHint")}</DialogDescription>
        </DialogHeader>
        <TreeView
          items={items}
          expandedIds={expanded}
          selectedId={active.id}
          revealItemId={revealItemId}
          onItemRevealed={() => setRevealItemId(null)}
          loadingIds={loading}
          windowRows={items.length > 120}
          aria-label={t("tree.viewStructure")}
          labels={{
            expandNode: (name) => t("tree.expandNode", { name }),
            collapseNode: (name) => t("tree.collapseNode", { name }),
            loadingChildren: common("loading"),
          }}
          onSelect={(item) => setSelected(item.id)}
          onToggleExpand={(item) => toggle(item.id)}
        />
        {failures.map(({ node, retry }) => (
          <div
            role="alert"
            key={node.id}
            className="flex items-center gap-2 text-body"
          >
            {pickName(node, locale)} · {t("tree.childrenLoadError")}
            <Button size="sm" variant="secondary" onClick={retry}>
              {common("retry")}
            </Button>
          </div>
        ))}
        {canModify && (
          <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-border bg-surface pt-3">
            <strong className="mr-auto text-body">
              {active.code} · {name}
            </strong>
            {nextLevel && (
              <Button
                size="sm"
                variant="secondary"
                disabled={disabledAdd}
                onClick={() => {
                  setExpanded((prev) => new Set(prev).add(active.id));
                  onAdd(active, (created) => setRevealItemId(created.id));
                }}
              >
                <Plus aria-hidden />
                {t("tree.addChildAction", { levelName: addLabel })}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onEdit(active)}
            >
              <Pencil aria-hidden />
              {t("tree.editAction")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={active.hasChildren}
              title={
                active.hasChildren ? t("tree.deleteBlockedChildren") : undefined
              }
              onClick={() => onDelete(active)}
            >
              <Trash2 aria-hidden />
              {t("tree.deleteAction")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
