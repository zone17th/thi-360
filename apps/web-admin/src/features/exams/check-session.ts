"use client";

import { useSyncExternalStore } from "react";

// UNI-3062: bước 2 chỉ hiện cảnh báo bắt nguồn từ kiểm nguồn sau khi người soạn đã chạy kiểm ở bước 4 trong phiên này.
// Phiên là thẻ trình duyệt (sessionStorage): tải lại trang vẫn giữ, mở thẻ mới hay phiên khác thì chưa tính.
const storageKey = (examId: string) => `thi360.exam-check-ran.${examId}`;
const listeners = new Set<() => void>();

function readCheckRan(examId: string): boolean {
  try {
    return window.sessionStorage.getItem(storageKey(examId)) === "1";
  } catch {
    return false;
  }
}

/** Gọi khi một lần kiểm nguồn (nhanh hoặc kỹ) của bài trả kết quả. */
export function markCheckRan(examId: string) {
  try {
    window.sessionStorage.setItem(storageKey(examId), "1");
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCheckRanThisSession(examId: string): boolean {
  return useSyncExternalStore(subscribe, () => readCheckRan(examId), () => false);
}
