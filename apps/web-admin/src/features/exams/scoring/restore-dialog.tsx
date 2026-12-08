"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  notify,
  Skeleton,
} from "@thi360/ui";
import { CircleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getErrorStatus } from "@/lib/api/query-client";
import { formatDisplayScore } from "../display-number";
import { useRestoreExamScoring } from "./queries";
import { ruleSummary } from "./rule-summary";
import type { RestorePreview, RestoreScope } from "./types";

export interface RestoreTarget {
  scope: RestoreScope;
  targetId: string | null;
  label: string;
}

/** Khôi phục mặc định (xem trước apply=false trước khi xác nhận apply=true). */
export function RestoreDialog({
  examId,
  revision,
  target,
  onClose,
}: {
  examId: string;
  revision: number;
  target: RestoreTarget | null;
  onClose: () => void;
}) {
  const t = useTranslations("exams.scoring.restore");
  const tScoring = useTranslations("exams.scoring");
  const format = useFormatter();
  const n = (value: number) => formatDisplayScore(format, value);
  const preview = useRestoreExamScoring(examId);
  const apply = useRestoreExamScoring(examId);
  const [loaded, setLoaded] = useState<{ target: RestoreTarget; result: RestorePreview | null; error: string | null } | null>(null);
  const [applyError, setApplyError] = useState<{ target: RestoreTarget; message: string } | null>(null);
  const { mutateAsync: loadPreview } = preview;
  const current = loaded && loaded.target === target ? loaded : null;
  const result = current?.result ?? null;
  const error = (applyError && applyError.target === target ? applyError.message : null) ?? current?.error ?? null;

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    loadPreview({ scope: target.scope, targetId: target.targetId, revision, apply: false })
      .then((next) => {
        if (!cancelled) setLoaded({ target, result: next, error: null });
      })
      .catch((cause: unknown) => {
        if (!cancelled) setLoaded({ target, result: null, error: getErrorStatus(cause) === 412 ? t("conflict") : t("loadFailed") });
      });
    return () => {
      cancelled = true;
    };
  }, [target, revision, loadPreview, t]);

  const confirm = async () => {
    if (!target) return;
    setApplyError(null);
    try {
      await apply.mutateAsync({ scope: target.scope, targetId: target.targetId, revision, apply: true });
      notify.success(t("done"));
      onClose();
    } catch (cause) {
      setApplyError({ target, message: getErrorStatus(cause) === 412 ? t("conflict") : t("failed") });
    }
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => (!open && !apply.isPending ? onClose() : undefined)}>
      <DialogContent size="lg" closeLabel={tScoring("close")} data-testid="scoring-restore-dialog">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{target ? t("description", { scope: target.label }) : ""}</DialogDescription>
        </DialogHeader>
        {preview.isPending && !result ? (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label={t("loading")}>
            <Skeleton className="h-8" />
            <Skeleton className="h-8" />
          </div>
        ) : null}
        {result && result.changes.length === 0 ? <p className="text-body text-text-secondary">{t("nothing")}</p> : null}
        {result && result.changes.length > 0 ? (
          <div className="max-h-80 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-body">
              <thead className="bg-subtle text-caption text-text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">{t("columns.partType")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("columns.current")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("columns.defaults")}</th>
                </tr>
              </thead>
              <tbody>
                {result.changes.map((change) => {
                  const rawType = change.cellKey.split("|")[2];
                  const suffix = rawType ? ` · ${rawType}` : "";
                  const formattedLabel =
                    rawType && change.label.endsWith(suffix)
                      ? `${change.label.slice(0, -suffix.length)} · ${tScoring(`types.${rawType}`)}`
                      : change.label;
                  return (
                  <tr key={change.cellKey} className="border-t border-border align-top">
                    <td className="px-3 py-2 font-medium">{formattedLabel}</td>
                    <td className="px-3 py-2">
                      {ruleSummary(change.current, tScoring, n)}
                      <span className="block text-caption text-text-muted">
                        {t("max", { max: change.currentMax === null ? tScoring("notSet") : n(change.currentMax) })}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {ruleSummary(change.defaults, tScoring, n)}
                      <span className="block text-caption text-text-muted">
                        {t("max", { max: change.defaultMax === null ? tScoring("notSet") : n(change.defaultMax) })}
                      </span>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="flex items-start gap-1.5 text-body text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="secondary" disabled={apply.isPending} onClick={onClose}>
            {tScoring("cancel")}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={apply.isPending}
            disabled={!result || result.changes.length === 0}
            onClick={() => void confirm()}
          >
            {t("confirm", { count: result?.changes.length ?? 0 })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
