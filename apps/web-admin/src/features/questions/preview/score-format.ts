"use client";

import { useFormatter } from "next-intl";
import { formatDisplayScore, roundScoreForDisplay } from "@/features/exams/display-number";

/** Hiển thị điểm chính xác tới tối đa 4 chữ số thập phân, không đệm số 0 thừa, theo dấu thập phân của ngôn ngữ đang dùng. */
export function useScoreFormat(): (value: number) => string {
  const format = useFormatter();
  return (value) => formatDisplayScore(format, value);
}

/**
 * Điểm làm tròn tối đa 4 chữ số (cùng quy tắc với `useScoreFormat`) dưới dạng số, để lời nhắn ICU chọn số ít/số nhiều
 * theo giá trị hiển thị.
 */
export function roundScore(value: number): number {
  return roundScoreForDisplay(value);
}
