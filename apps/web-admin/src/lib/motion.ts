"use client";

import type { useSortable } from "@dnd-kit/sortable";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { usePrefersReducedMotion } from "@/features/catalog/use-reduced-motion";

export { usePrefersReducedMotion };

/**
 * Hằng chuyển động dùng chung của web-admin (docs/specs/2026-12-09-chuyen-dong.md · UNI-3093).
 * Giá trị JS khớp với token trong `packages/ui/src/styles/tokens.css` để dùng cho Web Animations API
 * và `@dnd-kit/sortable` mà không rải số trong từng thành phần.
 */
export const MOTION_DURATION_FAST_MS = 150;
export const MOTION_DURATION_SPRING_SMOOTH_MS = 500;

/** Chuyển động dồn chỗ theo lò xo `smooth` cho `@dnd-kit/sortable` (giảm chuyển động truyền `null`). */
export const SORTABLE_SMOOTH_TRANSITION: NonNullable<Parameters<typeof useSortable>[0]["transition"]> = {
  duration: MOTION_DURATION_SPRING_SMOOTH_MS,
  easing: "var(--ease-spring-smooth)",
};

function readCssToken(name: string, fallback: string): string {
  if (typeof window === "undefined" || typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/**
 * Hiệu ứng FLIP ("dồn chỗ") cho danh sách có thêm, xóa hoặc đổi thứ tự (phương án câu hỏi, dòng ma trận,
 * dòng lấy câu…). Chỉ animate `transform` và `opacity` bằng Web Animations API: ngắt được ngay khi người dùng
 * thao tác liên tiếp, không khóa bấm/nhập liệu, không chạy khi tải trang lần đầu.
 *
 * Gắn `data-flip-key={key}` lên từng mục con trực tiếp hoặc hậu duệ duy nhất trong `containerRef`.
 */
export function useListFlip(
  containerRef: RefObject<HTMLElement | null>,
  keys: readonly string[],
) {
  const reducedMotion = usePrefersReducedMotion();
  const prevRectsRef = useRef<Map<string, number> | null>(null);
  const runningAnimsRef = useRef<Map<string, Animation>>(new Map());
  const keysSignature = keys.join("\u0000");

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const nodes = Array.from(container.querySelectorAll<HTMLElement>("[data-flip-key]"));
    const nextRects = new Map<string, number>();
    const nodeByKey = new Map<string, HTMLElement>();

    for (const node of nodes) {
      const key = node.dataset.flipKey;
      if (!key) continue;
      nextRects.set(key, node.getBoundingClientRect().top);
      nodeByKey.set(key, node);
    }

    const prevRects = prevRectsRef.current;
    prevRectsRef.current = nextRects;

    // Không chạy hiệu ứng lúc tải lần đầu (spec mục 4).
    if (!prevRects) return;

    const smoothEasing = readCssToken("--ease-spring-smooth", "cubic-bezier(0.22, 1, 0.36, 1)");
    const fadeEasing = readCssToken("--ease-out", "cubic-bezier(0.22, 1, 0.36, 1)");

    for (const [key, node] of nodeByKey) {
      if (typeof node.animate !== "function") continue;

      const prevTop = prevRects.get(key);
      const nextTop = nextRects.get(key) ?? 0;

      // Hủy animation cũ nếu người dùng thao tác nhanh liên tiếp (ngắt được).
      const prevAnim = runningAnimsRef.current.get(key);
      if (prevAnim) {
        prevAnim.cancel();
        runningAnimsRef.current.delete(key);
      }

      if (prevTop === undefined) {
        // Mục vừa thêm mới: hiện dần + dịch nhẹ 6px (giảm chuyển động chỉ hiện dần 150ms).
        const anim = reducedMotion
          ? node.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: MOTION_DURATION_FAST_MS,
              easing: fadeEasing,
            })
          : node.animate(
              [
                { opacity: 0, transform: "translateY(-0.375rem)" },
                { opacity: 1, transform: "translateY(0)" },
              ],
              {
                duration: MOTION_DURATION_SPRING_SMOOTH_MS,
                easing: smoothEasing,
              },
            );
        runningAnimsRef.current.set(key, anim);
        anim.onfinish = () => runningAnimsRef.current.delete(key);
        anim.oncancel = () => runningAnimsRef.current.delete(key);
        continue;
      }

      if (reducedMotion) continue;

      const deltaY = prevTop - nextTop;
      if (Math.abs(deltaY) < 1) continue;

      const anim = node.animate(
        [{ transform: `translateY(${deltaY}px)` }, { transform: "translateY(0)" }],
        {
          duration: MOTION_DURATION_SPRING_SMOOTH_MS,
          easing: smoothEasing,
        },
      );
      runningAnimsRef.current.set(key, anim);
      anim.onfinish = () => runningAnimsRef.current.delete(key);
      anim.oncancel = () => runningAnimsRef.current.delete(key);
    }
  }, [containerRef, keysSignature, reducedMotion]);
}
