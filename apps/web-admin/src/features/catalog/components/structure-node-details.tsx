"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
} from "@thi360/ui";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CatalogTreeNodeResponse } from "../api";

export function StructureNodeDetails({
  node,
  name,
  group,
  level,
  total,
  parent,
  path,
  canModify,
  onClose,
  onEdit,
}: {
  node: CatalogTreeNodeResponse;
  name: string;
  group: string;
  level: string;
  total: number;
  parent?: string;
  path: string[];
  canModify: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("catalog");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent closeLabel={t("close")}>
        <DialogHeader>
          <p className="text-caption text-text-muted">
            {t("canvas.nodeDetail")}
          </p>
          <DialogTitle className="break-words">{name}</DialogTitle>
          <DialogDescription>{group}</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-4">
          {[
            [t("canvas.code"), node.code],
            [t("canvas.level"), `${level} · ${node.depth}/${total}`],
            [t("treeNodeDialog.parentLabel"), parent ?? "—"],
            [t("canvas.children"), String(node.childCount)],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-caption text-text-muted">{label}</dt>
              <dd className="break-words text-body font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <div>
          <p className="text-caption text-text-muted">{t("canvas.path")}</p>
          <ol className="mt-1 flex flex-wrap gap-1 text-body">
            {path.map((part, i) => (
              <li key={i} className="inline-flex items-center gap-1">
                {i > 0 && <ChevronRight aria-hidden className="size-3" />}
                {part}
              </li>
            ))}
          </ol>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t("close")}
          </Button>
          {canModify && (
            <Button onClick={onEdit}>{t("tree.editAction")}</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
