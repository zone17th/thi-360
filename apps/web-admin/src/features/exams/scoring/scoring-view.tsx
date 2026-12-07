"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Button, Card, EmptyState, IconButton, Skeleton } from "@thi360/ui";
import { RefreshCw, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { usePermissions } from "@/features/session/session-provider";
import { SCORING_QUERY_KEYS } from "../keys";
import { useExam } from "../queries";
import { useExamScoring } from "./queries";
import { ScoringEditor } from "./scoring-editor";

export const SCORING_EDIT_PERMISSION = "EXAM.MODIFY";

/** Bước 3 "Thiết lập điểm" (UNI-3061): bốn trạng thái tải, lỗi, chỉ xem và soạn. */
export function ExamScoringView({ examId }: { examId: string }) {
  const t = useTranslations("exams.scoring");
  const queryClient = useQueryClient();
  const examQuery = useExam(examId);
  const scoringQuery = useExamScoring(examId);
  const permissions = usePermissions();
  const [conflict, setConflict] = useState(false);

  if (examQuery.isPending || scoringQuery.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label={t("loading")}>
        <Skeleton className="h-16" />
        <Skeleton className="h-28" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (examQuery.isError || scoringQuery.isError) {
    return (
      <Card>
        <EmptyState
          headingLevel={2}
          icon={<TriangleAlert />}
          title={t("errorTitle")}
          description={t("errorDescription")}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                if (examQuery.isError) void examQuery.refetch();
                if (scoringQuery.isError) void scoringQuery.refetch();
              }}
            >
              <RefreshCw />
              {t("retry")}
            </Button>
          }
        />
      </Card>
    );
  }

  const exam = examQuery.data;
  const scoring = scoringQuery.data;
  const canEdit = !permissions.isLoading && permissions.can(SCORING_EDIT_PERMISSION);

  return (
    <div className="flex flex-col gap-4">
      {conflict && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-danger/30 bg-danger-bg px-4 py-3">
          <RefreshCw aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <strong className="font-semibold text-danger">{t("conflict.title")}</strong>
            <span className="text-body text-text-secondary">{t("conflict.description")}</span>
          </div>
          <IconButton aria-label={t("conflict.dismiss")} icon={<X />} onClick={() => setConflict(false)} />
        </div>
      )}
      <ScoringEditor
        key={scoring.revision}
        exam={exam}
        scoring={scoring}
        canEdit={canEdit}
        onConflict={() => {
          setConflict(true);
          void queryClient.invalidateQueries({ queryKey: SCORING_QUERY_KEYS.detail(examId) });
        }}
        onSaved={() => setConflict(false)}
      />
    </div>
  );
}
