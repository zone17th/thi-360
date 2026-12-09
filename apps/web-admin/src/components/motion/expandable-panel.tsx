"use client";

import { cn } from "@thi360/ui";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import styles from "./expandable-panel.module.css";

export interface ExpandablePanelProps {
  id?: string;
  open: boolean;
  /** Giữ nội dung luôn gắn DOM khi đóng (hữu ích cho bộ lọc trong form) hoặc chỉ dựng khi mở/đang đóng. Mặc định `true`. */
  keepMounted?: boolean;
  /** Lớp đặt lên phần tử bao bên trong (sau lớp cắt chiều cao). */
  className?: string;
  /** Lớp đặt lên phần tử ngoài cùng của khối mở rộng. */
  containerClassName?: string;
  /** Nội dung tĩnh hoặc hàm render lười (khuyên dùng với `keepMounted={false}` để tránh dựng nhánh ẩn). */
  children: ReactNode | (() => ReactNode);
}

/**
 * Khối mở rộng / thu gọn dùng chung (bộ lọc nâng cao, dòng chi tiết, thẻ câu con, nhánh cây…).
 * - Mở: chiều cao `grid-template-rows: 0fr → 1fr` + hiện dần theo lò xo `smooth`.
 * - Đóng: nhanh hơn (`65%` thời lượng, `ease-in`), ngắt được giữa chừng nếu bấm mở lại ngay.
 * - Khi đóng xong (hoặc khi giảm chuyển động / không có animation): đặt `hidden` để loại khỏi cây truy cập
 *   và khớp kiểm tra hiển thị; trong lúc đóng đã bật `inert` và `aria-hidden` ngay lập tức.
 * - Không chạy hiệu ứng lúc tải trang lần đầu.
 */
export function ExpandablePanel({
  id,
  open,
  keepMounted = true,
  className,
  containerClassName,
  children,
}: ExpandablePanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  const [prevOpen, setPrevOpen] = useState(open);
  const [animated, setAnimated] = useState(false);
  const [hidden, setHidden] = useState(!open);
  const [settled, setSettled] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    setAnimated(true);
    setSettled(false);
    if (open) {
      setHidden(false);
    }
  }

  useLayoutEffect(() => {
    openRef.current = open;
    const el = ref.current;
    if (!el) return;

    const running =
      typeof el.getAnimations === "function"
        ? el.getAnimations().filter((animation) => animation.playState === "running")
        : [];

    if (!open && !hidden) {
      if (running.length === 0) {
        void Promise.resolve().then(() => {
          if (!openRef.current) setHidden(true);
        });
        return;
      }
      let cancelled = false;
      void Promise.allSettled(running.map((animation) => animation.finished)).then(() => {
        if (!cancelled && !openRef.current) {
          setHidden(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    if (open && !settled) {
      if (running.length === 0) {
        void Promise.resolve().then(() => {
          if (openRef.current) setSettled(true);
        });
        return;
      }
      let cancelled = false;
      void Promise.allSettled(running.map((animation) => animation.finished)).then(() => {
        if (!cancelled && openRef.current) {
          setSettled(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [open, hidden, settled]);

  const shouldRenderChildren = keepMounted || open || !hidden;
  const content = shouldRenderChildren
    ? typeof children === "function"
      ? children()
      : children
    : null;

  return (
    <div
      ref={ref}
      id={id}
      hidden={hidden}
      inert={!open}
      aria-hidden={!open || undefined}
      data-open={open ? "true" : "false"}
      data-animated={animated ? "true" : "false"}
      data-settled={settled ? "true" : "false"}
      className={cn(styles.panel, containerClassName)}
    >
      <div className={styles.clip}>
        {shouldRenderChildren && (className ? <div className={className}>{content}</div> : content)}
      </div>
    </div>
  );
}

export interface CollapsibleChevronProps {
  open: boolean;
  /** `"down"` xoay 180° (mặc định cho nút Bộ lọc khác / mở rộng); `"right"` xoay 90° (nhánh cây / dòng bảng). */
  direction?: "down" | "right";
  className?: string;
}

/** Mũi tên xoay cùng nhịp `smooth` với `ExpandablePanel`; giảm chuyển động đổi hướng tức thời. */
export function CollapsibleChevron({
  open,
  direction = "down",
  className,
}: CollapsibleChevronProps) {
  const Icon = direction === "right" ? ChevronRight : ChevronDown;
  return (
    <Icon
      aria-hidden="true"
      className={cn(
        "shrink-0 motion-safe:transition-transform motion-safe:duration-(--duration-spring-smooth) motion-safe:ease-(--ease-spring-smooth) motion-reduce:transition-none",
        open && (direction === "right" ? "rotate-90" : "rotate-180"),
        className,
      )}
    />
  );
}
