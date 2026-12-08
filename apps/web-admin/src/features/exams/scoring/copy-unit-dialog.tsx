"use client";

import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  notify,
} from "@thi360/ui";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { getErrorStatus } from "@/lib/api/query-client";
import { useCopyUnitScoring } from "./queries";
import type { ScoringUnit } from "./types";

interface CopyUnitDialogProps {
  examId: string;
  revision: number;
  open: boolean;
  sourceUnit: ScoringUnit | null;
  units: readonly ScoringUnit[];
  onClose: () => void;
}

/**
 * Thao tác nhanh (mục 5.4): sao chép quy tắc ghi đè từ môn/phần đang chọn sang nhiều môn/phần khác cùng lúc.
 */
export function CopyUnitDialog({ examId, revision, open, sourceUnit, units, onClose }: CopyUnitDialogProps) {
  const t = useTranslations("exams.scoring.copyUnit");
  const tScoring = useTranslations("exams.scoring");
  const copy = useCopyUnitScoring(examId);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const candidates = units.filter((u) => sourceUnit && u.unitId !== sourceUnit.unitId);

  const toggle = (unitId: string, checked: boolean) => {
    setSelectedIds((current) => (checked ? [...new Set([...current, unitId])] : current.filter((id) => id !== unitId)));
  };

  const handleClose = () => {
    setSelectedIds([]);
    setError(null);
    onClose();
  };

  const confirm = async () => {
    if (!sourceUnit || selectedIds.length === 0) return;
    setError(null);
    try {
      await copy.mutateAsync({ revision, sourceUnitId: sourceUnit.unitId, targetUnitIds: selectedIds });
      notify.success(t("done", { count: selectedIds.length }));
      handleClose();
    } catch (cause) {
      setError(getErrorStatus(cause) === 412 ? tScoring("restore.conflict") : t("failed"));
    }
  };

  return (
    <Dialog open={open && sourceUnit !== null} onOpenChange={(next) => (!next && !copy.isPending ? handleClose() : undefined)}>
      <DialogContent size="md" closeLabel={tScoring("close")} data-testid="scoring-copy-unit-dialog">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{sourceUnit ? t("description", { source: sourceUnit.name }) : ""}</DialogDescription>
        </DialogHeader>
        {candidates.length === 0 ? (
          <p className="text-body text-text-secondary">{t("noTargets")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-caption text-text-muted">{t("selectTargets")}</span>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() =>
                  setSelectedIds(selectedIds.length === candidates.length ? [] : candidates.map((c) => c.unitId))
                }
              >
                {selectedIds.length === candidates.length ? t("unselectAll") : t("selectAll")}
              </Button>
            </div>
            <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto rounded-lg border border-border p-2">
              {candidates.map((unit) => {
                const checked = selectedIds.includes(unit.unitId);
                return (
                  <li key={unit.unitId}>
                    <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 hover:bg-subtle">
                      <span className="flex items-center gap-2.5 text-body text-text-primary">
                        <Checkbox checked={checked} onCheckedChange={(value) => toggle(unit.unitId, value === true)} />
                        <span>{unit.name}</span>
                      </span>
                      <span className="text-caption text-text-muted tabular-nums">
                        {t("questionCount", { count: unit.questionCount })}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {error ? (
          <p role="alert" className="flex items-start gap-1.5 text-body text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="secondary" disabled={copy.isPending} onClick={handleClose}>
            {tScoring("cancel")}
          </Button>
          <Button
            type="button"
            loading={copy.isPending}
            disabled={selectedIds.length === 0}
            onClick={() => void confirm()}
          >
            {t("confirm", { count: selectedIds.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
