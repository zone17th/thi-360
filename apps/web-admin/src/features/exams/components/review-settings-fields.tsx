"use client";

import { FormField } from "@thi360/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { OptionalNumberInput } from "./create-exam-fields";

/** Thời lượng hợp lệ của bài ôn: số phút nguyên dương. `null` (chưa nhập) vẫn lưu được, Kiểm tra chặn phát hành. */
export function reviewDurationValid(minutes: number | null): boolean {
  return minutes === null || (Number.isInteger(minutes) && minutes > 0);
}

/** Thang điểm hợp lệ của bài ôn: để trống hoặc dương. */
export function reviewScaleValid(scale: number | null): boolean {
  return scale === null || scale > 0;
}

interface ReviewSettingsFieldsProps {
  /** Ô số câu của môn (mục tiêu dùng chung với TSA). */
  count: ReactNode;
  durationMinutes: number | null;
  maxScore: number | null;
  onDuration: (minutes: number | null) => void;
  onScale: (scale: number | null) => void;
}

/** Bài ôn theo môn (uniworkos 1771): số câu, thời lượng và thang điểm đặt ở bước 2, đầu màn ma trận của môn. */
export function ReviewSettingsFields({ count, durationMinutes, maxScore, onDuration, onScale }: ReviewSettingsFieldsProps) {
  const t = useTranslations("exams.reviewExam");
  return (
    <div data-testid="review-settings" className="flex flex-wrap items-start gap-4">
      {count}
      <FormField label={t("duration")} error={reviewDurationValid(durationMinutes) ? undefined : t("durationInvalid")} className="max-w-60">
        {(controlProps) => (
          <OptionalNumberInput {...controlProps} data-form-field="REVIEW_DURATION" className="h-9 w-24" value={durationMinutes} onValueChange={onDuration} />
        )}
      </FormField>
      <FormField label={t("scale")} error={reviewScaleValid(maxScore) ? undefined : t("scaleInvalid")} className="max-w-60">
        {(controlProps) => (
          <OptionalNumberInput {...controlProps} data-form-field="REVIEW_SCALE" className="h-9 w-24" value={maxScore} onValueChange={onScale} />
        )}
      </FormField>
    </div>
  );
}
